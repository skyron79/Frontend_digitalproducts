import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  server: {
    proxy: {
      '/api': {
        target: 'https://digital-products-moonproject.onrender.com',
        changeOrigin: true,
      },
    },
  },
  resolve: {
    alias: [{ find: /^three$/, replacement: 'three/webgpu' }],
  },
})
