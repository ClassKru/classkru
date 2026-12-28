// Synthetic header checks using the real logo and stylesheet in Firefox/WebKit.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const root = path.resolve(__dirname, '..');
const home = process.env.PLAYWRIGHT_HOME || '/Users/supakit/CODEX/ClassKru/outputs/CK-20261215-002/firefox-test';
process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(home, 'browsers');
const engines = require(path.join(home, 'node_modules/playwright'));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const styles = [...html.matchAll(/<link rel="stylesheet" href="([^\"]+)"/g)]
  .map(m => m[1]).filter(s => s.startsWith('css/'))
  .map(s => `<link rel="stylesheet" href="/${s}">`).join('');
const start = html.indexOf('<aside class="sidebar"');
const sidebar = html.slice(start, html.indexOf('</aside>', start) + 8);
const fixture = `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${styles}</head><body>
  <div id="main-app" style="display:flex">${sidebar}<div class="main-content"><div class="app-content"><div id="web-screen-settings"><div class="settings-stack"><div class="settings-mobile-brand" role="img" aria-label="ClassKru"><i></i><b></b></div></div></div></div></div></div></body></html>`;
const mime = {'.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/^\/+/, '');
  if (!name) { res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'}); return res.end(fixture); }
  const file = path.resolve(root, name);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404); return res.end();
  }
  res.writeHead(200, {'Content-Type':mime[path.extname(file)] || 'application/octet-stream'});
  fs.createReadStream(file).pipe(res);
});
async function pixels(page, buffer, points) {
  return page.evaluate(async ({data, points}) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
    const canvas = document.createElement('canvas'); canvas.width = img.width; canvas.height = img.height;
    const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0);
    const all = ctx.getImageData(0, 0, img.width, img.height).data;
    return {points:points.map(([x,y]) => Array.from(ctx.getImageData(x,y,1,1).data).slice(0,3)),
      colorful:Array.from({length:all.length/4},(_,i) => i*4).filter(i => Math.max(all[i],all[i+1],all[i+2])-Math.min(all[i],all[i+1],all[i+2]) > 45).length};
  }, {data:buffer.toString('base64'),points});
}
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    for (const engine of ['firefox','webkit']) {
      const browser = await engines[engine].launch({headless:true});
      try {
        for (const dpr of [1,2]) for (const blocked of [true,false])
        for (const width of [1366,390]) for (const theme of ['light','dark-mode','eye-care-mode']) {
          if (process.env.BRAND_BLOCK_FILTER === '1' && !blocked) continue;
          const page = await browser.newPage({viewport:{width,height:800},deviceScaleFactor:dpr});
          if (blocked) await page.route('**/classkru-brand-filter.svg*', route => route.abort());
          await page.goto(`http://127.0.0.1:${server.address().port}/`);
          await page.evaluate(theme => { if (theme !== 'light') document.documentElement.classList.add(theme); },theme);
          await page.evaluate(async () => { await document.fonts.ready; const img = new Image(); img.src='/logo.png?v=2'; await img.decode(); });
          const selector = width > 768 ? '#app-sidebar .sidebar-brand-mark' : '#web-screen-settings .settings-mobile-brand';
          const logo = page.locator(selector);
          assert(await logo.isVisible(), engine + ' logo visible');
          const shot = await logo.screenshot({scale:'css'});
          const {points, checks} = await logo.evaluate(el => {
            const box = el.getBoundingClientRect(), crops = [...el.querySelectorAll('i,b')];
            const r = crops[0]?.getBoundingClientRect();
            const dx = r ? Math.round(r.left-box.left) : 0, dy = r ? Math.round(r.top-box.top) : 2;
            const checks = [];
            for (let y=12;y<=21;y++) for (let x=9;x<=19;x++) checks.push([dx+x,dy+y]);
            if (!crops.length) return {points:[[1,3],[51,3],[52,31],[59,11],[143,11],[143,29]],checks};
            const corners = crops.flatMap(crop => {
              const r = crop.getBoundingClientRect(), x = Math.round(r.left-box.left), y = Math.round(r.top-box.top);
              return [[x+1,y+1],[x+Math.round(r.width)-2,y+1],[x+Math.round(r.width)-1,y+Math.round(r.height)-1]];
            });
            return {points:corners,checks};
          });
          const actual = await pixels(page,shot,points);
          const check = await pixels(page,shot,checks);
          const hide = await page.addStyleTag({content:selector + '::before,' + selector + '::after,' + selector + ' > i,' + selector + ' > b { visibility:hidden !important; }'});
          const blank = await pixels(page,await logo.screenshot({scale:'css'}),points);
          for (const i of points.keys()) assert(actual.points[i].every((c,j) => Math.abs(c-blank.points[i][j]) <= 8), `${engine} ${width} ${theme} ${dpr}x blocked=${blocked} matte at ${i}: ${JSON.stringify({actual,blank})}`);
          assert(actual.colorful > 100, engine + ' colored logo');
          assert(check.points.some(rgb => Math.min(...rgb) > 190 && Math.max(...rgb)-Math.min(...rgb) < 35), `${engine} ${width} ${theme} white check retained: ${JSON.stringify(check)}`);
          await hide.evaluate(el => el.remove());
          if (process.env.BRAND_SCREENSHOTS) {
            fs.mkdirSync(process.env.BRAND_SCREENSHOTS,{recursive:true});
            await logo.screenshot({scale:'css',path:path.join(process.env.BRAND_SCREENSHOTS,`${engine}-${width}-${theme}-${dpr}x-${blocked ? 'blocked' : 'normal'}.png`)});
          }
          if (width > 768) {
            await page.evaluate(() => document.documentElement.classList.add('sidebar-compact'));
            assert(!(await logo.isVisible()), 'compact hides wordmark');
            await page.evaluate(() => document.documentElement.classList.remove('sidebar-compact'));
            assert(await logo.isVisible(), 'expanded restores wordmark');
          }
          await page.close();
        }
        console.log(engine + ' brand pixels, themes and compact passed');
      } finally { await browser.close(); }
    }
  } finally { server.close(); }
})().catch(err => { console.error(err); process.exitCode=1; });
