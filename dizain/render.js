const { chromium } = require('playwright');
(async () => {
  const [, , src, pdf, shots] = process.argv;
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('file://' + src);
  await p.evaluate(() => document.fonts.ready);
  await p.pdf({ path: pdf, width: '148mm', height: '210mm', printBackground: true, preferCSSPageSize: true });
  if (shots) {
    await p.setViewportSize({ width: 560, height: 794 });
    const els = await p.$$('.page');
    for (let i = 0; i < els.length; i++) await els[i].screenshot({ path: `${shots}-${i + 1}.png` });
  }
  await b.close();
})();
