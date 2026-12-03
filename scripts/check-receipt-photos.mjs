/**
 * Local-only OCR diagnostic script that runs Tesseract.js across cropped receipt photos
 * and prints reconstructed row output for visual inspection.
 *
 * When to run: Manually when tuning or debugging receipt layout parsing on sample images.
 * Prerequisites: Run `node scripts/prepare-ocr.mjs` first so `public/receipt-ocr/` contains
 * `eng.traineddata.gz`; no environment variables required.
 * Example: `pnpm exec node scripts/check-receipt-photos.mjs /path/to/cropped-receipt.png`
 *
 * Connects to:
 * - `src/lib/ocr-layout.ts` (`receiptRows`) to verify row grouping from word bounding boxes.
 * - `public/receipt-ocr/` assets prepared by `scripts/prepare-ocr.mjs` (mirrors `src/lib/ocr.ts`).
 */
import { createWorker, PSM } from 'tesseract.js';
import { receiptRows } from '../src/lib/ocr-layout.ts';

const paths = process.argv.slice(2);
if (!paths.length) throw new Error('Pass one or more cropped receipt image paths.');

// Point Tesseract at the local `public/receipt-ocr` model and disable disk caching between runs.
const worker = await createWorker('eng', 1, { langPath: 'public/receipt-ocr', cacheMethod: 'none' });
try {
  for (const path of paths) {
    // Compare both segmentation modes just like `createOcrSession` in `src/lib/ocr.ts`.
    for (const mode of [PSM.AUTO, PSM.SINGLE_BLOCK]) {
      await worker.setParameters({ tessedit_pageseg_mode: mode });
      const result = await worker.recognize(path, { rotateAuto: true }, { text: true, blocks: true });
      // Flatten Tesseract's nested hierarchy into word bounding boxes for `receiptRows`.
      const words = result.data.blocks.flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines.flatMap((line) => line.words)));
      console.log(`Layout ${mode}: ${path}\n${receiptRows(words)}`);
    }
  }
} finally {
  await worker.terminate();
}
