const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const names = process.argv.slice(2);
  const b = await chromium.launch();
  for (const n of names) {
    const p = await b.newPage({ deviceScaleFactor: 2 });
    await p.goto('file://' + path.join(__dirname, n + '.html'));
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(400);
    await p.pdf({ path: path.join(__dirname, n + '.pdf'), preferCSSPageSize: true, printBackground: true });
    const els = await p.$$('.pg');
    for (let i = 0; i < els.length; i++) await els[i].screenshot({ path: path.join(__dirname, `${n}-${i + 1}.png`) });
    await p.close();
  }
  await b.close();
})();
