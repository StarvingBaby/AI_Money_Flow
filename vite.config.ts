import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Relative assets support both root hosting and a GitHub Pages project path.
  // Navigation uses hashes, so refresh never requests a nested server route.
  base: './',
  build: { rollupOptions: { output: { manualChunks: { charts: ['recharts'] } } } },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    css: false,
    restoreMocks: true,
  },
})
