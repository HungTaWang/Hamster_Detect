import vision from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.0/+esm';
import { classifyGesture, detectPalmOrBack, GESTURE_MAP, getFingerStates } from './src/gesture.js';
const { HandLandmarker, FilesetResolver } = vision;

const video = document.getElementById('webcam');
const canvas = document.getElementById('skeleton-canvas');
const ctx = canvas.getContext('2d');
const hamsterImg = document.getElementById('hamster-img');
const statusText = document.getElementById('status-text');
const loadingDiv = document.getElementById('loading');
const errorMsg = document.getElementById('error-msg');
const loadingTitle = document.getElementById('loading-title');
const loadingSub = document.getElementById('loading-sub');
const spinnerEl = document.getElementById('spinner');
const handLabel = document.getElementById('hand-label');
const countLabel = document.getElementById('count-label');
const badgeHand = document.getElementById('badge-hand');
const badgeCount = document.getElementById('badge-count');
const handLeftEl = document.getElementById('hand-left');
const handRightEl = document.getElementById('hand-right');
const chipPalm = document.getElementById('chip-palm');
const chipBack = document.getElementById('chip-back');

let handLandmarker;
let lastVideoTime = -1;
let currentKey = '';
let stableKey = '';
let stableCount = 0;
const STABLE_FRAMES = 3;

// ─── 錯誤顯示 ───────────────────────────────────────────────
function showError(msg) {
  spinnerEl.style.display = 'none';
  loadingTitle.innerText = '發生錯誤';
  loadingSub.style.display = 'none';
  errorMsg.style.display = 'block';
  errorMsg.innerText = msg;
}

// ─── 圖片切換（含穩定幀機制）────────────────────────────────
function setImage(key, imgSrc, label) {
  if (key === currentKey) return;
  currentKey = key;
  hamsterImg.classList.remove('pop-anim');
  void hamsterImg.offsetWidth;
  hamsterImg.classList.add('pop-anim');
  hamsterImg.src = imgSrc;
  statusText.innerText = label;
}

function setImageStable(key, imgSrc, label) {
  if (key === stableKey) {
    stableCount++;
  } else {
    stableKey = key;
    stableCount = 1;
  }
  if (stableCount >= STABLE_FRAMES) {
    setImage(key, imgSrc, label);
  }
}

// ─── 骨架繪製 ────────────────────────────────────────────────
// 修正 1: 畫布需要水平翻轉，與鏡像影片保持一致
const HAND_CONNECTIONS = [
  [0, 1],
  [0, 5],
  [0, 17],
  [5, 9],
  [9, 13],
  [13, 17],
  [1, 2],
  [2, 3],
  [3, 4],
  [5, 6],
  [6, 7],
  [7, 8],
  [9, 10],
  [10, 11],
  [11, 12],
  [13, 14],
  [14, 15],
  [15, 16],
  [17, 18],
  [18, 19],
  [19, 20],
];

const FINGER_COLORS = {
  thumb: '#f59e0b',
  index: '#34d399',
  middle: '#60a5fa',
  ring: '#f472b6',
  pinky: '#a78bfa',
  palm: 'rgba(255,255,255,0.55)',
};

function getLandmarkColor(idx) {
  if (idx <= 4) return FINGER_COLORS.thumb;
  if (idx <= 8) return FINGER_COLORS.index;
  if (idx <= 12) return FINGER_COLORS.middle;
  if (idx <= 16) return FINGER_COLORS.ring;
  if (idx <= 20) return FINGER_COLORS.pinky;
  return FINGER_COLORS.palm;
}

function drawSkeleton(results) {
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  if (!results.landmarks || results.landmarks.length === 0) return;

  results.landmarks.forEach((landmarks) => {
    // 畫骨骼連線
    HAND_CONNECTIONS.forEach(([i, j]) => {
      const lA = landmarks[i],
        lB = landmarks[j];
      ctx.beginPath();
      ctx.moveTo(lA.x * W, lA.y * H);
      ctx.lineTo(lB.x * W, lB.y * H);
      ctx.strokeStyle = getLandmarkColor(Math.max(i, j));
      ctx.lineWidth = 2.8;
      ctx.stroke();
    });

    // 畫關節點
    landmarks.forEach((lm, idx) => {
      const isTip = [4, 8, 12, 16, 20].includes(idx);
      ctx.beginPath();
      ctx.arc(lm.x * W, lm.y * H, isTip ? 6 : idx === 0 ? 7 : 4, 0, 2 * Math.PI);
      ctx.fillStyle = getLandmarkColor(idx);
      ctx.fill();
      if (isTip) {
        ctx.beginPath();
        ctx.arc(lm.x * W, lm.y * H, 2.5, 0, 2 * Math.PI);
        ctx.fillStyle = 'white';
        ctx.fill();
      }
    });
  });
}

