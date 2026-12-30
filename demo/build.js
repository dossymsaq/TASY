// Собирает демо из настоящих файлов web/ и server/ в demo/dist (npm install && npm run build)
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..'), out = path.join(__dirname, 'dist');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');
const write = (name, text) => fs.writeFileSync(path.join(out, name), text);
// Замена обязана сработать: если исходник изменился, сборка остановится
const sub = (text, pairs, file) => pairs.reduce((s, [a, b]) => {
  const next = s.replaceAll(a, typeof a === 'string' ? () => b : b);
  if (next === s) throw new Error(`${file}: не найдено ${a}`);
  return next;
}, text);

fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
for (const d of ['fonts', 'img']) fs.cpSync(path.join(root, 'web', d), path.join(out, d), { recursive: true });
fs.copyFileSync(path.join(root, 'web/icon.svg'), path.join(out, 'icon.svg'));
fs.copyFileSync(path.join(__dirname, 'node_modules/sql.js/dist/sql-asm.js'), path.join(out, 'sql-asm.js'));
fs.copyFileSync(path.join(__dirname, 'node_modules/sql.js/LICENSE'), path.join(out, 'sql-js-license.txt'));

// Сервер
const mods = ['config', 'db', 'payments', 'crm', 'index'].map((m) => `def['./${m}'] = function (module, exports, require, process, __dirname, setInterval, Buffer) {\n${read('server', m + '.js')}\n};\n`);
write('backend.js', `// Сервер TASY внутри браузера. Собрано из server/*.js командой demo/build.js
(() => {
const def = {}, cache = {};
const load = (name) => {
  if (!cache[name]) { const m = cache[name] = { exports: {} }; def[name](m, m.exports, load, { env: { DEMO: '1' }, argv: [] }, '', () => ({ unref() {} }), Buffer); }
  return cache[name].exports;
};
load.main = null;
${read('demo/node.js')}
${read('demo/express.js')}
${mods.join('\n')}
${read('demo/shared.js')}
${read('demo/start.js')}
})();
`);

// Сайт
const link = "https://tasy.example/t/${o.code}";
write('styles.css', sub(read('web/styles.css'), [['url(/fonts/', 'url(fonts/'], ['url(/img/', 'url(img/']], 'styles.css') + read('demo/bar.css'));
write('shell.css', read('web/shell.css'));
write('bar.js', read('demo/bar.js'));
write('theme.js', sub(read('web/theme.js'), [["matchMedia('(prefers-color-scheme: dark)').matches", "(document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : '')) === 'dark'"]], 'theme.js'));
write('common.js', sub(read('web/common.js'), [["fetch('/api' + url", 'demoFetch(url']], 'common.js'));
write('shell.js', sub(read('web/shell.js'), [['href="/"', 'href="index.html"']], 'shell.js'));
write('app.js', sub(read('web/app.js'), [
  ['!confirm(', '!await demoConfirm('], ['= prompt(', '= await demoPrompt('],
  ['src="/img/', 'src="img/'],
  ['${location.origin}/t/${o.code}', link],
  ['href="/t/${esc(o.code)}"', 'href="track.html#${esc(o.code)}"'],
  ["history.replaceState(null, '', '/app'); ", ''],
  ['<button class="btn ghost" data-act="copy"', '<a class="btn ghost" href="track.html#${esc(o.code)}">Бетін ашу</a>\n      <button class="btn ghost" data-act="copy"'],
], 'app.js'));
write('crm.js', sub(read('web/crm.js'), [
  ['!confirm(', '!await demoConfirm('], ['= prompt(', '= await demoPrompt('],
  ["  const url = URL.createObjectURL(new Blob(['\\ufeff' + [", "  const text = ["],
  [".join('\\r\\n')], { type: 'text/csv;charset=utf-8' }));", ".join('\\r\\n');"],
  ["  const a = Object.assign(document.createElement('a'), { href: url, download: `clients-${new Date().toISOString().slice(0, 10)}.csv` });\n  a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);", "  navigator.clipboard.writeText(text).then(() => toast('Демо: кесте файлға емес, буферге көшірілді'), () => toast('Демода файл жүктелмейді'));"],
], 'crm.js'));

const page = (name, pairs, file = name) => write(file, sub(read('web', name), [
  [/ *<link rel="manifest".*\n/g, ''],
  [/(src|href)="\/(theme|common|app|shell|crm|styles|icon)(\.\w+)"/g, '$1="$2$3"'],
  ['href="/"', 'href="index.html"'],
  ['<script src="common.js"></script>', '<script src="sql-asm.js"></script>\n<script src="backend.js"></script>\n<script src="common.js"></script>\n<script src="bar.js"></script>'],
  ...pairs,
], name));
const SW = [/<script>if \('serviceWorker'.*<\/script>\n/g, ''];
const HOT = fs.readFileSync(path.join(__dirname, 'hot.html'), 'utf8');
page('index.html', [
  SW,
  [/<title>.*<\/title>/g, '<title>TASY демо</title>\n  <meta name="claude:search" content="TASY қала ішінде жеткізу қызметінің жұмыс істейтін демосы, қазақша. Басты бет, сатушы, курьер, сатып алушы, әкімші және қолдау кабинеттері, CRM. Астындағы қара жолақтан рөл таңдап, тапсырыс беріп, оны жеткізіп көруге болады. Сарғыш түсті жеткізу сайты, delivery service app demo. Деректер ойдан алынған.">'],
  ['href="/app#register-seller"', 'href="app.html#register-seller"'], ['href="/app"', 'href="app.html"'],
  ["location.href='/t/'+", "location.href='track.html#'+"],
  ['"/img/', '"img/'],
  ['</body>', HOT + '</body>'],
]);
page('app.html', [
  SW,
  [/ *<link rel="apple-touch-icon".*\n/g, ''],
  ['<script>start();</script>', "<script>\n  window.demoStart = async () => { S.user = null; await start(); scrollTo(0, 0); demoMark(S.user?.phone); };\n  demoStart();\n</script>"],
]);
page('track.html', [["location.pathname.split('/').pop() || ''", 'location.hash.slice(1)']]);
console.log('demo/dist:', fs.readdirSync(out).join(', '));
