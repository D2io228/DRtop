import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // Relative URLs: the build runs from any sub-path or inside a sandboxed preview.
  base: './',
  server: { host: true },
  // The repository root belongs to another app with a Tailwind PostCSS config.
  // An inline (empty) config stops Vite from walking up and picking it up.
  css: { postcss: { plugins: [] } },
  // One file with the whole game: sprites, worlds and sounds are made by its code, there is nothing else to load.
  build: { chunkSizeWarningLimit: 2000 },
  // Tests that let whole years pass take their time on a busy machine.
  test: { testTimeout: 40000 },
});
