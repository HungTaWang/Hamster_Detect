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
  lm[2] = { x: 0.42, y: 0.65, z: 0 };
  lm[3] = { x: 0.42, y: 0.65, z: 0 };
  lm[4] = { x: 0.42, y: 0.65, z: 0 };
  lm[5] = { x: 0.42, y: 0.5, z: 0 };
  lm[9] = { x: 0.5, y: 0.48, z: 0 };
  lm[13] = { x: 0.57, y: 0.5, z: 0 };
  lm[17] = { x: 0.63, y: 0.54, z: 0 };

  // Default curled fingers (PIP->DIP folds back toward MCP so cos > 0)
  const fingerRoots = [5, 9, 13, 17];
  for (const root of fingerRoots) {
    lm[root + 1] = { x: lm[root].x, y: lm[root].y - 0.08, z: 0 };
    lm[root + 2] = { x: lm[root].x, y: lm[root].y + 0.02, z: 0 };
    lm[root + 3] = { x: lm[root].x, y: lm[root].y + 0.06, z: 0 };
  }
  return lm;
}

function extendFinger(lm, mcpIdx) {
  const base = lm[mcpIdx];
  lm[mcpIdx + 1] = { x: base.x, y: base.y - 0.1, z: 0 };
  lm[mcpIdx + 2] = { x: base.x, y: base.y - 0.2, z: 0 };
  lm[mcpIdx + 3] = { x: base.x, y: base.y - 0.3, z: 0 };
}

describe('gesture geometry & classification', () => {
  it('detects palm vs back accurately for mirrored front-camera handedness', () => {
    const lm = createBaseLandmarks();
    // v1 = (-0.08, -0.3), v2 = (0.13, -0.26) -> cross > 0
    expect(detectPalmOrBack(lm, 'Left')).toBe('back');
    expect(detectPalmOrBack(lm, 'Right')).toBe('palm');
  });

  it('recognizes extended fingers using 3D joint angles', () => {
    const lm = createBaseLandmarks();
    extendFinger(lm, 5); // index
    extendFinger(lm, 9); // middle

    const states = getFingerStates(lm);
    expect(states.indexUp).toBe(true);
    expect(states.middleUp).toBe(true);
    expect(states.ringUp).toBe(false);
    expect(states.pinkyUp).toBe(false);
    expect(countFingers(states)).toBe(2);
    expect(classifyGesture(states, 1, [states], ['Left'], [lm])).toBe('victory');
  });

  it('classifies single-hand and two-hand gestures consistently', () => {
    const fist = { thumbUp: false, indexUp: false, middleUp: false, ringUp: false, pinkyUp: false };
    const thumbsUp = {
      thumbUp: true,
      indexUp: false,
      middleUp: false,
      ringUp: false,
      pinkyUp: false,
    };
    const victory = {
      thumbUp: false,
      indexUp: true,
      middleUp: true,
      ringUp: false,
      pinkyUp: false,
    };
    const open = { thumbUp: true, indexUp: true, middleUp: true, ringUp: true, pinkyUp: true };

    expect(classifyGesture(fist, 1)).toBe('fist');
    expect(classifyGesture(thumbsUp, 1)).toBe('thumbsup');
    expect(classifyGesture(victory, 1)).toBe('victory');
    expect(classifyGesture(victory, 2, [victory, victory])).toBe('double_victory');
    expect(classifyGesture(thumbsUp, 2, [thumbsUp, thumbsUp])).toBe('double_thumbsup');
    expect(classifyGesture(open, 2, [open, open])).toBe('double_open');
    expect(classifyGesture(fist, 2, [fist, fist])).toBe('double_fist');
  });

  it('maps every gesture entry to an existing asset image', () => {
    for (const [key, entry] of Object.entries(GESTURE_MAP)) {
      expect(entry.label.trim().length, `missing label for ${key}`).toBeGreaterThan(0);
      const assetPath = path.resolve(process.cwd(), 'public', entry.img);
      expect(fs.existsSync(assetPath), `missing asset for ${key}: ${entry.img}`).toBe(true);
    }
  });
});
