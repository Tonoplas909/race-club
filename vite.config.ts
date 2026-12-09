import { defineConfig } from 'vitest/config';
import pkg from './package.json';

export default defineConfig({
  // chemins relatifs : le même build marche en local et sur GitHub Pages
  base: './',
  define: { __VERSION__: JSON.stringify(`v${pkg.version}`) },
  // three.js fait à lui seul ~500 ko
  build: { chunkSizeWarningLimit: 800 },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
