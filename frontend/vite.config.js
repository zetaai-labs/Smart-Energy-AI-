import process from 'node:process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// In dev, the backend is reached through this proxy, so the browser sees one origin
// (no CORS setup needed). In production set VITE_API_URL / VITE_WS_URL instead.
const BACKEND = process.env.VITE_BACKEND_PROXY || 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // three.js (3D twin) and ECharts are lazy chunks loaded only by the pages that use them
    chunkSizeWarningLimit: 1000,
  },
  server: {
    proxy: {
      '/api': BACKEND,
      '/health': BACKEND,
      '/ws': { target: BACKEND.replace(/^http/, 'ws'), ws: true },
    },
  },
})
