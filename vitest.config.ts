import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Many tests play whole years; a busy machine must not fail them.
    testTimeout: 300_000,
  },
});
