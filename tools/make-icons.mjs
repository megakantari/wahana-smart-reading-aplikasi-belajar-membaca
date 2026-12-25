// Membuat ikon PWA dari maskot (memerlukan Playwright; hanya dijalankan saat logo berubah)
import fs from 'node:fs'; import { createRequire } from 'node:module'; const { chromium } = createRequire('/')('playwright');
let s = fs.readFileSync('client/src/art.jsx', 'utf8'); s = s.slice(s.indexOf('const K'), s.indexOf('let overrides')).replace('export const ART', 'globalThis.ART'); (0, eval)(s);
const b = await chromium.launch(), p = await b.newPage();
for (const [f, z, pad] of [['icon-192', 192, 6], ['icon-512', 512, 6], ['icon-maskable', 512, 18]]) { await p.setViewportSize({ width:z, height:z }); await p.setContent(`<body style="margin:0;background:#ffc91f"><svg viewBox="${-pad} ${-pad} ${100 + 2 * pad} ${100 + 2 * pad}" width="${z}" height="${z}"><path d="M50 3L91 26V74L50 97L9 74V26Z" fill="#fff9e8"/><g transform="translate(15 11) scale(.7)">${globalThis.ART.lebah}</g></svg>`); await p.screenshot({ path:`client/public/${f}.png` }); } await b.close();
