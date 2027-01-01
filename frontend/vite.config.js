import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Production build is served by nginx under /pacs-ip/ (see README deployment section).
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/pacs-ip/' : '/',
  plugins: [react()],
  server: { port: 5173 },
}));
