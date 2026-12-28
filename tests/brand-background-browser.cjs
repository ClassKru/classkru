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
  <div id="main-app" style="display:flex">${sidebar}<div class="main-content"><div id="web-screen-settings"><div class="settings-stack"><div class="settings-mobile-brand" role="img" aria-label="ClassKru"><i></i><b></b></div></div></div></div></div></body></html>`;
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
        for (const width of [1366,390]) for (const theme of ['light','dark-mode','eye-care-mode']) {
          const page = await browser.newPage({viewport:{width,height:800}});
          await page.goto(`http://127.0.0.1:${server.address().port}/`);
          await page.evaluate(theme => { if (theme !== 'light') document.documentElement.classList.add(theme); },theme);
          await page.evaluate(async () => { await document.fonts.ready; const img = new Image(); img.src='/logo.png?v=2'; await img.decode(); });
          const selector = width > 768 ? '#app-sidebar .sidebar-brand-mark' : '#web-screen-settings .settings-mobile-brand';
          const logo = page.locator(selector);
          assert(await logo.isVisible(), engine + ' logo visible');
          const shot = await logo.screenshot();
          const points = width > 768 ? [[1,4],[59,10],[12,21]] : [[1,3],[60,2],[12,21]];
          const actual = await pixels(page,shot,points);
          const hide = await page.addStyleTag({content:selector + '::before,' + selector + '::after,' + selector + ' > i,' + selector + ' > b { visibility:hidden !important; }'});
          const blank = await pixels(page,await logo.screenshot(),points);
          for (let i=0;i<2;i++) assert(actual.points[i].every((c,j) => Math.abs(c-blank.points[i][j]) <= 6), `${engine} ${width} ${theme} matte at ${i}: ${JSON.stringify({actual,blank})}`);
          assert(actual.colorful > 100, engine + ' colored logo');
          assert(Math.min(...actual.points[2]) > 175, engine + ' white check retained: ' + JSON.stringify(actual));
          await hide.evaluate(el => el.remove());
          if (process.env.BRAND_SCREENSHOTS) {
            fs.mkdirSync(process.env.BRAND_SCREENSHOTS,{recursive:true});
            await logo.screenshot({path:path.join(process.env.BRAND_SCREENSHOTS,`${engine}-${width}-${theme}.png`)});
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
