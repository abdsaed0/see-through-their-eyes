import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1600 },
  worker: { format: 'es' },
  server: { port: 5199, strictPort: true, watch: { ignored: ['**/.tmp/**', '**/screenshots/**'] } },
});