// ─── UI 更新 ─────────────────────────────────────────────────
function updateHandUI(numHands, allHandedness, allLandmarks) {
  handLeftEl.classList.toggle('active', numHands >= 1);
  handRightEl.classList.toggle('active', numHands >= 2);
  countLabel.innerText = numHands + ' 隻手';
  badgeCount.classList.toggle('active-hand', numHands > 0);

  if (numHands === 0) {
    chipPalm.classList.remove('active');
    chipBack.classList.remove('active');
    return;
  }

  let hasPalm = false,
    hasBack = false;
  for (let i = 0; i < numHands; i++) {
    const side = detectPalmOrBack(allLandmarks[i], allHandedness[i]);
    if (side === 'palm') hasPalm = true;
    if (side === 'back') hasBack = true;
  }
  chipPalm.classList.toggle('active', hasPalm);
  chipBack.classList.toggle('active', hasBack);
}

// ─── Debug 即時狀態面板 ─────────────────────────────────────
let _debugEl = null;
function _getDebugEl() {
  if (!_debugEl) {
    _debugEl = document.createElement('div');
    _debugEl.id = 'debug-panel';
    _debugEl.style.cssText = [
      'position:fixed',
      'bottom:16px',
      'left:16px',
      'background:rgba(8,8,20,0.88)',
      'color:#e2e8f0',
      'padding:12px 14px',
      'border-radius:14px',
      'font-family:"Courier New",monospace',
      'font-size:13px',
      'line-height:1.6',
      'z-index:9999',
      'backdrop-filter:blur(10px)',
      'border:1px solid rgba(148,163,184,0.2)',
      'min-width:140px',
      'pointer-events:none',
      'box-shadow:0 4px 24px rgba(0,0,0,0.5)',
    ].join(';');
    document.body.appendChild(_debugEl);
  }
  return _debugEl;
}

function updateDebug(fingers, gestureKey, numHands) {
  const el = _getDebugEl();
  if (!fingers || numHands === 0) {
    el.innerHTML = '<span style="color:#64748b;font-size:12px">🔍 等待偵測手部...</span>';
    return;
  }
  const { thumbUp, indexUp, middleUp, ringUp, pinkyUp, _raw } = fingers;
  // 顯示伸直/彎曲 + 實際 PIP cos 數值（越負 = 越直）
  const row = (label, up, cos) => {
    // 1. 處理數值格式
    const val = cos !== undefined ? cos.toFixed(2) : '';
    const isNegative = val.startsWith('-');
    const numberValue = isNegative ? val.substring(1) : val; // 取出純數字部分
    const sign = isNegative ? '-' : ' '; // 符號部分

    // 2. 狀態顏色顯示
    const state = up
      ? '<span style="color:#4ade80;font-weight:bold">▶ 伸</span>'
      : '<span style="color:#f87171">▷ 彎</span>';

    // 3. 組合 HTML
    // 注意：我們把符號放在一個寬度固定的 span 裡，強制對齊
    return `<div style="display:flex;justify-content:space-between;margin-bottom:2px;font-family:monospace;">
              <span>${label}</span>
              <span style="display:flex; align-items:center;">
                  ${state}
                  <span style="font-variant-numeric: tabular-nums; margin-left: 8px;">
                      (<span style="display:inline-block; width:0.6em; text-align:center;">${sign}</span>${numberValue})
                  </span>
              </span>
            </div>`;
  };
  el.innerHTML = `
    <div style="color:#fbbf24;margin-bottom:8px;font-size:11px;font-weight:bold;letter-spacing:1px;border-bottom:1px solid rgba(255,255,255,0.1);padding-bottom:4px">
      狀態 <span style="color:#475569">(cos)</span>
    </div>
    ${row('拇指', thumbUp, _raw?.tIP)}
    ${row('食指', indexUp, _raw?.iPIP)}
    ${row('中指', middleUp, _raw?.mPIP)}
    ${row('無名', ringUp, _raw?.rPIP)}
    ${row('小指', pinkyUp, _raw?.pPIP)}
    <div style="margin-top:6px;padding-top:6px;border-top:1px solid rgba(148,163,184,0.2);color:#93c5fd;font-size:11px;display:flex;justify-content:space-between">
      <span>結果:</span> <b style="color:#e0f2fe">${gestureKey || '—'}</b>
    </div>`;
}

