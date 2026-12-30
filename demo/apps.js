// Ортақ базасы бар демо: бір бет, төрт қосымша (#seller, #client, #courier, #admin) → demo/dist-shared
// Алдымен: mobile ішінде npm run build:web, осында npm run build
const fs = require('node:fs');
const path = require('node:path');
const web = path.join(__dirname, '../web/apps'), out = path.join(__dirname, 'dist-shared');
const apps = require('../mobile/apps.json');
fs.mkdirSync(path.join(out, 'media'), { recursive: true });
fs.copyFileSync(path.join(web, 'app.js'), path.join(out, 'app.js'));
for (const f of fs.readdirSync(path.join(web, 'media'))) fs.copyFileSync(path.join(web, 'media', f), path.join(out, 'media', f));
for (const f of ['sql-asm.js', 'backend.js', 'sql-js-license.txt']) fs.copyFileSync(path.join(__dirname, 'dist', f), path.join(out, f));
fs.writeFileSync(path.join(out, 'index.html'), fs.readFileSync(path.join(__dirname, 'apps.html'), 'utf8')
  .replace('<!--APPS-->', Object.entries(apps).map(([k, a]) => `<a href="#${k}"><img src="media/${k}.png" alt=""><span><b>${a.name}</b>${a.about}</span></a>`).join('\n')));
console.log('demo/dist-shared:', fs.readdirSync(out).join(', '));
