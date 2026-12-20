import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      // Proxy API calls to backend in development
      '/auth': 'http://localhost:4000',
      '/folders': 'http://localhost:4000',
      '/documents': 'http://localhost:4000',
      '/search': 'http://localhost:4000',
      '/admin': 'http://localhost:4000',
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