// ─── 主偵測迴圈 ──────────────────────────────────────────────
function predictWebcam() {
  // 修正 4：等影片真正有尺寸才開始處理，防止崩潰
  if (video.videoWidth === 0) {
    requestAnimationFrame(predictWebcam);
    return;
  }

  if (video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;

    // 讓 canvas 與影片解析度同步
    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }

    const ts = performance.now();
    let numHands = 0,
      allFingers = [],
      allHandedness = [],
      allLandmarks = [],
      gestureKey = null;

    try {
      const hr = handLandmarker.detectForVideo(video, ts);
      numHands = hr.landmarks ? hr.landmarks.length : 0;

      if (numHands > 0) {
        allLandmarks = hr.landmarks;
        allHandedness = (hr.handednesses || hr.handedness).map((h) => h[0].categoryName);

        for (let i = 0; i < numHands; i++) {
          allFingers.push(getFingerStates(hr.landmarks[i]));
        }

        gestureKey = classifyGesture(
          allFingers[0],
          numHands,
          allFingers,
          allHandedness,
          allLandmarks,
        );

        if (gestureKey && GESTURE_MAP[gestureKey]) {
          handLabel.innerText = GESTURE_MAP[gestureKey].label.split('→')[0].trim();
          badgeHand.classList.toggle('active-hand', gestureKey !== 'unknown');
        }
        // 即時更新 Debug 面板（顯示第一隻手的手指狀態）
        updateDebug(allFingers[0], gestureKey, numHands);
      } else {
        handLabel.innerText = '—';
        badgeHand.classList.remove('active-hand');
        updateDebug(null, null, 0);
      }

      drawSkeleton(hr);
    } catch (e) {
      console.error(e);
      document.getElementById('status-text').innerText = 'Error: ' + e.message;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    updateHandUI(numHands, allHandedness, allLandmarks);

    if (gestureKey && gestureKey !== 'unknown' && GESTURE_MAP[gestureKey]) {
      setImageStable(
        'hand_' + gestureKey,
        GESTURE_MAP[gestureKey].img,
        GESTURE_MAP[gestureKey].label,
      );
    } else if (numHands > 0) {
      setImageStable('hand_unknown', GESTURE_MAP.unknown.img, GESTURE_MAP.unknown.label);
    } else {
      setImageStable('face_neutral', './assets/wait.jpg', '🐹 等你伸出手收...');
    }
  }

  requestAnimationFrame(predictWebcam);
}

// ─── 啟動攝影機 ──────────────────────────────────────────────
async function startWebcam() {
  loadingTitle.innerText = '請允許使用攝影機...';
  loadingSub.innerText = '瀏覽器將跳出請求，請點擊「允許」';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
    });
    video.srcObject = stream;
    await video.play();

    // 修正 5：等 video 真正有尺寸後才隱藏 loading，避免第一幀崩潰
    await new Promise((resolve) => {
      if (video.videoWidth > 0) return resolve();
      video.addEventListener('loadeddata', resolve, { once: true });
    });

    loadingDiv.classList.add('hidden');
    predictWebcam();
  } catch (err) {
    showError('無法存取攝影機\n\n' + err.message);
  }
}

// ─── 初始化 ──────────────────────────────────────────────────
async function init() {
  try {
    loadingTitle.innerText = '🐹 載入模型中...';
    loadingSub.innerText = '正在載入手勢辨識模型（約 5~10 秒）';

    const filesetResolver = await FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.0/wasm',
    );

    handLandmarker = await HandLandmarker.createFromOptions(filesetResolver, {
      baseOptions: {
        modelAssetPath:
          'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numHands: 2,
    });

    await startWebcam();
  } catch (err) {
    showError('初始化失敗\n\n' + err.message);
  }
}

init();
