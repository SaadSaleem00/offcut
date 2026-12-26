// PDF.js fetches these only for PDFs that need them (missing fonts, Asian text, JPEG 2000).
import { cpSync } from 'node:fs';
for (const dir of ['cmaps', 'standard_fonts', 'wasm']) {
  cpSync(`node_modules/pdfjs-dist/${dir}`, `public/pdfjs/${dir}`, { recursive: true });
}
