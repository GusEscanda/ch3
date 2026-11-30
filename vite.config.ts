import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative base so the build works when served from a sub-path (e.g. GitHub Pages: /chase/)
  base: './',
  test: {
    include: ['src/**/*.test.ts'],
  },
});
