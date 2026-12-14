import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
  // GitHub Pages serves the test mirror under /bangkok-buildable/; Vercel serves it at the root.
  base: process.env.VITE_BASE ?? '/',
  plugins: [react()],
  resolve: {
    alias: { '@engine': fileURLToPath(new URL('../engine/src/index.ts', import.meta.url)) },
  },
  // The engine and the research data live beside app/, outside Vite's default serving root.
  server: { fs: { allow: ['..'] } },
  worker: { format: 'es' },
  build: {
    // maplibre-gl alone is about 1 MB minified and cannot be split further.
    chunkSizeWarningLimit: 1100,
    rolldownOptions: {
      output: {
        advancedChunks: {
          groups: [
            { name: 'maplibre', test: /node_modules[\\/]maplibre-gl/ },
            { name: 'deck', test: /node_modules[\\/](@deck\.gl|@luma\.gl|@math\.gl|@loaders\.gl)/ },
          ],
        },
      },
    },
  },
})
