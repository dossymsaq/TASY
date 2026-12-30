// Новый случайный пароль и выход со всех устройств: node set-password.js 77000000001
const crypto = require('node:crypto');
const { db, tx } = require('./db');
const { hashPassword } = require('./auth');

(async () => {
  const user = db.prepare('SELECT id, first_name, last_name FROM users WHERE phone = ?').get(process.argv[2] || '');
  if (!user) { console.error('Укажите телефон существующего пользователя, например: node set-password.js 77000000001'); process.exit(1); }
  const password = crypto.randomBytes(12).toString('base64url');
  const hash = await hashPassword(password);
  tx(() => {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, user.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
  });
  console.log(`${user.first_name} ${user.last_name}, новый пароль: ${password}`);
})();
