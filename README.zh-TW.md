<div align="center">
  <h1>Hamster Detect</h1>
  <p>在瀏覽器端透過 MediaPipe Tasks Vision 即時追蹤 3D 手部骨架，並將手勢對應至倉鼠迷因圖片的互動網頁應用。</p>

  <p>
    <a href="https://github.com/HungTaWang/Hamster_Detect/actions/workflows/ci.yml">
      <img src="https://github.com/HungTaWang/Hamster_Detect/actions/workflows/ci.yml/badge.svg" alt="CI" />
    </a>
    <a href="LICENSE">
      <img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License: MIT" />
    </a>
    <a href="https://hungtawang.github.io/Hamster_Detect/">
      <img src="https://img.shields.io/badge/demo-live-brightgreen.svg" alt="Live Demo" />
    </a>
  </p>

  <p>
    <a href="https://hungtawang.github.io/Hamster_Detect/">線上 Demo</a>
    &middot;
    <a href="#快速開始">快速開始</a>
    &middot;
    <a href="README.md">English</a>
  </p>
</div>

## 功能特色

- **瀏覽器端 3D 手部追蹤** — 直接在前端執行 MediaPipe Hand Landmarker（`@mediapipe/tasks-vision@0.10.0`），不需將攝影機畫面傳送至後端。
- **3D 關節角度辨識** — 以含深度 `z` 軸的 3D 向量內積餘弦值判斷 PIP 與 DIP 關節伸直程度，手指朝鏡頭前後彎曲也能穩定辨識。
- **鏡像校正手心／手背判斷** — 以手腕、食指根部與小指根部的 2D 外積搭配前置鏡頭左右手修正，區分手心與手背朝向。
- **時域穩定濾波** — 需連續多幀判定一致（`STABLE_FRAMES = 4`）才切換迷因圖片，避免畫面閃爍跳變。

## 快速開始

### 環境需求

- Node.js 22+（見 `.nvmrc`）
- 具備攝影機權限的現代瀏覽器

### 本機執行

```bash
git clone https://github.com/HungTaWang/Hamster_Detect.git
cd Hamster_Detect
npm install
npm run dev
```

開啟 Vite 顯示的本機網址並允許瀏覽器存取攝影機即可使用。

## 系統架構

```mermaid
flowchart TD
  A[Webcam 視訊串流] --> B[MediaPipe Hand Landmarker]
  B --> C{是否偵測到手部}
  C -- 否 --> D[重設為等待畫面]
  C -- 是 --> E[解析 21 個 3D 關節點]
  E --> F[3D 關節角度計算]
  E --> G[2D 外積判定手心與手背]
  F --> H[classifyGesture 手勢分類]
  G --> H
  H --> I[穩定幀數濾波]
  I --> J[更新倉鼠圖片與 Debug 面板]
  E --> K[繪製鏡像骨架畫布]
```

- `index.html`、`main.js`、`style.css` — 頁面結構、攝影機串流、骨架繪製與畫面更新。
- `src/gesture.js` — 純函式 3D 手勢幾何運算、手心／手背判斷、手勢分類與 `GESTURE_MAP`。
- `public/assets/` — 12 張對應不同手勢的倉鼠圖片（建置時會一併複製到 `dist/assets/`）。
- `tests/gesture.test.js` — Vitest 單元測試（幾何演算法、手勢分類與資源路徑檢查）。

## 手勢對照

每張倉鼠圖片都對應圖片中倉鼠實際比的動作；沒有任何手勢符合時才會顯示 `confuse.jpg`。

| 你的手勢                             | 圖片            |
| ------------------------------------ | --------------- |
| 單手張開                             | `wait.jpg`      |
| 握拳                                 | `chef.jpg`      |
| 比讚（單手或雙手）                   | `cheers.jpg`    |
| 手心朝前比 YA                        | `ya.jpg`        |
| 手背朝前比 YA                        | `cool.png`      |
| 雙手比 YA                            | `double_ya.jpg` |
| 拇指碰食指指尖，或雙手拇指與食指相碰 | `heart.jpg`     |
| 雙手合十、手指朝上                   | `shy.jpg`       |
| 兩個拳頭分開                         | `angry.jpg`     |
| 兩個拳頭貼在一起                     | `scared.jpg`    |
| 雙手張開高舉、分開                   | `haha.jpg`      |
| 其他                                 | `confuse.jpg`   |

## 手勢對照

每張倉鼠圖片都對應圖片中倉鼠實際比的動作；沒有任何手勢符合時才會顯示 `confuse.jpg`。

| 你的手勢 | 圖片 |
|---|---|
| 單手張開 | `wait.jpg` |
| 握拳 | `chef.jpg` |
| 比讚（單手或雙手） | `cheers.jpg` |
| 手心朝前比 YA | `ya.jpg` |
| 手背朝前比 YA | `cool.png` |
| 雙手比 YA | `double_ya.jpg` |
| 拇指碰食指指尖，或雙手拇指與食指相碰 | `heart.jpg` |
| 雙手合十、手指朝上 | `shy.jpg` |
| 兩個拳頭分開 | `angry.jpg` |
| 兩個拳頭貼在一起 | `scared.jpg` |
| 雙手張開高舉、分開 | `haha.jpg` |
| 其他 | `confuse.jpg` |

## 技術棧

| 層級           | 技術                   | 版本                  |
| -------------- | ---------------------- | --------------------- |
| 建置工具       | Vite                   | `^5.0.0`              |
| 視覺模型       | MediaPipe Tasks Vision | `0.10.0`              |
| 排版與靜態檢查 | Prettier / ESLint      | `^3.8.1` / `^10.16.0` |
| 單元測試       | Vitest                 | `^3.2.4`              |

## 開發指令

| 指令                   | 說明                                             |
| ---------------------- | ------------------------------------------------ |
| `npm run dev`          | 啟動 Vite 開發伺服器                             |
| `npm run format`       | 使用 Prettier 自動格式化                         |
| `npm run format:check` | 檢查格式但不修改檔案                             |
| `npm run lint`         | 執行 ESLint（`--max-warnings 0`）                |
| `npm test`             | 執行 Vitest 單元測試                             |
| `npm run build`        | 建置正式版產物至 `dist/`                         |
| `npm run check`        | 依序執行 `format:check`、`lint`、`test`、`build` |

## 部署方式

推送至 `main` 分支時會觸發 `.github/workflows/deploy.yml`，通過 `npm run check` 後透過 `actions/deploy-pages` 部署 `dist/` 至 GitHub Pages。

## 授權條款

本專案採用 [MIT License](LICENSE) 授權。
