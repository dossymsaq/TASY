const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ deviceScaleFactor: 4 });
  await p.goto('http://localhost:8766/v2book/book2.html');
  await p.waitForFunction(() => window.__pagedDone === true, null, { timeout: 180000 });
  await p.evaluate(() => { const pg = document.querySelector('.pagedjs_page'); const box = pg.querySelector('.pagedjs_pagebox'); const wm = document.createElement('div'); wm.className = 'wm dark'; wm.textContent = 'kz_jer'; box.style.position = 'relative'; box.appendChild(wm); });
  const el = await p.$('.pagedjs_page');
  await el.screenshot({ path: 'cover-hi.png' });
  await b.close();
})();
