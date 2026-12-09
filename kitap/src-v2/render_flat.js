// Same as render.js, but first flattens semi-transparent overlays (map + gradient)
// into opaque JPEG images, so no PDF viewer can mis-paint them (pink tint).
const { chromium } = require('playwright');
(async () => {
  const [, , src, pdf, shots, which] = process.argv;
  const b = await chromium.launch();
  const p = await b.newPage({ deviceScaleFactor: 3 });
  await p.goto(src);
  await p.waitForFunction(() => window.__pagedDone === true, null, { timeout: 180000 });
  const targets = await p.$$('.cover, .partpage, .closing, .chhead .plate');
  for (const el of targets) {
    // keep only background layers visible
    await el.evaluate(e => { for (const c of e.children) if (!c.matches('svg.map, .shade, .fade')) { c.dataset.vis = c.style.visibility; c.style.visibility = 'hidden'; } });
    await el.scrollIntoViewIfNeeded();
    const buf = await el.screenshot({ type: 'jpeg', quality: 90 });
    await el.evaluate((e, data) => {
      e.querySelectorAll(':scope > svg.map, :scope > .shade, :scope > .fade').forEach(x => x.style.display = 'none');
      const img = document.createElement('img');
      img.src = data; img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
      e.insertBefore(img, e.firstChild);
      for (const c of e.children) if (c !== img && 'vis' in c.dataset) { c.style.visibility = c.dataset.vis; delete c.dataset.vis; }
    }, 'data:image/jpeg;base64,' + buf.toString('base64'));
  }
  await p.evaluate(() => Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => i.onload = r))));
  await p.evaluate(() => {
    document.querySelectorAll('.pagedjs_page').forEach(pg => {
      const box = pg.querySelector('.pagedjs_pagebox');
      const wm = document.createElement('div');
      wm.className = 'wm' + (pg.classList.contains('pagedjs_dark_page') ? ' dark' : '');
      wm.textContent = 'kz_jer';
      box.style.position = 'relative';
      box.appendChild(wm);
    });
  });
  console.log('pages', await p.$$eval('.pagedjs_page', e => e.length), 'flattened', targets.length);
  await p.pdf({ path: pdf, preferCSSPageSize: true, printBackground: true });
  if (shots) {
    const els = await p.$$('.pagedjs_page');
    for (const i of (which || '').split(',').map(Number)) if (els[i - 1]) await els[i - 1].screenshot({ path: `${shots}-${i}.png` });
  }
  await b.close();
})();
