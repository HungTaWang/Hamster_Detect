/**
 * Pure 3D hand-gesture geometry and classification helpers.
 *
 * Each gesture key maps to one hamster meme image (see GESTURE_MAP). The rules follow the hand
 * pose that the hamster actually shows in each picture; `unknown` (confuse.jpg) is only returned
 * when no rule matches.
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

function dist2D(p1, p2) {
  return Math.hypot(p1.x - p2.x, p1.y - p2.y);
}

function dist3D(p1, p2) {
  const dz = (p1.z ?? 0) - (p2.z ?? 0);
  return Math.hypot(p1.x - p2.x, p1.y - p2.y, dz);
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

// 手的大小基準（手腕到中指根部），讓「兩手靠近」「指尖相碰」與手離鏡頭遠近無關
function handScale(lm) {
  return dist2D(lm[0], lm[9]) || 1e-6;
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

function isOpenHand(f) {
  if (countFingers(f) >= 4) return true;
  // 張開手掌時拇指或小指偶爾微收，若三根長指同時伸直仍視為張開手勢
  return (f.indexUp && f.middleUp && f.ringUp) || (f.middleUp && f.ringUp && f.pinkyUp);
}

// 單手比心（拇指與食指指尖相碰，其餘三指收起）
function isFingerHeart(f, lm) {
  if (!f.indexUp || f.middleUp || f.ringUp || f.pinkyUp) return false;
  return dist2D(lm[4], lm[8]) < handScale(lm) * 0.45;
}

// 手指朝上（合十、雙手舉起時手指方向）
function isUpright(lm) {
  return lm[12].y < lm[0].y - handScale(lm) * 0.5;
}

// 雙手比心：兩手拇指指尖相碰、食指指尖相碰（各手伸直的手指不超過 2 根，排除合十與握拳）
function isTwoHandHeart(lm1, lm2, f1, f2) {
  const c1 = countFingers(f1);
  const c2 = countFingers(f2);
  if (c1 > 2 || c2 > 2 || c1 + c2 === 0) return false;
  const s = (handScale(lm1) + handScale(lm2)) / 2;
  return dist2D(lm1[4], lm2[4]) < s * 0.8 && dist2D(lm1[8], lm2[8]) < s * 0.8;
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
    const hasLandmarks = allLandmarks && allLandmarks.length === 2;

    if (isVictoryHand(f1) && isVictoryHand(f2)) return 'double_victory';
    if (isThumbsUpHand(f1) && isThumbsUpHand(f2)) return 'double_thumbsup';

    // 兩手相對位置（以手大小為單位）；沒有座標時視為「分開」
    let together = false;
    if (hasLandmarks) {
      const [lm1, lm2] = allLandmarks;
      const gap =
        dist2D(palmCenter(lm1), palmCenter(lm2)) / ((handScale(lm1) + handScale(lm2)) / 2);
      together = gap < 1.7;

      if (isTwoHandHeart(lm1, lm2, f1, f2)) return 'heart';
      if (together && isOpenHand(f1) && isOpenHand(f2) && isUpright(lm1) && isUpright(lm2)) {
        return 'prayer';
      }
    }

    if (c1 === 0 && c2 === 0) return together ? 'double_fist_clasp' : 'double_fist';
    if (!together && isOpenHand(f1) && isOpenHand(f2)) return 'double_open';

    return 'unknown';
  }

  // 單手手勢
  const lm = allLandmarks && allLandmarks[0];
  if (lm && isFingerHeart(fingers, lm)) return 'heart';
  if (countFingers(fingers) === 0) return 'fist';
  if (isThumbsUpHand(fingers)) return 'thumbsup';
  if (isVictoryHand(fingers)) {
    const side =
      lm && allHandedness && allHandedness[0] ? detectPalmOrBack(lm, allHandedness[0]) : 'palm';
    return side === 'back' ? 'victory_back' : 'victory';
  }
  if (isOpenHand(fingers)) return 'open_palm';

  return 'unknown';
}

/**
 * Mapping from gesture key to hamster meme image path and display label.
 * Every entry follows the pose shown in its image.
 */
export const GESTURE_MAP = {
  // ya.jpg：單手比 YA（手心朝前）
  victory: { img: './assets/ya.jpg', label: '✌️ 鼠鼠手收' },
  // cool.png：舉手比 V，手背朝前
  victory_back: { img: './assets/cool.png', label: '😎 酷鼠鼠！' },
  // double_ya.jpg：雙手比 YA
  double_victory: { img: './assets/double_ya.jpg', label: '✌️ 棒鼠鼠' },
  // cheers.jpg：雙手豎大拇指（單手比讚也用最接近的這張）
  thumbsup: { img: './assets/cheers.jpg', label: '👍 鼠鼠歡呼！' },
  double_thumbsup: { img: './assets/cheers.jpg', label: '👍 鼠鼠歡呼！' },
  // wait.jpg：舉起手掌張開打招呼
  open_palm: { img: './assets/wait.jpg', label: '🖐️ 鼠鼠嗨！' },
  // chef.jpg：爪子握著湯匙
  fist: { img: './assets/chef.jpg', label: '✊ 料理鼠王' },
  // angry.jpg：兩個小拳頭分開在胸前
  double_fist: { img: './assets/angry.jpg', label: '😠 氣氣鼠！' },
  // scared.jpg：兩個拳頭緊緊貼在胸前
  double_fist_clasp: { img: './assets/scared.jpg', label: '😨 鼠鼠嚇到！' },
  // shy.jpg：雙手合在嘴邊
  prayer: { img: './assets/shy.jpg', label: '🙏 鼠鼠害羞' },
  // heart.jpg：手比愛心
  heart: { img: './assets/heart.jpg', label: '💖 鼠鼠的愛' },
  // haha.jpg：張大嘴尖叫，對應雙手高舉張開
  double_open: { img: './assets/haha.jpg', label: '🙌 鼠鼠尖叫！' },
  // confuse.jpg：沒有任何規則符合時才使用
  unknown: { img: './assets/confuse.jpg', label: '❓ 鼠鼠困惑...' },
};
