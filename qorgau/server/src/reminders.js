// Шағым беру мерзімі таяғанда SMS арқылы еске салу.
// Сервер ішінде сағат сайын іске қосылады; хабарлама тек Алматы уақытымен 09:00–21:00 аралығында жіберіледі.
const db = require('./db');
const config = require('./config');
const sms = require('./sms');

const fmt = (iso) => String(iso).split('-').reverse().join('.');

function almatyHour(now = new Date()) {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Almaty', hour: '2-digit', hour12: false }).format(now)) % 24;
}

async function runReminders({ now = new Date(), force = false } = {}) {
  if (!force) {
    const h = almatyHour(now);
    if (h < 9 || h >= 21) return 0;
  }
  // Іс талданған, негізі бар, мерзім өтпеген және N күннен аз қалған, әлі еске салынбаған
  const due = await db.all(
    `SELECT c.id, c.deadline, c.facts->>'decree_number' AS decree_number, u.phone, u.lang
     FROM cases c JOIN users u ON u.id=c.user_id
     WHERE c.deadline IS NOT NULL AND c.reminded_at IS NULL AND c.status IN ('analyzed','complaint_ready')
       AND c.verdict IN ('grounds','weak') AND u.notify AND NOT u.blocked
       AND c.deadline >= ($1::timestamptz AT TIME ZONE 'Asia/Almaty')::date
       AND c.deadline <= ($1::timestamptz AT TIME ZONE 'Asia/Almaty')::date + $2::int`,
    [now, config.reminderDaysBefore],
  );
  let sent = 0;
  for (const c of due) {
    const num = c.decree_number ? ` №${c.decree_number}` : '';
    const link = `${config.publicUrl}/app#/case/${c.id}/3`;
    const text = c.lang === 'ru'
      ? `QORGAU AI: срок обжалования постановления${num} истекает ${fmt(c.deadline)}. Подайте жалобу вовремя: ${link}`
      : `QORGAU AI:${num} қаулы бойынша шағым беру мерзімі ${fmt(c.deadline)} аяқталады. Шағымды уақытында беріңіз: ${link}`;
    try {
      await sms.send(c.phone, text);
      await db.q('UPDATE cases SET reminded_at=now() WHERE id=$1', [c.id]);
      sent += 1;
    } catch (e) {
      console.error('[reminders] case', c.id, e.message);
    }
  }
  return sent;
}

function startReminders() {
  const tick = () => runReminders().catch((e) => console.error('[reminders]', e.message));
  setTimeout(tick, 30e3);
  return setInterval(tick, 60 * 60e3);
}

module.exports = { runReminders, startReminders, almatyHour };
