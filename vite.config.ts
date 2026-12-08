import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// AMFI's NAV file sends no CORS header, so it is proxied through the same origin.
const proxy = {
  '/amfi/NAVAll.txt': {
    target: 'https://portal.amfiindia.com',
    changeOrigin: true,
    followRedirects: true,
    rewrite: () => '/spages/NAVAll.txt',
  },
};

export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
  build: {
    rollupOptions: {
      output: { manualChunks: { charts: ['recharts'], react: ['react', 'react-dom', 'react-router-dom'] } },
    },
  },
});
