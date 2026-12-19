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

function openHand() {
  const lm = createBaseLandmarks();
  for (const root of [5, 9, 13, 17]) extendFinger(lm, root);
  return lm;
}

function victoryHand() {
  const lm = createBaseLandmarks();
  extendFinger(lm, 5, { zTilt: -0.18 });
  extendFinger(lm, 9, { zTilt: -0.18 });
  return lm;
}

/** Mirror a hand around x = 0.5 so the pair touches like two hands brought together. */
function mirror(lm) {
  return lm.map((p) => ({ ...p, x: 1 - p.x }));
}

function shiftX(lm, dx) {
  return lm.map((p) => ({ ...p, x: p.x + dx }));
}

/** Run the full pipeline (finger states -> classifier) the same way main.js does. */
function classify(hands, handedness = ['Left', 'Right']) {
  const fingers = hands.map((lm) => getFingerStates(lm));
  return classifyGesture(fingers[0], hands.length, fingers, handedness, hands);
}

describe('palm / back detection', () => {
  it('detects palm vs back for mirrored front-camera handedness', () => {
    const lm = createBaseLandmarks();
    expect(detectPalmOrBack(lm, 'Left')).toBe('back');
    expect(detectPalmOrBack(lm, 'Right')).toBe('palm');
  });
});

describe('finger state detection', () => {
  it('does not report extended fingers for a fist', () => {
    const states = getFingerStates(createBaseLandmarks());
    expect(countFingers(states)).toBe(0);
  });

  it('detects a 3D thumbs-up pointing toward the camera', () => {
    const lm = createBaseLandmarks();
    extendThumb(lm, { zDepth: -0.22 });
    const states = getFingerStates(lm);
    expect(states.thumbUp).toBe(true);
    expect(countFingers(states)).toBe(1);
  });

  it('detects index and middle fingers tilted toward the camera', () => {
    const states = getFingerStates(victoryHand());
    expect(states.indexUp).toBe(true);
    expect(states.middleUp).toBe(true);
    expect(states.ringUp).toBe(false);
    expect(states.pinkyUp).toBe(false);
  });
});

describe('single-hand gestures follow the hamster images', () => {
  it('fist -> chef.jpg', () => {
    expect(classify([createBaseLandmarks()])).toBe('fist');
  });

  it('thumbs-up -> cheers.jpg (the only thumbs-up hamster)', () => {
    const lm = createBaseLandmarks();
    extendThumb(lm, { zDepth: -0.22 });
    const key = classify([lm]);
    expect(key).toBe('thumbsup');
    expect(GESTURE_MAP[key].img).toBe('./assets/cheers.jpg');
  });

  it('peace sign with palm facing the camera -> ya.jpg, back of hand -> cool.png', () => {
    const lm = victoryHand();
    expect(classify([lm], ['Right'])).toBe('victory');
    expect(classify([lm], ['Left'])).toBe('victory_back');
    expect(GESTURE_MAP.victory.img).toBe('./assets/ya.jpg');
    expect(GESTURE_MAP.victory_back.img).toBe('./assets/cool.png');
  });

  it('open hand (palm or back, even with a tucked thumb/pinky) -> wait.jpg', () => {
    const lm = createBaseLandmarks();
    extendFinger(lm, 5);
    extendFinger(lm, 9);
    extendFinger(lm, 13);
    expect(classify([lm], ['Right'])).toBe('open_palm');
    expect(classify([lm], ['Left'])).toBe('open_palm');
    expect(classify([openHand()])).toBe('open_palm');
  });

  it('finger heart (thumb touches index fingertip) -> heart.jpg', () => {
    const lm = createBaseLandmarks();
    extendFinger(lm, 5);
    lm[4] = { x: 0.42, y: 0.21, z: 0 };
    expect(classify([lm])).toBe('heart');
  });

  it('gestures with no matching hamster fall back to confuse.jpg', () => {
    const pointing = createBaseLandmarks();
    extendFinger(pointing, 5);
    expect(classify([pointing])).toBe('unknown');

    const pinkyOnly = createBaseLandmarks();
    extendFinger(pinkyOnly, 17);
    expect(classify([pinkyOnly])).toBe('unknown');
    expect(GESTURE_MAP.unknown.img).toBe('./assets/confuse.jpg');
  });
});

describe('two-hand gestures follow the hamster images', () => {
  it('both hands peace sign -> double_ya.jpg', () => {
    const a = victoryHand();
    expect(classify([a, shiftX(a, 0.9)])).toBe('double_victory');
  });

  it('both hands thumbs-up -> cheers.jpg', () => {
    const a = createBaseLandmarks();
    extendThumb(a, { zDepth: -0.22 });
    expect(classify([a, shiftX(a, 0.9)])).toBe('double_thumbsup');
  });

  it('two fists apart -> angry.jpg, two fists pressed together -> scared.jpg', () => {
    const fist = createBaseLandmarks();
    expect(classify([fist, shiftX(fist, 0.9)])).toBe('double_fist');
    expect(classify([fist, shiftX(fist, 0.25)])).toBe('double_fist_clasp');
  });

  it('palms together with fingers up -> shy.jpg', () => {
    const hand = openHand();
    expect(classify([hand, mirror(hand)])).toBe('prayer');
  });

  it('both open hands raised apart -> haha.jpg', () => {
    const hand = openHand();
    expect(classify([hand, shiftX(hand, 0.9)])).toBe('double_open');
  });

  it('two hands whose thumb tips and index tips touch -> heart.jpg', () => {
    const hand = createBaseLandmarks();
    extendFinger(hand, 5);
    expect(classify([hand, mirror(hand)])).toBe('heart');
  });

  it('mismatched hands fall back to confuse.jpg', () => {
    const fist = createBaseLandmarks();
    expect(classify([victoryHand(), shiftX(fist, 0.9)])).toBe('unknown');
  });
});

describe('gesture map', () => {
  it('maps every gesture entry to an existing asset image', () => {
    for (const [key, entry] of Object.entries(GESTURE_MAP)) {
      expect(entry.label.trim().length, `missing label for ${key}`).toBeGreaterThan(0);
      const assetPath = path.resolve(process.cwd(), 'public', entry.img);
      expect(fs.existsSync(assetPath), `missing asset for ${key}: ${entry.img}`).toBe(true);
    }
  });

  it('uses every hamster image at least once', () => {
    const used = new Set(Object.values(GESTURE_MAP).map((e) => path.basename(e.img)));
    const files = fs.readdirSync(path.resolve(process.cwd(), 'public/assets'));
    for (const file of files) {
      expect(used.has(file), `${file} is not reachable by any gesture`).toBe(true);
    }
  });
});
