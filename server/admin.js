// Создаёт администратора или выдаёт ему новый пароль: node admin.js +77011234567 "Аты"
const crypto = require('node:crypto');
const { db, hashPassword } = require('./db');

let phone = String(process.argv[2] || '').replace(/\D/g, '');
if (phone.length === 11 && phone[0] === '8') phone = '7' + phone.slice(1);
if (phone.length === 10) phone = '7' + phone;
const name = String(process.argv[3] || '').trim();
const stop = (msg) => { console.error(msg); process.exit(1); };
if (!/^7\d{10}$/.test(phone)) stop('Телефонды жазыңыз: npm run admin -- +77011234567 "Атыңыз"');

const user = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone);
if (user && user.role !== 'admin') stop('Бұл телефон басқа рөлмен тіркелген. Басқа нөмір жазыңыз.');
if (!user && !name) stop('Атыңызды да жазыңыз: npm run admin -- +77011234567 "Атыңыз"');

const password = crypto.randomBytes(9).toString('base64url');
if (user) {
  db.prepare('UPDATE users SET password_hash = ?, active = 1 WHERE id = ?').run(hashPassword(password), user.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
} else {
  db.prepare("INSERT INTO users (role,name,phone,password_hash) VALUES ('admin',?,?,?)").run(name, phone, hashPassword(password));
}
console.log(`${user ? 'Жаңа құпиясөз берілді' : 'Әкімші қосылды'}.\n  Телефон:   +${phone}\n  Құпиясөз:  ${password}\nСақтап алыңыз, ол қайта көрсетілмейді.`);
