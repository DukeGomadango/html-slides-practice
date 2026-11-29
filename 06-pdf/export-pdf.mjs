// 06-pdf のデッキを、1枚1ページの PDF に書き出す。
//
//   npm run pdf        … deck.pdf(3D を画像に差し替え、アニメを完成形にしてから印刷)
//   npm run pdf:raw    … deck-raw.pdf(準備なしでそのまま印刷。白抜けなどを見比べる用)
//
// ES Module の HTML はファイルを直接開くと動かないので、リポジトリのルートを
// 配る小さなサーバーをこのスクリプトの中で立ててから開く。

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');            // html-slides-practice のルート
const raw = process.argv.includes('--raw');
const out = join(here, raw ? 'deck-raw.pdf' : 'deck.pdf');

/* ---- 静的ファイルのサーバー ---- */
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
};
const server = createServer(async (req, res) => {
  try {
    let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    let file = join(root, p);
    if (!file.startsWith(root)) throw new Error('outside');
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404); res.end('not found');
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
// page.pdf() は印刷なので beforeprint が発火し、デッキ側の準備が自動で走る。
// --raw では ?noprep を付けて、その自動の準備も止める。
const url = `http://127.0.0.1:${server.address().port}/06-pdf/${raw ? '?noprep' : ''}`;

/* ---- 書き出し ---- */
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('console', (m) => { if (m.type() === 'error') console.error('[page]', m.text()); });
  page.on('pageerror', (e) => console.error('[page]', e.message));

  // STEP 1-2: 開いて、CDN のライブラリ・Webフォント・スクリプトの準備を待つ
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
  await page.evaluate(() => document.fonts.ready);

  // STEP 3: 完成形にそろえる(--raw のときは飛ばす)
  if (!raw) await page.evaluate(() => window.preparePrint());

  // STEP 4: 印刷。大きさは CSS の @page に従う
  await page.pdf({
    path: out,
    preferCSSPageSize: true,   // @page { size: 1920px 1080px } を使う
    printBackground: true,     // 背景色を残す(既定では消える)
  });
  const pages = await page.evaluate(() => document.querySelectorAll('.slide').length);
  console.log(`書き出しました: ${out}(スライド ${pages} 枚)`);
} finally {
  await browser.close();
  server.close();
}
