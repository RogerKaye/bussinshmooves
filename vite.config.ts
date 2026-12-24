import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base ensures assets load cleanly on GitHub Pages subpaths
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
  },
  server: {
    host: true,
    port: 5173,
  },
});
