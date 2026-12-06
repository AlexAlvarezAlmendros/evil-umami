import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  // postcss.config.js tiene el formato de Next (plugins como cadenas), que Vite
  // no entiende: cualquier componente que importe CSS rompía su test. En los
  // tests no hace falta procesar CSS.
  css: {
    postcss: {},
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test/setup.ts'],
  },
});
