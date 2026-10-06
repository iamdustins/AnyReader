import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // Ensures relative asset links work on GitHub Pages, Vercel, or local
  build: {
    outDir: 'dist',
    assetsDir: 'assets'
  }
});
