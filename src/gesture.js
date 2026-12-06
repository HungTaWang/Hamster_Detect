/**
 * Pure 3D hand-gesture geometry and classification helpers.
 */

/**
 * Determine whether the detected hand faces palm or back toward a mirrored front camera.
 * @param {Array<{x: number, y: number, z?: number}>} landmarks - 21 MediaPipe hand landmarks.
 * @param {'Left'|'Right'} handedness - Mirrored handedness label returned by MediaPipe.
 * @returns {'palm'|'back'} Facing side of the hand.
 */
export function detectPalmOrBack(landmarks, handedness) {
  const wrist = landmarks[0];
  const indexMCP = landmarks[5];
  const pinkyMCP = landmarks[17];
  const v1 = { x: indexMCP.x - wrist.x, y: indexMCP.y - wrist.y };
  const v2 = { x: pinkyMCP.x - wrist.x, y: pinkyMCP.y - wrist.y };
  const cross = v1.x * v2.y - v1.y * v2.x;
  // MediaPipe 前鏡頭：你的右手會被辨識為 'Left'
  // 反轉判斷邏輯：解決手心手背判定相反的問題
  if (handedness === 'Left') return cross < 0 ? 'palm' : 'back';
  return cross > 0 ? 'palm' : 'back';
}

function dist(p1, p2) {
  return Math.hypot(p1.x - p2.x, p1.y - p2.y);
}

// 手掌中心（拇指展開判斷用）
function palmCenter(lm) {
  const ids = [0, 5, 9, 13, 17];
  return {
    x: ids.reduce((s, i) => s + lm[i].x, 0) / ids.length,
    y: ids.reduce((s, i) => s + lm[i].y, 0) / ids.length,
  };
}

/**
 * Compute per-finger extension booleans using 3D joint angle cosines.
 * @param {Array<{x: number, y: number, z?: number}>} landmarks - 21 MediaPipe hand landmarks.
 * @returns {{thumbUp: boolean, indexUp: boolean, middleUp: boolean, ringUp: boolean, pinkyUp: boolean, _raw: object}}
 */
export function getFingerStates(landmarks) {
  const L = landmarks;
  const palm = palmCenter(L);

  // a─b─c 三點在 b 的夾角餘弦值（內積法）―含 z 軸（真實 3D 角度）
  //   cos = -1 → 180°（完全伸直）  cos =  0 → 90°（直角彎曲）  cos = 1 → 0°（完全反折）
  // 加入 z 軸是關鍵：手面對鏡頭時，手指彎曲方向是深度軸，2D 算法根本無法偵測
  function jCos(ai, bi, ci) {
    const v1x = L[ai].x - L[bi].x;
    const v1y = L[ai].y - L[bi].y;
    const v1z = (L[ai].z ?? 0) - (L[bi].z ?? 0);
    const v2x = L[ci].x - L[bi].x;
    const v2y = L[ci].y - L[bi].y;
    const v2z = (L[ci].z ?? 0) - (L[bi].z ?? 0);
    const dot = v1x * v2x + v1y * v2y + v1z * v2z;
    const mag = Math.sqrt(
      (v1x * v1x + v1y * v1y + v1z * v1z) * (v2x * v2x + v2y * v2y + v2z * v2z),
    );
    return mag > 1e-6 ? dot / mag : 1;
  }

  // 四指伸直判斷：
  //   PIP 關節（第一道彎）夾角 > 120°  → jCos < -0.5
  //   DIP 關節（第二道彎）夾角 > 90°   → jCos < 0
  const iPIP = jCos(5, 6, 7);
  const iDIP = jCos(6, 7, 8);
  const mPIP = jCos(9, 10, 11);
  const mDIP = jCos(10, 11, 12);
  const rPIP = jCos(13, 14, 15);
  const rDIP = jCos(14, 15, 16);
  const pPIP = jCos(17, 18, 19);
  const pDIP = jCos(18, 19, 20);
  const tIP = jCos(2, 3, 4);

  const indexUp = iPIP < -0.5 && iDIP < 0;
  const middleUp = mPIP < -0.5 && mDIP < 0;
  const ringUp = rPIP < -0.5 && rDIP < 0;
  const pinkyUp = pPIP < -0.5 && pDIP < 0;

  // 拇指伸直：IP 關節夾角 > 120° 且指尖 (4) 比 MCP (2) 更遠離手掌中心
  const thumbUp = tIP < -0.5 && dist(L[4], palm) > dist(L[2], palm) * 1.05;

  return {
    thumbUp,
    indexUp,
    middleUp,
    ringUp,
    pinkyUp,
    _raw: { iPIP, mPIP, rPIP, pPIP, tIP },
  };
}

