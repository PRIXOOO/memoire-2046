import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    target: 'es2022',
    minify: 'esbuild',
    cssMinify: true,
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: {
        index: 'index.html',
        artefact: 'salle-artefact.html',
        transmission: 'transmission.html',
        essentiel: 'essentiel.html',
      },
    },
  },
});
