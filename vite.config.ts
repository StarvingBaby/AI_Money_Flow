import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // origin: github.com/StarvingBaby/AI_Money_Flow. Hash navigation keeps
  // direct links and reloads on the repository's Pages index document.
  // BASE_URL also prefixes static financial JSON requests/download links.
  base: '/AI_Money_Flow/',
  build: { rollupOptions: { output: { manualChunks: { charts: ['recharts'] } } } },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    css: false,
    restoreMocks: true,
  },
})
