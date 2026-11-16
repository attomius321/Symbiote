import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Hive's words, the viewer's one runtime import from core (decision 1147): its source, so the
    // bundle needs no build of core first, and takes that file alone.
    alias: {
      '@symbiote/core/hive-words': fileURLToPath(
        new URL('../core/src/hive-words.ts', import.meta.url),
      ),
    },
  },
  // Relative asset URLs: `symbiote view` serves the build from any path.
  base: './',
  build: { outDir: 'dist', emptyOutDir: true },
});
