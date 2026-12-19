import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  classifyGesture,
  countFingers,
  detectPalmOrBack,
  GESTURE_MAP,
  getFingerStates,
} from '../src/gesture.js';

function createBaseLandmarks() {
  const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  // Wrist (0), Index MCP (5), Middle MCP (9), Ring MCP (13), Pinky MCP (17)
  lm[0] = { x: 0.5, y: 0.8, z: 0 };
  // Default tucked thumb inside fist
  lm[1] = { x: 0.44, y: 0.72, z: 0 };
  lm[2] = { x: 0.42, y: 0.64, z: 0 };
  lm[3] = { x: 0.45, y: 0.58, z: 0 };
  lm[4] = { x: 0.49, y: 0.56, z: 0 };
  lm[5] = { x: 0.42, y: 0.5, z: 0 };
  lm[9] = { x: 0.5, y: 0.48, z: 0 };
  lm[13] = { x: 0.57, y: 0.5, z: 0 };
  lm[17] = { x: 0.63, y: 0.54, z: 0 };

  // Default curled fingers (PIP->DIP folds back toward palm so cos > 0)
  const fingerRoots = [5, 9, 13, 17];
  for (const root of fingerRoots) {
    lm[root + 1] = { x: lm[root].x, y: lm[root].y - 0.08, z: 0 };
    lm[root + 2] = { x: lm[root].x, y: lm[root].y + 0.02, z: 0 };
    lm[root + 3] = { x: lm[root].x, y: lm[root].y + 0.06, z: 0 };
  }
  return lm;
}

function extendFinger(lm, mcpIdx, { zTilt = 0 } = {}) {
  const base = lm[mcpIdx];
  lm[mcpIdx + 1] = { x: base.x, y: base.y - 0.1, z: zTilt * 0.33 };
  lm[mcpIdx + 2] = { x: base.x, y: base.y - 0.2, z: zTilt * 0.66 };
  lm[mcpIdx + 3] = { x: base.x, y: base.y - 0.3, z: zTilt };
}

function extendThumb(lm, { zDepth = -0.15 } = {}) {
  lm[1] = { x: 0.42, y: 0.72, z: 0 };
  lm[2] = { x: 0.36, y: 0.64, z: zDepth * 0.3 };
  lm[3] = { x: 0.29, y: 0.57, z: zDepth * 0.65 };
  lm[4] = { x: 0.22, y: 0.5, z: zDepth };
}

describe('gesture geometry & classification', () => {
  it('detects palm vs back accurately for mirrored front-camera handedness', () => {
    const lm = createBaseLandmarks();
    expect(detectPalmOrBack(lm, 'Left')).toBe('back');
    expect(detectPalmOrBack(lm, 'Right')).toBe('palm');
  });

  it('recognizes extended fingers and thumbs-up in 3D space without false triggers on fists', () => {
    const fistLm = createBaseLandmarks();
    const fistStates = getFingerStates(fistLm);
    expect(countFingers(fistStates)).toBe(0);
    expect(classifyGesture(fistStates, 1, [fistStates], ['Left'], [fistLm])).toBe('fist');

    const thumbLm = createBaseLandmarks();
    extendThumb(thumbLm, { zDepth: -0.22 });
    const thumbStates = getFingerStates(thumbLm);
    expect(thumbStates.thumbUp).toBe(true);
    expect(countFingers(thumbStates)).toBe(1);
    expect(classifyGesture(thumbStates, 1, [thumbStates], ['Left'], [thumbLm])).toBe('thumbsup');

    const victoryLm = createBaseLandmarks();
    extendFinger(victoryLm, 5, { zTilt: -0.18 });
    extendFinger(victoryLm, 9, { zTilt: -0.18 });
    const victoryStates = getFingerStates(victoryLm);
    expect(victoryStates.indexUp).toBe(true);
    expect(victoryStates.middleUp).toBe(true);
    expect(countFingers(victoryStates)).toBe(2);
    expect(classifyGesture(victoryStates, 1, [victoryStates], ['Left'], [victoryLm])).toBe(
      'victory',
    );
  });

  it('classifies open hands cleanly and reserves unknown (confuse.jpg) for genuinely unmatched poses', () => {
    const palmLm = createBaseLandmarks();
    extendFinger(palmLm, 5);
    extendFinger(palmLm, 9);
    extendFinger(palmLm, 13);
    const partialOpen = getFingerStates(palmLm);
    expect(classifyGesture(partialOpen, 1, [partialOpen], ['Right'], [palmLm])).toBe('open_palm');
    expect(classifyGesture(partialOpen, 1, [partialOpen], ['Left'], [palmLm])).toBe('open_back');

    // Genuinely unmapped single-hand pose (pinky-only) -> unknown (confuse.jpg)
    const pinkyOnly = {
      thumbUp: false,
      indexUp: false,
      middleUp: false,
      ringUp: false,
      pinkyUp: true,
    };
    expect(classifyGesture(pinkyOnly, 1)).toBe('unknown');

    // Two hands: matching pairs vs mismatched poses
    const fist = { thumbUp: false, indexUp: false, middleUp: false, ringUp: false, pinkyUp: false };
    const victory = {
      thumbUp: false,
      indexUp: true,
      middleUp: true,
      ringUp: false,
      pinkyUp: false,
    };
    const thumbsUp = {
      thumbUp: true,
      indexUp: false,
      middleUp: false,
      ringUp: false,
      pinkyUp: false,
    };
    const open = { thumbUp: true, indexUp: true, middleUp: true, ringUp: true, pinkyUp: true };

    expect(classifyGesture(victory, 2, [victory, victory])).toBe('double_victory');
    expect(classifyGesture(thumbsUp, 2, [thumbsUp, thumbsUp])).toBe('double_thumbsup');
    expect(classifyGesture(open, 2, [open, open])).toBe('double_open');
    expect(classifyGesture(fist, 2, [fist, fist])).toBe('double_fist');
    expect(classifyGesture(victory, 2, [victory, thumbsUp])).toBe('unknown');
    // Closed fists facing opposite directions should stay double_fist, not two_hands_sides
    expect(classifyGesture(fist, 2, [fist, fist], ['Left', 'Right'], [palmLm, palmLm])).toBe(
      'double_fist',
    );
    // Open hands facing opposite directions match two_hands_sides (heart)
    expect(classifyGesture(open, 2, [open, open], ['Left', 'Right'], [palmLm, palmLm])).toBe(
      'two_hands_sides',
    );
  });

  it('maps every gesture entry to an existing asset image', () => {
    for (const [key, entry] of Object.entries(GESTURE_MAP)) {
      expect(entry.label.trim().length, `missing label for ${key}`).toBeGreaterThan(0);
      const assetPath = path.resolve(process.cwd(), 'public', entry.img);
      expect(fs.existsSync(assetPath), `missing asset for ${key}: ${entry.img}`).toBe(true);
    }
  });
});
