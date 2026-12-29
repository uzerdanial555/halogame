// Renders public/icon.svg to the PNG sizes the manifest needs. Run: node scripts/icons.mjs (needs Playwright and Chrome).
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const svg = readFileSync(new URL('../public/icon.svg', import.meta.url), 'utf8');
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
for (const [name, size, pad] of [['icon-192', 192, 0], ['icon-512', 512, 0], ['icon-maskable-512', 512, 0.1], ['apple-touch-icon', 180, 0]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } }), k = Math.round(size * (1 - 2 * pad)), m = Math.round(size * pad);
  await p.setContent(`<style>body{margin:0;background:linear-gradient(#f0a98c 60%,#0e2a31 60%)}svg{display:block;margin:${m}px;width:${k}px;height:${k}px}</style>${svg}`);
  await p.screenshot({ path: new URL(`../public/${name}.png`, import.meta.url).pathname }); await p.close();
}
await b.close();
