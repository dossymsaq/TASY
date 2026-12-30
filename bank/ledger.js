// Ядро банка: двойная запись. Каждая операция — набор проводок,
// сумма которых в каждой валюте равна нулю. Деньги не появляются и не исчезают.
const { db, tx } = require('./db');
const { RATES, DAILY_LIMIT } = require('./config');

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };

function parseAmount(v) {
  const s = String(v ?? '').replace(/\s/g, '').replace(',', '.');
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(s)) fail(400, 'Введите сумму числом, например 1500 или 1500,50');
  const [whole, frac = ''] = s.split('.');
  const minor = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  if (minor <= 0) fail(400, 'Сумма должна быть больше нуля');
  return minor;
}

// Округляем вниз: клиент никогда не получает больше, чем причитается по курсу
function convert(amount, from, to) {
  if (from === to) return amount;
  return Number(BigInt(amount) * BigInt(RATES[from].buy) / BigInt(RATES[to].sell));
}

function systemAccount(code, currency) {
  const find = db.prepare("SELECT * FROM accounts WHERE kind = 'system' AND code = ? AND currency = ?");
  const row = find.get(code, currency);
  if (row) return row;
  db.prepare("INSERT INTO accounts (kind, code, name, currency) VALUES ('system', ?, ?, ?)").run(code, code, currency);
  return find.get(code, currency);
}

// Вызывать только внутри tx()
function post(op, lines) {
  const sums = {};
  for (const { account, amount } of lines) sums[account.currency] = (sums[account.currency] || 0) + amount;
  if (Object.values(sums).some((s) => s !== 0)) throw new Error('Проводка не сбалансирована');

  if (op.limitKzt) {
    const since = new Date(Date.now() - 24 * 3600e3).toISOString();
    const { used } = db.prepare('SELECT COALESCE(SUM(limit_kzt),0) AS used FROM operations WHERE user_id = ? AND created_at > ?').get(op.userId, since);
    if (used + op.limitKzt > DAILY_LIMIT) {
      const left = Math.floor((DAILY_LIMIT - used) / 100).toLocaleString('ru-RU');
      fail(400, `Превышен лимит на 24 часа. Сейчас можно отправить ещё ${left} ₸`);
    }
  }

  const id = Number(db.prepare(`INSERT INTO operations (user_id, idem_key, idem_hash, type, title, counter_title, note, limit_kzt)
    VALUES (?,?,?,?,?,?,?,?)`).run(op.userId, op.idemKey ?? null, op.idemHash ?? null, op.type, op.title,
    op.counterTitle ?? null, op.note ?? null, op.limitKzt ?? 0).lastInsertRowid);

  for (const { account, amount } of lines) {
    const { balance, kind } = db.prepare('SELECT balance, kind FROM accounts WHERE id = ?').get(account.id);
    const after = balance + amount;
    if (kind !== 'system' && after < 0) fail(400, 'На счёте недостаточно денег');
    db.prepare('UPDATE accounts SET balance = ? WHERE id = ?').run(after, account.id);
    db.prepare('INSERT INTO entries (operation_id, account_id, amount, balance_after) VALUES (?,?,?,?)').run(id, account.id, amount, after);
  }
  return id;
}

// Проводки перевода между счетами; при разных валютах — через обменный счёт банка
function transferLines(from, to, amount) {
  if (from.currency === to.currency) return [{ account: from, amount: -amount }, { account: to, amount }];
  const got = convert(amount, from.currency, to.currency);
  if (got <= 0) fail(400, 'Сумма слишком мала для обмена');
  return [
    { account: from, amount: -amount }, { account: systemAccount('fx', from.currency), amount },
    { account: systemAccount('fx', to.currency), amount: -got }, { account: to, amount: got },
  ];
}

// Сверка: проводки в сумме дают ноль, а остатки совпадают с историей
function reconcile() {
  const totals = db.prepare('SELECT a.currency, SUM(e.amount) AS total FROM entries e JOIN accounts a ON a.id = e.account_id GROUP BY a.currency').all();
  const drift = db.prepare(`SELECT a.id FROM accounts a LEFT JOIN entries e ON e.account_id = a.id
    GROUP BY a.id HAVING a.balance <> COALESCE(SUM(e.amount), 0)`).all();
  return { ok: totals.every((t) => t.total === 0) && drift.length === 0, drift: drift.map((d) => d.id) };
}

module.exports = { HttpError, fail, parseAmount, convert, systemAccount, post, transferLines, reconcile, tx };
