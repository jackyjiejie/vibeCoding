import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 开发服务器固定 127.0.0.1:5173，/api 代理到本地只读服务 127.0.0.1:4310。
// 生产构建由后端同源托管（http://127.0.0.1:4310），页面只与 127.0.0.1 通信。
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:4310',
        changeOrigin: true
      }
    }
  },
  preview: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true
  }
});
