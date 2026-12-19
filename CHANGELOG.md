# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- Reworked gesture rules so every hamster image matches the pose it shows: added palms-together (`shy.jpg`), clasped fists (`scared.jpg`), heart (`heart.jpg`) and back-of-hand peace sign (`cool.png`); thumbs-up now uses `cheers.jpg`; removed the pointing and open-back rules that matched no image.

### Fixed

- Added a Vite build plugin in `vite.config.js` to copy all 12 hamster images from `assets/` to `dist/assets/`, keeping both direct `main` branch serving and GitHub Actions `dist/` deployments working.

### Added

- Workspace standard tooling: Prettier, ESLint, Vitest unit tests (`tests/gesture.test.js`), `.nvmrc`, `commitlint.config.mjs`, `lefthook.yml`, `LICENSE`, `AGENTS.md`, and `README.zh-TW.md`.
- GitHub Actions CI (`ci.yml`), Dependabot (`dependabot.yml`), and unified `npm run check` script.

### Changed

- Extracted pure 3D gesture geometry and classification helpers into `src/gesture.js`.
- Updated GitHub Pages deployment workflow (`deploy.yml`) to use `actions/deploy-pages@v4` after running `npm run check`.
