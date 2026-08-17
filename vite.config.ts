import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    host: '0.0.0.0',
    // 开发环境将接口转发到本地 Spring Boot 服务。
    proxy: { '/api': { target: 'http://localhost:31030', changeOrigin: true } },
  },
})
