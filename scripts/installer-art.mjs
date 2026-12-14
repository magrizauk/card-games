// Draws the Windows installer's sidebar (164x314) and header (150x57) bitmaps
// from the app icon and the default card faces, and writes them as 24-bit BMPs
// into src-tauri/installer/. Run: node scripts/installer-art.mjs
// Draws with Microsoft Edge on Windows (or set CHROMIUM_PATH to another Chromium).
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'src-tauri', 'installer');
const svg = (p) => 'data:image/svg+xml;base64,' + readFileSync(join(root, p)).toString('base64');
const icon = svg('public/app-icon.svg');
const face = (c) => svg(`public/decks/vector/faces/${c}.svg`);

/** Chromium to draw with: CHROMIUM_PATH, the cloud sandbox's copy, or Microsoft Edge on Windows. */
function browserOptions() {
  if (process.env.CHROMIUM_PATH) return { executablePath: process.env.CHROMIUM_PATH };
  if (existsSync('/opt/pw-browsers/chromium')) return { executablePath: '/opt/pw-browsers/chromium' };
  return { channel: 'msedge' };
}

const font = `font-family: 'Segoe UI', Inter, 'DejaVu Sans', sans-serif;`;
const card = (code, x, y, rot, w) =>
  `<img src="${face(code)}" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;transform:rotate(${rot}deg);transform-origin:50% 100%;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35));border-radius:${w * 0.06}px;outline:1px solid rgba(0,0,0,.25);outline-offset:-1px">`;

const sidebar = `<div style="position:relative;width:164px;height:314px;overflow:hidden;${font}
  background:linear-gradient(180deg,#2f6fdb 0%,#1d4fb0 45%,#132f6e 100%)">
  <img src="${icon}" style="position:absolute;left:46px;top:26px;width:72px;height:72px;filter:drop-shadow(0 3px 6px rgba(0,0,0,.35))">
  <div style="position:absolute;top:106px;width:100%;text-align:center;color:#fff;font-size:21px;font-weight:600;letter-spacing:.2px;text-shadow:0 1px 2px rgba(0,0,0,.4)">Grand Deck</div>
  <div style="position:absolute;top:136px;width:100%;text-align:center;color:#dfe8f7;font-size:10.5px;line-height:15px">Spider · FreeCell · Solitaire<br>Hearts · Whist</div>
  ${card('QH', 30, 200, -16, 58)}
  ${card('KS', 53, 192, 0, 58)}
  ${card('AS', 76, 200, 16, 58)}
</div>`;

const header = `<div style="position:relative;width:150px;height:57px;overflow:hidden;background:#fff;${font}">
  <img src="${icon}" style="position:absolute;left:8px;top:8px;width:41px;height:41px">
  ${card('QH', 68, 9, -14, 27)}
  ${card('KS', 86, 5, 0, 27)}
  ${card('AS', 104, 9, 14, 27)}
</div>`;

/** Encodes RGBA pixels as a bottom-up 24-bit BMP (what NSIS expects). */
function bmp24(w, h, rgba) {
  const row = Math.ceil((w * 3) / 4) * 4;
  const size = 54 + row * h;
  const b = Buffer.alloc(size);
  b.write('BM', 0);
  b.writeUInt32LE(size, 2);
  b.writeUInt32LE(54, 10);
  b.writeUInt32LE(40, 14);
  b.writeInt32LE(w, 18);
  b.writeInt32LE(h, 22);
  b.writeUInt16LE(1, 26);
  b.writeUInt16LE(24, 28);
  b.writeUInt32LE(row * h, 34);
  b.writeInt32LE(2835, 38);
  b.writeInt32LE(2835, 42);
  for (let y = 0; y < h; y++) {
    const dst = 54 + (h - 1 - y) * row;
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4;
      b[dst + x * 3] = rgba[s + 2];
      b[dst + x * 3 + 1] = rgba[s + 1];
      b[dst + x * 3 + 2] = rgba[s];
    }
  }
  return b;
}

const browser = await chromium.launch(browserOptions());
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [name, html, w, h] of [
  ['sidebar', sidebar, 164, 314],
  ['header', header, 150, 57],
]) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<body style="margin:0">${html}</body>`);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  const png = await page.screenshot({ clip: { x: 0, y: 0, width: w, height: h } });
  writeFileSync(join(out, `${name}.png`), png);
  // Read the pixels back through a canvas so no image library is needed.
  const rgba = await page.evaluate(
    async ({ b64, w, h }) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + b64;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      return Array.from(g.getImageData(0, 0, w, h).data);
    },
    { b64: png.toString('base64'), w, h },
  );
  writeFileSync(join(out, `${name}.bmp`), bmp24(w, h, rgba));
  console.log(`wrote src-tauri/installer/${name}.bmp`);
}
await browser.close();
