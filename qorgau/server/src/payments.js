// Төлем жүйесімен интеграция.
// mock — тест режимі: төлем бірден сәтті өтеді (әзірлеу және демонстрация үшін).
// Нақты провайдерді (Kaspi Pay, Freedom Pay, Halyk ePay, CloudPayments т.б.) қосу үшін:
//   1) createPayment() ішінде провайдерде шот жасап, төлем бетінің сілтемесін (redirect_url) қайтарыңыз;
//   2) провайдер webhook жібергенде /api/payments/webhook маршрутында қолтаңбасын тексеріп, markPaid() шақырыңыз.
const crypto = require('node:crypto');
const db = require('./db');
const config = require('./config');

async function markPaid(paymentId, providerRef) {
  const p = await db.one(
    `UPDATE payments SET status='paid', paid_at=now(), provider_ref=COALESCE($2,provider_ref) WHERE id=$1 AND status='pending' RETURNING *`,
    [paymentId, providerRef || null],
  );
  if (p) await db.q('UPDATE cases SET paid=TRUE, updated_at=now() WHERE id=$1', [p.case_id]);
  return p;
}

async function createPayment({ caseId, userId, tariff }) {
  const p = await db.one(
    `INSERT INTO payments (case_id,user_id,tariff_code,amount,provider) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [caseId, userId, tariff.code, tariff.price, config.paymentMode],
  );
  if (tariff.price === 0 || config.paymentMode === 'mock') {
    await markPaid(p.id, `MOCK-${crypto.randomBytes(4).toString('hex')}`);
    return { status: 'paid', payment_id: p.id };
  }
  // Нақты провайдер осы жерде қосылады
  await db.q(`UPDATE payments SET status='failed' WHERE id=$1`, [p.id]);
  const err = new Error('payment_provider_not_configured');
  err.status = 503;
  throw err;
}

module.exports = { createPayment, markPaid };