/**
 * Count how many fingers are extended.
 * @param {{thumbUp: boolean, indexUp: boolean, middleUp: boolean, ringUp: boolean, pinkyUp: boolean}} f
 * @returns {number}
 */
export function countFingers(f) {
  return [f.thumbUp, f.indexUp, f.middleUp, f.ringUp, f.pinkyUp].filter(Boolean).length;
}

/**
 * Classify single-hand or two-hand gestures into a meme key.
 * @param {object} fingers - Finger state of the primary hand.
 * @param {number} numHands - Number of detected hands.
 * @param {Array<object>} [allFingers] - Finger states for all detected hands.
 * @param {Array<'Left'|'Right'>} [allHandedness] - Handedness labels for all detected hands.
 * @param {Array<Array<object>>} [allLandmarks] - Landmarks for all detected hands.
 * @returns {string} Gesture key matching GESTURE_MAP.
 */
export function classifyGesture(fingers, numHands, allFingers, allHandedness, allLandmarks) {
  const { thumbUp, indexUp, middleUp, ringUp, pinkyUp } = fingers;

  // 雙手手勢
  if (numHands === 2 && allFingers && allFingers.length === 2) {
    const f1 = allFingers[0];
    const f2 = allFingers[1];
    const c1 = countFingers(f1);
    const c2 = countFingers(f2);

    if (
      f1.indexUp &&
      f1.middleUp &&
      !f1.ringUp &&
      !f1.pinkyUp &&
      f2.indexUp &&
      f2.middleUp &&
      !f2.ringUp &&
      !f2.pinkyUp
    ) {
      return 'double_victory';
    }
    if (f1.thumbUp && c1 <= 2 && f2.thumbUp && c2 <= 2) return 'double_thumbsup';
    if (c1 >= 4 && c2 >= 4) return 'double_open';
    if (c1 === 0 && c2 === 0) return 'double_fist';

    const side1 = detectPalmOrBack(allLandmarks[0], allHandedness[0]);
    const side2 = detectPalmOrBack(allLandmarks[1], allHandedness[1]);
    if ((side1 === 'palm' && side2 === 'back') || (side1 === 'back' && side2 === 'palm')) {
      return 'two_hands_sides';
    }

    return 'unknown';
  }

  // 單手手勢
  const side =
    allLandmarks && allLandmarks[0] ? detectPalmOrBack(allLandmarks[0], allHandedness[0]) : 'palm';

  const count = countFingers(fingers);
  if (count === 0) return 'fist';

  // 比讚：大拇指伸直，其餘四指（含食指）均彎曲
  if (thumbUp && !indexUp && !middleUp && !ringUp && !pinkyUp) return 'thumbsup';
  if (indexUp && middleUp && !ringUp && !pinkyUp) return 'victory';
  if (indexUp && !middleUp && !ringUp && !pinkyUp) return 'pointing';
  if (count >= 4) return side === 'back' ? 'open_back' : 'open_palm';
  if (count === 3) return 'three';

  return 'unknown';
}

/**
 * Mapping from gesture key to hamster meme image path and display label.
 */
export const GESTURE_MAP = {
  double_victory: { img: './assets/double_ya.jpg', label: '✌️棒鼠鼠' },
  double_thumbsup: { img: './assets/cheers.jpg', label: '👍鼠鼠歡呼！' },
  double_open: { img: './assets/scared.jpg', label: '🖐️鼠鼠嚇到！' },
  double_fist: { img: './assets/angry.jpg', label: '✊氣氣鼠！' },
  two_hands_sides: { img: './assets/heart.jpg', label: '🤲 鼠鼠的愛' },
  victory: { img: './assets/ya.jpg', label: '✌️ 鼠鼠手收' },
  thumbsup: { img: './assets/haha.jpg', label: '👍 開心鼠鼠' },
  pointing: { img: './assets/cool.png', label: '☝️ 酷鼠鼠！' },
  open_palm: { img: './assets/wait.jpg', label: '🖐️ 鼠鼠嗨！' },
  open_back: { img: './assets/shy.jpg', label: '🫲 鼠鼠害羞' },
  fist: { img: './assets/chef.jpg', label: '✊ 料理鼠王' },
  three: { img: './assets/confuse.jpg', label: '❓ 鼠鼠困惑...' },
  unknown: { img: './assets/confuse.jpg', label: '❓ 鼠鼠困惑...' },
};
