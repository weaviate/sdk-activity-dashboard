import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Build one self-contained dist/index.html (scripts, styles, fonts, images, and
// the data snapshot inlined) so it opens straight from disk. Browsers block
// file:// pages from loading separate module scripts or fetching JSON.
export default defineConfig({
  base: "./",
  plugins: [viteSingleFile()],
  build: { assetsInlineLimit: Number.MAX_SAFE_INTEGER },
});
