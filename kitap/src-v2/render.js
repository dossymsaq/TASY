const { chromium } = require('playwright');
(async () => {
  const [, , src, pdf, shots, which] = process.argv;
  const b = await chromium.launch();
  const p = await b.newPage();
  p.on('console', m => { if (m.type() === 'error') console.log('console:', m.text()); });
  await p.goto(src);
  await p.waitForFunction(() => window.__pagedDone === true, null, { timeout: 180000 });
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
  const n = await p.$$eval('.pagedjs_page', e => e.length);
  console.log('pages', n);
  await p.pdf({ path: pdf, preferCSSPageSize: true, printBackground: true });
  if (shots) {
    const list = which ? which.split(',').map(Number) : [];
    const els = await p.$$('.pagedjs_page');
    for (const i of list) if (els[i - 1]) await els[i - 1].screenshot({ path: `${shots}-${i}.png` });
  }
  await b.close();
})();
