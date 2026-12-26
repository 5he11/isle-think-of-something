import { defineConfig } from 'vitest/config'
export default defineConfig({
  test: {
    include: ['**/*.test.{ts,tsx}'],
    exclude: ['node_modules/**', 'dist/**'],
    testTimeout: 15000,
    maxWorkers: 4,
  },
})
