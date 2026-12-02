import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// The SPA is served by Flask out of 'app/static/react/'. Flask only exposes
// files under '/static/<path:filename>', so every asset URL Vite emits must
// be prefixed with '/static/react/'. Without this, Vite emits absolute
// '/assets/...' URLs, every JS/CSS request 404s, and the page renders blank.
export default defineConfig({
  base: '/static/react/',
  plugins: [
    react(),
    VitePWA({
      base: '/static/react/',
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'robots.txt'],
      manifest: {
        name: 'PicoBrew Server',
        short_name: 'PicoBrew',
        description: 'PicoBrew Server - Home Brewing Control',
        theme_color: '#f59e0b',
        background_color: '#0f0f0f',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      }
    })
  ],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:80',
        changeOrigin: true
      },
      '/socket.io': {
        target: 'http://localhost:80',
        ws: true
      }
    }
  },
  build: {
    outDir: '../app/static/react',
    emptyOutDir: true
  }
})
