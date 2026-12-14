import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['test/**/*.int.spec.ts'],
    // Tests share one database and reset its schema, so files must not run in parallel.
    fileParallelism: false,
    testTimeout: 20_000,
  },
})
