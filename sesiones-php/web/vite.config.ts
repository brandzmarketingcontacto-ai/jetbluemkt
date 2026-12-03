import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Producción: archivos estáticos para public_html (la API PHP vive en /api).
// Modo "demo": vista previa autónoma con servidor simulado y datos de ejemplo.
export default defineConfig(({ mode }) => {
  const demo = mode === 'demo'
  return {
    base: demo ? './' : '/',
    publicDir: demo ? 'demo-public' : 'public',
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
        'next/link': path.resolve(__dirname, 'src/shims/link.tsx'),
        'next/navigation': path.resolve(__dirname, 'src/shims/navigation.ts'),
      },
    },
    build: {
      outDir: demo ? '../dist/demo' : '../dist/public_html',
      emptyOutDir: true,
      assetsDir: 'assets',
      // En la demo los nombres son fijos para que cada publicación reemplace los mismos archivos.
      rollupOptions: demo
        ? { output: { entryFileNames: 'assets/[name].js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' } }
        : undefined,
    },
    server: { proxy: { '/api': 'http://localhost:8080' } },
  }
})
