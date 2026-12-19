import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: 'ui',
  // Relative asset paths, so the desktop build can load dist/index.html from disk.
  base: './',
  plugins: [react()],
  build: { outDir: '../dist', emptyOutDir: true },
});
