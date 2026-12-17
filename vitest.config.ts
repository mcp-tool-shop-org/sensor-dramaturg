// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'dogfood/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcovonly'],
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/cli.ts', 'src/index.ts', 'src/contracts/**'],
      thresholds: {
        branches: 80,
        statements: 90,
      },
    },
  },
});
