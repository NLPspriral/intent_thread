import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [vue(), react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true
  }
});
