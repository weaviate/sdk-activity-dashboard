import { spawnSync } from "node:child_process";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const revision = spawnSync("git", ["describe", "--tags", "--match", "v[0-9]*", "--always"], {
  cwd: import.meta.dirname,
  encoding: "utf8",
});

// Build one self-contained dist/index.html (scripts, styles, fonts, images, and
// the data snapshot inlined) so it opens straight from disk. Browsers block
// file:// pages from loading separate module scripts or fetching JSON.
export default defineConfig({
  base: "./",
  define: { __DASHBOARD_VERSION__: JSON.stringify(revision.status === 0 ? revision.stdout.trim() : "unversioned") },
  plugins: [viteSingleFile()],
  build: { assetsInlineLimit: Number.MAX_SAFE_INTEGER },
});
