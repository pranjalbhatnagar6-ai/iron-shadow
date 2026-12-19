import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    proxy: {
      // dev only: route /api to the leaderboard backend on :3001
      '/api': 'http://localhost:3001',
    },
  },
  build: {
    outDir: 'dist',
    target: 'es2020',
  },
});
