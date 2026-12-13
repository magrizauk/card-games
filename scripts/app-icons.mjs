// Redraws every app icon (Windows .ico, taskbar and Start menu PNGs) from public/app-icon.svg.
// Run: npm run icons   (draws with Microsoft Edge on Windows, or set CHROMIUM_PATH)
import { chromium } from 'playwright-core';
import { readFileSync, existsSync, mkdtempSync, readdirSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(join(root, 'public/app-icon.svg'), 'utf8');
const opts = process.env.CHROMIUM_PATH
  ? { executablePath: process.env.CHROMIUM_PATH }
  : existsSync('/opt/pw-browsers/chromium')
    ? { executablePath: '/opt/pw-browsers/chromium' }
    : { channel: 'msedge' };

const tmp = mkdtempSync(join(tmpdir(), 'app-icons-'));
const png = join(tmp, 'icon-1024.png');
const browser = await chromium.launch(opts);
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
await page.setContent(`<body style="margin:0">${svg.replace('<svg ', '<svg width="1024" height="1024" ')}</body>`);
await page.screenshot({ path: png, omitBackground: true });
await browser.close();

// Let Tauri make the sizes, then keep only the desktop icons this repo uses.
const out = join(tmp, 'out');
execSync(`npx tauri icon "${png}" -o "${out}"`, { cwd: root, stdio: 'ignore' });
const icons = join(root, 'src-tauri/icons');
for (const f of readdirSync(icons)) if (existsSync(join(out, f))) copyFileSync(join(out, f), join(icons, f));
console.log('Redrew src-tauri/icons from public/app-icon.svg');
