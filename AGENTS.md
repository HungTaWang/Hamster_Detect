# Hamster_Detect — Workspace 指南

> 繼承根目錄 `../AGENTS.md` 與 `../.agents/rules/` 的共用規範；本檔案只補充本專案特有的結構、指令與限制。

## 1. 專案概覽

- **目的**：在瀏覽器端即時追蹤手部 3D 骨架並將手勢對應至倉鼠迷因圖片的互動網頁應用
- **技術棧**：Vanilla JS (ES Modules) + Vite 5 + MediaPipe Tasks Vision (`@mediapipe/tasks-vision@0.10.0`)
- **部署**：GitHub Actions → GitHub Pages（`https://hungtawang.github.io/Hamster_Detect/`）

## 2. 專案結構與職責

- `index.html`、`main.js`、`style.css`：頁面進入點、攝影機串流、骨架繪製與 UI 更新
- `src/gesture.js`：純函式手勢幾何運算（3D 關節夾角、外積手心／手背判斷、手勢分類與 `GESTURE_MAP`）
- `public/assets/`：12 張倉鼠迷因對應圖片
- `tests/gesture.test.js`：Vitest 單元測試（幾何邏輯、手勢分類與資源存在檢查）

## 3. 常用與驗證指令

本專案為純 Vanilla JS，不啟用 `tsc --noEmit`；完成修改後必須確認 `check` 通過：

```powershell
npm.cmd run check
```

## 4. 注意事項與禁止改動

- `vite.config.js` 的 `base: '/Hamster_Detect/'` 為 GitHub Pages 部署路徑，請勿移除。
- `public/assets/` 內的圖片檔名需與 `src/gesture.js` 的 `GESTURE_MAP` 及 `index.html` 一致。
