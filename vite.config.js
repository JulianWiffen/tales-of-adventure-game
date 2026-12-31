import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// One self-contained index.html: works as a Claude artifact, an itch.io HTML5 upload, or opened from disk.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  build: { outDir: 'dist', target: 'es2020', minify: false },
});
