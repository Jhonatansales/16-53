import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    open: true,
    port: 5173,
    proxy: {
      '/process_payment': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        secure: false
      },
      '/create_pix_payment': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        secure: false
      },
      '/calculate-shipping': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        secure: false
      },
      '/webhook': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        secure: false
      },
      '/payment_status': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        secure: false
      },
    }
  }
})