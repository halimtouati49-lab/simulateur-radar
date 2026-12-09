import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// base: './' -> le build fonctionne aussi bien sur Vercel que sur GitHub Pages (sous-dossier).
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: ['.agent37.app'],
  },
  worker: { format: 'es' },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
