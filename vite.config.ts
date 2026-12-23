import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  server: { port: 3000, host: '0.0.0.0' },
  preview: { port: 3000, host: '0.0.0.0' },
  build: { outDir: 'dist', emptyOutDir: true, target: 'chrome120' },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
