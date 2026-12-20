// Басшы кабинетінің демо нұсқасын жинайды: node demo/build-admin-demo.js > шығатын.html
const fs = require('fs'), path = require('path');
let html = fs.readFileSync(path.join(__dirname, '../public/admin.html'), 'utf8');
const mock = fs.readFileSync(path.join(__dirname, 'admin-mock.js'), 'utf8');
const banner = `<div style="background:#f2b632;color:#3a2a00;padding:10px 20px;font-size:14px;font-weight:600;text-align:center">
ДЕМО: бұл кабинеттің көрсетілімі, деректер ойдан жасалған. Кіру: логин <code>demo</code>, құпиясөз <code>demo12345</code></div>`;
const once = (s, a, b) => { if (s.split(a).length !== 2) throw new Error('not found: ' + a); return s.replace(a, b); };
html = once(html, '<title>НЕМЕУРІН — басшы беті</title>', '<title>НЕМЕУРІН — басшы кабинеті (демо)</title>');
html = once(html, '<body>\n', '<body>\n' + banner + '\n');
html = once(html, '<script>\n{', '<script>\n' + mock + '\n</script>\n<script>\n{');
process.stdout.write(html);
