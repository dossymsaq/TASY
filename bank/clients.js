const crypto = require('node:crypto');
const { db, tx } = require('./db');
const { WELCOME_BONUS, DEMO } = require('./config');
const { post, systemAccount, transferLines } = require('./ledger');
const { hashPassword } = require('./auth');

function luhnDigit(body) {
  let sum = 0;
  [...body].reverse().forEach((c, i) => { let d = Number(c); if (i % 2 === 0) { d *= 2; if (d > 9) d -= 9; } sum += d; });
  return (10 - (sum % 10)) % 10;
}
// Номера начинаются на 99 — такие не выпускает ни одна платёжная система,
// поэтому карту нельзя спутать с настоящей
function newCardNumber() {
  for (;;) {
    const body = '9900' + Array.from({ length: 11 }, () => crypto.randomInt(10)).join('');
    const number = body + luhnDigit(body);
    if (!db.prepare('SELECT 1 FROM cards WHERE number = ?').get(number)) return number;
  }
}

// Вызывать внутри tx()
function createClient({ firstName, lastName, phone, passwordHash }) {
  const id = Number(db.prepare('INSERT INTO users (first_name, last_name, phone, password_hash) VALUES (?,?,?,?)')
    .run(firstName, lastName, phone, passwordHash).lastInsertRowid);
  db.prepare("INSERT INTO accounts (user_id, kind, name, currency) VALUES (?, 'main', 'Счёт в тенге', 'KZT')").run(id);
  const now = new Date();
  const expires = `${String(now.getMonth() + 1).padStart(2, '0')}/${String((now.getFullYear() + 5) % 100).padStart(2, '0')}`;
  db.prepare('INSERT INTO cards (user_id, number, expires) VALUES (?,?,?)').run(id, newCardNumber(), expires);
  const account = db.prepare("SELECT * FROM accounts WHERE user_id = ? AND kind = 'main'").get(id);
  post({ userId: id, type: 'topup', title: 'Приветственный бонус' },
    [{ account: systemAccount('cash', 'KZT'), amount: -WELCOME_BONUS }, { account, amount: WELCOME_BONUS }]);
  return id;
}

async function seed() {
  const production = process.env.NODE_ENV === 'production';
  if (production && DEMO) throw new Error('Демо-режим на сервере запрещён: его пароли известны всем. Уберите BANK_DEMO');
  if (db.prepare('SELECT 1 FROM users LIMIT 1').get()) return;
  if (production && (process.env.BANK_ADMIN_PASSWORD || '').length < 12) throw new Error('Задайте BANK_ADMIN_PASSWORD: не короче 12 символов');
  const adminPhone = '77000000001';
  const adminPassword = process.env.BANK_ADMIN_PASSWORD || (DEMO ? 'admin-demo' : crypto.randomBytes(9).toString('base64url'));
  const adminHash = await hashPassword(adminPassword);
  const demoHash = DEMO && await hashPassword('demo-pass');
  tx(() => {
    db.prepare("INSERT INTO users (role, first_name, last_name, phone, password_hash) VALUES ('admin','Администратор','Банка',?,?)").run(adminPhone, adminHash);
    if (!DEMO) return;
    const a = createClient({ firstName: 'Асель', lastName: 'Каримова', phone: '77010000001', passwordHash: demoHash });
    const b = createClient({ firstName: 'Ерлан', lastName: 'Садыков', phone: '77010000002', passwordHash: demoHash });
    const main = (u) => db.prepare("SELECT * FROM accounts WHERE user_id = ? AND kind = 'main' AND currency = 'KZT'").get(u);
    const add = (kind, name, currency, target) => db.prepare('SELECT * FROM accounts WHERE id = ?').get(
      db.prepare('INSERT INTO accounts (user_id, kind, name, currency, target) VALUES (?,?,?,?,?)').run(a, kind, name, currency, target).lastInsertRowid);
    const kzt = main(a); const services = systemAccount('services', 'KZT');
    post({ userId: a, type: 'topup', title: 'Пополнение', note: 'Зарплата' }, [{ account: systemAccount('cash', 'KZT'), amount: -480_000_00 }, { account: kzt, amount: 480_000_00 }]);
    const usd = add('main', 'Счёт в долларах', 'USD', null);
    post({ userId: a, type: 'own', title: 'Обмен KZT на USD' }, transferLines(kzt, usd, 103_000_00));
    const goal = add('goal', 'Поездка на Алаколь', 'KZT', 250_000_00);
    post({ userId: a, type: 'own', title: 'В копилку «Поездка на Алаколь»' }, transferLines(kzt, goal, 95_000_00));
    for (const [title, note, sum] of [['Коммунальные услуги', '40218833', 18_450_00], ['Мобильная связь', '+77010000001', 3_500_00], ['Интернет и ТВ', '7719045', 7_990_00]])
      post({ userId: a, type: 'payment', title, note, limitKzt: sum }, [{ account: kzt, amount: -sum }, { account: services, amount: sum }]);
    post({ userId: a, type: 'transfer', title: 'Ерлан С.', counterTitle: 'Асель К.', note: 'За ужин', limitKzt: 6_200_00 }, transferLines(kzt, main(b), 6_200_00));
    post({ userId: b, type: 'transfer', title: 'Асель К.', counterTitle: 'Ерлан С.', note: 'Билеты в кино', limitKzt: 4_800_00 }, transferLines(main(b), kzt, 4_800_00));
  });
  console.log(`Администратор: ${adminPhone} / ${process.env.BANK_ADMIN_PASSWORD ? '(пароль из BANK_ADMIN_PASSWORD)' : adminPassword}`);
  if (DEMO) console.log('Клиенты: 77010000001 / demo-pass, 77010000002 / demo-pass');
  else if (!process.env.BANK_ADMIN_PASSWORD) console.log('Запишите пароль: больше он не появится.');
}

module.exports = { createClient, seed };
