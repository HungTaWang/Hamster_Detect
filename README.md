<div align="center">
  <h1>Hamster Detect</h1>
  <p>A browser-based real-time 3D hand gesture recognition app powered by MediaPipe Tasks Vision that maps hand poses to hamster memes.</p>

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
    <a href="https://hungtawang.github.io/Hamster_Detect/">Live Demo</a>
    &middot;
    <a href="#quick-start">Quick Start</a>
    &middot;
    <a href="README.zh-TW.md">繁體中文</a>
  </p>
</div>

## Features

- **In-Browser 3D Hand Tracking** — Runs MediaPipe Hand Landmarker (`@mediapipe/tasks-vision@0.10.0`) client-side on webcam video without uploading frames to a server.
- **3D Joint Angle Detection** — Uses 3D dot-product cosines across PIP and DIP finger joints (including depth `z`) so tilted or forward-pointing fingers remain accurate.
- **Mirrored Palm / Back Classification** — Computes a 2D cross product across wrist, index MCP, and pinky MCP with front-camera handedness correction.
- **Temporal Stability Filter** — Requires consecutive matching frames (`STABLE_FRAMES = 4`) before switching hamster images to prevent flicker.

## Quick Start

### Prerequisites

- Node.js 22+ (see `.nvmrc`)
- A browser with webcam access

### Run Locally

```bash
git clone https://github.com/HungTaWang/Hamster_Detect.git
cd Hamster_Detect
npm install
npm run dev
```

Open the local Vite URL in your browser and allow camera access.

## Architecture

```mermaid
flowchart TD
  A[Webcam Video Stream] --> B[MediaPipe Hand Landmarker]
  B --> C{Hands Detected?}
  C -- No --> D[Reset to Waiting State]
  C -- Yes --> E[21 3D Landmarks]
  E --> F[3D Joint Angle Cosines]
  E --> G[2D Cross Product Palm/Back]
  F --> H[classifyGesture]
  G --> H
  H --> I[Stable Frames Filter]
  I --> J[Update Hamster Meme & Debug Panel]
  E --> K[Draw Mirrored Skeleton Canvas]
```

- `index.html`, `main.js`, `style.css` — Page layout, webcam setup, skeleton rendering, and DOM updates.
- `src/gesture.js` — Pure 3D gesture geometry, handedness-aware palm/back detection, gesture classifier, and `GESTURE_MAP`.
- `public/assets/` — 12 hamster meme images mapped to gestures and copied to `dist/assets/`.
- `tests/gesture.test.js` — Vitest unit tests for geometry helpers, gesture classification, and asset integrity.

## Gestures

Each hamster image is triggered by the pose the hamster shows in that image. If nothing matches, `confuse.jpg` is shown.

| Your hand                                                                      | Image           |
| ------------------------------------------------------------------------------ | --------------- |
| Open hand                                                                      | `wait.jpg`      |
| Fist                                                                           | `chef.jpg`      |
| Thumbs-up (one or both hands)                                                  | `cheers.jpg`    |
| Peace sign, palm facing the camera                                             | `ya.jpg`        |
| Peace sign, back of hand facing the camera                                     | `cool.png`      |
| Peace sign with both hands                                                     | `double_ya.jpg` |
| Thumb touching index fingertip, or two hands touching thumbs and index fingers | `heart.jpg`     |
| Palms together, fingers up                                                     | `shy.jpg`       |
| Two fists apart                                                                | `angry.jpg`     |
| Two fists pressed together                                                     | `scared.jpg`    |
| Both open hands raised apart                                                   | `haha.jpg`      |
| Anything else                                                                  | `confuse.jpg`   |

## Gestures

Each hamster image is triggered by the pose the hamster shows in that image. If nothing matches, `confuse.jpg` is shown.

| Your hand | Image |
|---|---|
| Open hand | `wait.jpg` |
| Fist | `chef.jpg` |
| Thumbs-up (one or both hands) | `cheers.jpg` |
| Peace sign, palm facing the camera | `ya.jpg` |
| Peace sign, back of hand facing the camera | `cool.png` |
| Peace sign with both hands | `double_ya.jpg` |
| Thumb touching index fingertip, or two hands touching thumbs and index fingers | `heart.jpg` |
| Palms together, fingers up | `shy.jpg` |
| Two fists apart | `angry.jpg` |
| Two fists pressed together | `scared.jpg` |
| Both open hands raised apart | `haha.jpg` |
| Anything else | `confuse.jpg` |

## Tech Stack

| Layer                | Technology             | Version               |
| -------------------- | ---------------------- | --------------------- |
| Build Tool           | Vite                   | `^5.0.0`              |
| Vision Model         | MediaPipe Tasks Vision | `0.10.0`              |
| Formatting & Linting | Prettier / ESLint      | `^3.8.1` / `^10.16.0` |
| Testing              | Vitest                 | `^3.2.4`              |

## Development

| Command                | Description                                     |
| ---------------------- | ----------------------------------------------- |
| `npm run dev`          | Start Vite development server                   |
| `npm run format`       | Format files with Prettier                      |
| `npm run format:check` | Check formatting without modifying files        |
| `npm run lint`         | Run ESLint with `--max-warnings 0`              |
| `npm test`             | Run Vitest unit tests                           |
| `npm run build`        | Build production bundle into `dist/`            |
| `npm run check`        | Run `format:check`, `lint`, `test`, and `build` |

## Deployment

Pushing to `main` triggers `.github/workflows/deploy.yml`, which runs `npm run check` and deploys `dist/` to GitHub Pages via `actions/deploy-pages`.

## License

Released under the [MIT License](LICENSE).
