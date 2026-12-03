/**
 * Stages Tesseract.js worker, WASM cores, and English OCR traineddata into `public/receipt-ocr/`
 * so client-side receipt scanning works offline without external CDN requests.
 *
 * When to run: Automatically before `pnpm dev` and `pnpm build` (see `package.json`),
 * or manually after upgrading `tesseract.js` / `@tesseract.js-data/eng`.
 * Prerequisites: Dependencies installed (`pnpm install`); no environment variables required.
 * Example: `node scripts/prepare-ocr.mjs`
 *
 * Connects to:
 * - Served from `/receipt-ocr/*` for `createOcrSession` in `src/lib/ocr.ts`
 *   (used by `src/components/ReceiptScanner.vue` and `src/views/Products.vue`).
 */
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { mkdirSync, copyFileSync, readdirSync } from "node:fs";

const require = createRequire(import.meta.url);
const workerRoot = dirname(require.resolve("tesseract.js/package.json"));
// Resolve `tesseract.js-core` from inside `tesseract.js` because pnpm does not hoist transitive deps.
const workerRequire = createRequire(join(workerRoot, "package.json"));
const coreRoot = dirname(
  workerRequire.resolve("tesseract.js-core/package.json"),
);
const modelRoot = dirname(
  require.resolve("@tesseract.js-data/eng/package.json"),
);
const target = "public/receipt-ocr";

mkdirSync(target, { recursive: true });
copyFileSync(
  join(workerRoot, "dist/worker.min.js"),
  join(target, "worker.min.js"),
);
// Copy all SIMD and fallback `.wasm` / `.wasm.js` core builds so Tesseract can pick the right one at runtime.
for (const file of readdirSync(coreRoot)) {
  if (file.endsWith(".wasm") || file.endsWith(".wasm.js"))
    copyFileSync(join(coreRoot, file), join(target, file));
}
copyFileSync(
  join(modelRoot, "4.0.0_best_int/eng.traineddata.gz"),
  join(target, "eng.traineddata.gz"),
);
