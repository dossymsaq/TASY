const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 1000 }, deviceScaleFactor: 1 });
  p.on('pageerror', e => console.log('err', e.message));
  await p.goto('file://' + path.join(__dirname, process.argv[2] || 'b.html')); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400);
  for (const el of await p.$$('.bn')) { const id = await el.getAttribute('id'); await el.screenshot({ path: path.join(__dirname, process.argv[3] || 'out', id + '.png') }); }
  await b.close();
})();
