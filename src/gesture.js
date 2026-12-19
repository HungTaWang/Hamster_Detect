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

function dist3D(p1, p2) {
  const dx = p1.x - p2.x;
  const dy = p1.y - p2.y;
  const dz = (p1.z ?? 0) - (p2.z ?? 0);
  return Math.hypot(dx, dy, dz);
}

// 手掌中心（拇指展開判斷用）
function palmCenter(lm) {
  const ids = [0, 5, 9, 13, 17];
  return {
    x: ids.reduce((s, i) => s + lm[i].x, 0) / ids.length,
    y: ids.reduce((s, i) => s + lm[i].y, 0) / ids.length,
    z: ids.reduce((s, i) => s + (lm[i].z ?? 0), 0) / ids.length,
  };
}

/**
 * Compute per-finger extension booleans using 3D joint angle cosines and reach ratios.
 * @param {Array<{x: number, y: number, z?: number}>} landmarks - 21 MediaPipe hand landmarks.
 * @returns {{thumbUp: boolean, indexUp: boolean, middleUp: boolean, ringUp: boolean, pinkyUp: boolean, _raw: object}}
 */
export function getFingerStates(landmarks) {
  const L = landmarks;
  const palm = palmCenter(L);
  const wrist = L[0];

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

  function isFingerExtended(mcp, pip, dip, tip) {
    const cosPIP = jCos(mcp, pip, dip);
    const cosDIP = jCos(pip, dip, tip);
    // 放寬微彎容許度（PIP > ~110° 且 DIP > ~81°），同時要求指尖確實伸離手腕，避免握拳誤判
    const extendedReach = dist3D(wrist, L[tip]) > dist3D(wrist, L[mcp]) * 1.15;
    return cosPIP < -0.35 && cosDIP < 0.15 && extendedReach;
  }

  const iPIP = jCos(5, 6, 7);
  const mPIP = jCos(9, 10, 11);
  const rPIP = jCos(13, 14, 15);
  const pPIP = jCos(17, 18, 19);
  const tIP = jCos(2, 3, 4);

  const indexUp = isFingerExtended(5, 6, 7, 8);
  const middleUp = isFingerExtended(9, 10, 11, 12);
  const ringUp = isFingerExtended(13, 14, 15, 16);
  const pinkyUp = isFingerExtended(17, 18, 19, 20);

  // 拇指伸直：採用 3D 距離避免側向或朝向鏡頭時 2D 距離縮水失準
  // IP 關節不顯著彎曲，且指尖離手掌中心與小指根部比 MCP 更遠
  const thumbOutPalm = dist3D(L[4], palm) > dist3D(L[2], palm) * 1.12;
  const thumbOutPinky = dist3D(L[4], L[17]) > dist3D(L[2], L[17]) * 1.05;
  const thumbUp = tIP < -0.35 && thumbOutPalm && thumbOutPinky;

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

function isVictoryHand(f) {
  return f.indexUp && f.middleUp && !f.ringUp && !f.pinkyUp;
}

function isThumbsUpHand(f) {
  return f.thumbUp && !f.indexUp && !f.middleUp && !f.ringUp && !f.pinkyUp;
}

function isPointingHand(f) {
  return f.indexUp && !f.middleUp && !f.ringUp && !f.pinkyUp;
}

function isOpenHand(f) {
  const count = countFingers(f);
  if (count >= 4) return true;
  // 張開手掌時拇指或小指偶爾微收，若三根長指同時伸直仍視為張開手勢
  return (f.indexUp && f.middleUp && f.ringUp) || (f.middleUp && f.ringUp && f.pinkyUp);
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
  // 雙手手勢
  if (numHands === 2 && allFingers && allFingers.length === 2) {
    const f1 = allFingers[0];
    const f2 = allFingers[1];
    const c1 = countFingers(f1);
    const c2 = countFingers(f2);

    if (isVictoryHand(f1) && isVictoryHand(f2)) return 'double_victory';
    if (isThumbsUpHand(f1) && isThumbsUpHand(f2)) return 'double_thumbsup';
    if (c1 === 0 && c2 === 0) return 'double_fist';

    if (allLandmarks && allLandmarks.length === 2 && allHandedness && allHandedness.length === 2) {
      const side1 = detectPalmOrBack(allLandmarks[0], allHandedness[0]);
      const side2 = detectPalmOrBack(allLandmarks[1], allHandedness[1]);
      // 雙手同時張開但一正一反時優先判定為愛心（比對 double_open 前先檢查方向差異）
      if (
        isOpenHand(f1) &&
        isOpenHand(f2) &&
        ((side1 === 'palm' && side2 === 'back') || (side1 === 'back' && side2 === 'palm'))
      ) {
        return 'two_hands_sides';
      }
    }

    if (isOpenHand(f1) && isOpenHand(f2)) return 'double_open';

    return 'unknown';
  }

  // 單手手勢
  const count = countFingers(fingers);
  if (count === 0) return 'fist';
  if (isThumbsUpHand(fingers)) return 'thumbsup';
  if (isVictoryHand(fingers)) return 'victory';
  if (isPointingHand(fingers)) return 'pointing';

  if (isOpenHand(fingers)) {
    const side =
      allLandmarks && allLandmarks[0] && allHandedness && allHandedness[0]
        ? detectPalmOrBack(allLandmarks[0], allHandedness[0])
        : 'palm';
    return side === 'back' ? 'open_back' : 'open_palm';
  }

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
  unknown: { img: './assets/confuse.jpg', label: '❓ 鼠鼠困惑...' },
};
