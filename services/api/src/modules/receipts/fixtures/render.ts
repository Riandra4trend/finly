// Renders the DEMO receipts (./demo-receipts.ts) to PNG with sharp (SVG text,
// monospace), one image per photo. Re-run after changing a DEMO receipt:
//   pnpm --filter @finly/api fixtures:receipts
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { DEMO_RECEIPTS, demoReceiptFiles } from './demo-receipts.ts';

const FONT_SIZE = 28;
const LINE_HEIGHT = 42;
const WIDTH = 640;
const PAD = 36;

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function receiptSvg(lines: readonly string[]): string {
  const height = PAD * 2 + lines.length * LINE_HEIGHT;
  const text = lines
    .map(
      (line, i) =>
        `<text x="${PAD}" y="${PAD + (i + 1) * LINE_HEIGHT - 12}" font-family="Courier New, DejaVu Sans Mono, monospace" font-size="${FONT_SIZE}" fill="#1b1b1b" xml:space="preserve">${escape(line)}</text>`,
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}"><rect width="100%" height="100%" fill="#fbfaf6"/>${text}</svg>`;
}

export async function renderReceipt(lines: readonly string[]): Promise<Buffer> {
  return sharp(Buffer.from(receiptSvg(lines))).png({ compressionLevel: 9 }).toBuffer();
}

async function main(): Promise<void> {
  for (const receipt of DEMO_RECEIPTS) {
    const files = demoReceiptFiles(receipt);
    const pages = receipt.pages ?? [{ from: 0, to: receipt.lines.length }];
    for (const [i, page] of pages.entries()) {
      const png = await renderReceipt(receipt.lines.slice(page.from, page.to));
      writeFileSync(fileURLToPath(new URL(`./${files[i]}`, import.meta.url)), png);
      console.log(`${files[i]}: ${png.length} bytes`);
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
