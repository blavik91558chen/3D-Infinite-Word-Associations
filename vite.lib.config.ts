import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      entry: 'src/index.ts',
      name: 'InfiniteWordAssociations',
      formats: ['es'],
      fileName: 'infinite-word-associations',
    },
    outDir: 'dist-lib',
    emptyOutDir: true,
    copyPublicDir: false,
    target: 'es2020',
  },
});
