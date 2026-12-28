import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    // SEM_PWA=1 gera a versão de demonstração (sem instalação/offline).
    !process.env.SEM_PWA && VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Chácara Mendes',
        short_name: 'Chácara Mendes',
        lang: 'pt-BR',
        start_url: './',
        display: 'standalone',
        background_color: '#0b1324',
        theme_color: '#0b1324',
        icons: [{ src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
  ],
})
