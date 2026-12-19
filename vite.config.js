import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

/** Copy un-inlined runtime gesture images from assets/ to dist/assets/. */
function copyRuntimeAssets() {
  return {
    name: 'copy-runtime-assets',
    closeBundle() {
      const srcDir = path.resolve(process.cwd(), 'assets');
      const outDir = path.resolve(process.cwd(), 'dist', 'assets');
      if (fs.existsSync(srcDir)) {
        fs.cpSync(srcDir, outDir, { recursive: true });
      }
    },
  };
}

export default defineConfig({
  // 將 base 設定為你的 GitHub Repository 名稱
  // 這樣 GitHub Pages 才能正確載入 JS, CSS 與圖片資源
  base: '/Hamster_Detect/',
  plugins: [copyRuntimeAssets()],
});
