// Төрт қосымшаның веб-нұсқасын web/apps ішіне жинайды, оны сервер /apps/seller, /apps/client, /apps/courier, /apps/admin деп береді
// Қосымша коды өзгерген сайын: npm run build:web
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const apps = require('./apps.json');
const out = path.join(__dirname, '../web/apps');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tasy-web-'));
execFileSync('npx', ['expo', 'export', '-p', 'web', '--output-dir', tmp], { cwd: __dirname, stdio: 'inherit' });

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = walk(tmp);
fs.mkdirSync(path.join(out, 'media'), { recursive: true });
let js = fs.readFileSync(files.find((f) => f.endsWith('.js')), 'utf8');
// Файл жолдары салыстырмалы, сондықтан бет кез келген папкадан ашылады
for (const f of files.filter((x) => /\.(ttf|png|jpg)$/.test(x))) {
  const url = '/' + path.relative(tmp, f).split(path.sep).join('/');
  const name = 'media/' + path.basename(f).replace(/\.[0-9a-f]{32}\./, '.');
  if (!js.includes(url)) throw new Error('Жинақта жоқ: ' + url);
  js = js.replaceAll(url, name);
  fs.copyFileSync(f, path.join(out, name));
}
fs.writeFileSync(path.join(out, 'app.js'), js);

for (const [key, a] of Object.entries(apps)) {
  fs.copyFileSync(path.join(__dirname, 'assets', key, 'icon.png'), path.join(out, 'media', key + '.png'));
  fs.writeFileSync(path.join(out, key + '.webmanifest'), JSON.stringify({ name: a.name, short_name: a.name, id: '/apps/' + key, start_url: '/apps/' + key, scope: '/apps/' + key, display: 'standalone', background_color: '#ffffff', theme_color: '#ffffff', lang: 'kk', icons: [{ src: `media/${key}.png`, sizes: '1024x1024', type: 'image/png' }] }, null, 2) + '\n');
  fs.writeFileSync(path.join(out, key + '.html'), `<!DOCTYPE html>
<html lang="kk">
<head>
<meta charset="utf-8">
<title>${a.name}</title>
<meta name="description" content="${a.about}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="manifest" href="${key}.webmanifest">
<link rel="icon" href="media/${key}.png">
<link rel="apple-touch-icon" href="media/${key}.png">
<style>
html, body { height: 100%; margin: 0; overflow: hidden }
body { display: flex; justify-content: center; background: #e4e1de; font: 16px system-ui, sans-serif }
#root { display: flex; width: 100%; max-width: 430px; height: 100%; height: 100dvh; overflow: hidden }
#root > p { margin: auto }
@media (prefers-color-scheme: dark) { body { background: #0a0a0a; color: #ccc } }
</style>
</head>
<body>
<div id="root"><p>Жүктелуде…</p></div>
<script>window.TASY_APP = '${key}';</script>
<script src="app.js"></script>
</body>
</html>
`);
}
console.log('web/apps:', Object.keys(apps).join(', '));
