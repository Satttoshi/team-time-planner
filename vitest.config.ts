import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/test-utils/**',
        // Root layout: needs the Next.js compiler for next/font and renders <html>,
        // which jsdom cannot mount inside a test container
        'src/app/layout.tsx',
        // Thin wrapper around Swiper's DOM/touch engine — not meaningful in jsdom
        'src/components/SwiperContainer.tsx',
        // Database connection bootstrap (requires live DATABASE_URL)
        'src/lib/db/index.ts',
      ],
      thresholds: {
        statements: 70,
        branches: 70,
        functions: 70,
        lines: 70,
      },
    },
  },
});
