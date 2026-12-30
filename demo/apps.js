// Төрт қосымшаның сілтемемен ашылатын демосы: demo/dist-apps/{seller,client,courier,admin}
// Алдымен npm run build (backend.js осыдан алынады), содан кейін npm run apps
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.join(__dirname, '..'), out = path.join(__dirname, 'dist-apps');
const apps = require('../mobile/apps.json');
const web = fs.mkdtempSync(path.join(os.tmpdir(), 'tasy-web-'));
execFileSync('npx', ['expo', 'export', '-p', 'web', '--output-dir', web], { cwd: path.join(root, 'mobile'), stdio: 'inherit' });

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = walk(web);
let js = fs.readFileSync(files.find((f) => f.endsWith('.js')), 'utf8');
// Бет кез келген папкадан ашылуы үшін файл жолдары қысқа әрі салыстырмалы
const media = files.filter((f) => /\.(ttf|png|jpg)$/.test(f)).map((f) => {
  const url = '/' + path.relative(web, f).split(path.sep).join('/');
  const name = 'media/' + path.basename(f).replace(/\.[0-9a-f]{32}\./, '.');
  if (!js.includes(url)) throw new Error('Жинақта жоқ: ' + url);
  js = js.replaceAll(url, name);
  return [f, name];
});

const page = (key, a) => `<!DOCTYPE html>
<html lang="kk">
<head>
<meta charset="utf-8">
<title>${a.name}</title>
<meta name="claude:search" content="${a.name} мобильді қосымшасының жұмыс істейтін демосы, қазақша. ${a.about}. Қала ішінде жеткізу қызметі, delivery app demo, сарғыш түсті телефон экраны. Деректер ойдан алынған.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="media/icon.png">
<style>
:root { color-scheme: light dark; --bg: light-dark(#e4e1de, #0a0a0a); --ink: light-dark(#4a4a4a, #c9c9c9); }
:root[data-theme=light] { color-scheme: light } :root[data-theme=dark] { color-scheme: dark }
* { box-sizing: border-box }
html, body { height: 100%; margin: 0; overflow: hidden }
body { background: var(--bg); color: var(--ink); font: 12.5px/1.3 system-ui, sans-serif; white-space: nowrap; display: flex; flex-direction: column; align-items: center }
#demo { width: 100%; max-width: 430px; display: flex; align-items: center; justify-content: space-between; padding: 0 16px; min-height: 40px; flex: none }
#demo button { font: inherit; font-weight: 600; color: inherit; background: none; border: 0; padding: 10px 0; min-height: 40px; text-decoration: underline; cursor: pointer }
#root { white-space: normal; display: flex; flex: 1; min-height: 0; width: 100%; max-width: 430px; overflow: hidden }
#wait { margin: auto; font-size: 16px }
@media (min-width: 600px) { #root { border-radius: 28px; margin-bottom: 20px } }
</style>
</head>
<body>
<div id="demo"><span>Демо, ойдан алынған дерек</span><button id="reset" type="button">Басынан бастау</button></div>
<div id="root"><p id="wait">Жүктелуде…</p></div>
<script src="sql-asm.js"></script>
<script src="backend.js"></script>
<script>
window.TASY_APP = '${key}'; window.TASY_DEMO = true; window.TASY_SITE = 'https://tasy.example';
${key === 'client' ? "try { if (!localStorage.getItem('tasy_codes')) localStorage.setItem('tasy_codes', '[\"K7QX2M9A\"]'); } catch {}\n" : ''}{
  // API сұраныстары браузер ішіндегі серверге барады
  const real = window.fetch.bind(window);
  window.fetch = (url, opt) => { const m = String(url).match(/\\/api(\\/.*)$/); return m ? demoFetch(m[1], opt) : real(url, opt); };
  // Көрермен таңдаған түс (data-theme) жүйе түсінен басым
  const mm = window.matchMedia.bind(window), subs = new Set(), root = document.documentElement;
  const isDark = () => (root.dataset.theme || (mm('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  const dark = { media: '(prefers-color-scheme: dark)', get matches() { return isDark(); }, addListener: (f) => subs.add(f), removeListener: (f) => subs.delete(f), addEventListener: (_, f) => subs.add(f), removeEventListener: (_, f) => subs.delete(f) };
  window.matchMedia = (q) => (/prefers-color-scheme:\\s*dark/.test(q) ? dark : mm(q));
  const tell = () => subs.forEach((f) => f({ matches: isDark(), media: dark.media }));
  new MutationObserver(tell).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  mm('(prefers-color-scheme: dark)').addEventListener('change', tell);
  document.getElementById('reset').addEventListener('click', () => { try { localStorage.clear(); } catch {} location.reload(); });
}
</script>
<script src="app.js"></script>
</body>
</html>
`;
for (const [key, a] of Object.entries(apps)) {
  const dir = path.join(out, key);
  fs.mkdirSync(path.join(dir, 'media'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), page(key, a));
  fs.writeFileSync(path.join(dir, 'app.js'), js);
  for (const f of ['sql-asm.js', 'backend.js', 'sql-js-license.txt']) fs.copyFileSync(path.join(__dirname, 'dist', f), path.join(dir, f));
  for (const [from, to] of media) fs.copyFileSync(from, path.join(dir, to));
  fs.copyFileSync(path.join(root, 'mobile/assets', key, 'icon.png'), path.join(dir, 'media/icon.png'));
}
console.log('demo/dist-apps:', Object.keys(apps).join(', '));
