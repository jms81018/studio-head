import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { GAME_TITLE } from './platform/title';

export default defineConfig({
  root: 'ui',
  // Relative asset paths, so the desktop build can load dist/index.html from disk.
  base: './',
  plugins: [react(), { name: 'game-title', transformIndexHtml: (html) => html.replace('%GAME_TITLE%', GAME_TITLE) }],
  build: { outDir: '../dist', emptyOutDir: true },
});
