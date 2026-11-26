import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Compila a archivos estáticos para public_html. La API PHP vive en /api.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      'next/link': path.resolve(__dirname, 'src/shims/link.tsx'),
      'next/navigation': path.resolve(__dirname, 'src/shims/navigation.ts'),
    },
  },
  build: { outDir: '../dist/public_html', emptyOutDir: true, assetsDir: 'assets' },
  server: { proxy: { '/api': 'http://localhost:8080' } },
})
