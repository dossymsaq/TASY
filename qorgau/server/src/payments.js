// Төлем жүйесімен интеграция.
//   PAYMENT_MODE=mock       — тест режимі: төлем бірден сәтті өтеді.
//   PAYMENT_MODE=freedompay — Freedom Pay (бұрынғы PayBox): клиент төлем бетіне жіберіледі,
//                             нәтиже /api/payments/freedompay/result мекенжайына қолтаңбамен келеді.
// Іске қоспас бұрын параметрлер мен қолтаңба алгоритмін Freedom Pay-дің ағымдағы құжаттамасымен
// салыстырып, тест режимінде (FREEDOM_TEST_MODE=1) тексеріңіз.
// Kaspi Pay қосу үшін: Kaspi-мен шарт жасасып, берілген API бойынша createPayment()-ке жаңа тармақ қосыңыз.
const crypto = require('node:crypto');
const db = require('./db');
const config = require('./config');

const FP_RESULT_PATH = '/api/payments/freedompay/result';

async function markPaid(paymentId, providerRef) {
  const p = await db.one(
    `UPDATE payments SET status='paid', paid_at=now(), provider_ref=COALESCE($2,provider_ref) WHERE id=$1 AND status='pending' RETURNING *`,
    [paymentId, providerRef || null],
  );
  if (p) await db.q('UPDATE cases SET paid=TRUE, updated_at=now() WHERE id=$1', [p.case_id]);
  return p;
}

// ---------- Freedom Pay қолтаңбасы ----------
// pg_sig = md5( скрипт_аты ; параметр мәндері кілт бойынша сұрыпталып ; құпия кілт )
function fpSign(scriptName, params, secret) {
  const values = Object.keys(params).filter((k) => k !== 'pg_sig').sort().map((k) => String(params[k] ?? ''));
  return crypto.createHash('md5').update([scriptName, ...values, secret].join(';')).digest('hex');
}

function fpVerify(scriptName, params, secret) {
  if (!params.pg_sig) return false;
  const expected = fpSign(scriptName, params, secret);
  return expected.length === String(params.pg_sig).length
    && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(params.pg_sig)));
}

const xmlTag = (xml, tag) => (new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(xml) || [])[1];

function fpXmlResponse(scriptName, status, description) {
  const params = { pg_status: status, pg_description: description, pg_salt: crypto.randomBytes(8).toString('hex') };
  params.pg_sig = fpSign(scriptName, params, config.freedomSecret);
  return `<?xml version="1.0" encoding="utf-8"?><response>${Object.entries(params).map(([k, v]) => `<${k}>${v}</${k}>`).join('')}</response>`;
}

async function freedomInit(payment, { caseId, phone, lang }) {
  if (!config.freedomMerchantId || !config.freedomSecret) {
    throw Object.assign(new Error('payment_provider_not_configured'), { status: 503 });
  }
  const back = `${config.publicUrl}/app#/case/${caseId}/3`;
  const params = {
    pg_merchant_id: config.freedomMerchantId,
    pg_order_id: String(payment.id),
    pg_amount: String(payment.amount),
    pg_currency: 'KZT',
    pg_description: lang === 'ru' ? `QORGAU AI: жалоба по делу №${caseId}` : `QORGAU AI: №${caseId} іс бойынша шағым`,
    pg_salt: crypto.randomBytes(8).toString('hex'),
    pg_result_url: config.publicUrl + FP_RESULT_PATH,
    pg_success_url: back,
    pg_failure_url: back,
    pg_language: lang === 'ru' ? 'ru' : 'kz',
    pg_user_phone: phone,
    pg_lifetime: '3600',
  };
  if (config.freedomTestMode) params.pg_testing_mode = '1';
  params.pg_sig = fpSign('init_payment.php', params, config.freedomSecret);
  const res = await fetch(`${config.freedomApiUrl}/init_payment.php`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(20e3),
  });
  const xml = await res.text();
  const redirect = xmlTag(xml, 'pg_redirect_url');
  if (xmlTag(xml, 'pg_status') !== 'ok' || !redirect) {
    console.error('[payments] freedompay init error:', xmlTag(xml, 'pg_error_description') || xml.slice(0, 200));
    throw Object.assign(new Error('payment_failed'), { status: 502 });
  }
  return { redirect, ref: xmlTag(xml, 'pg_payment_id') };
}

async function createPayment({ caseId, userId, tariff, phone, lang }) {
  if (tariff.price === 0 || config.paymentMode === 'mock') {
    const p = await db.one(
      `INSERT INTO payments (case_id,user_id,tariff_code,amount,provider) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [caseId, userId, tariff.code, tariff.price, tariff.price === 0 ? 'free' : 'mock'],
    );
    await markPaid(p.id, `MOCK-${crypto.randomBytes(4).toString('hex')}`);
    return { status: 'paid', payment_id: p.id };
  }
  if (config.paymentMode === 'freedompay') {
    // Жуырда жасалған аяқталмаған төлем болса — сол сілтемені қайта береміз
    const open = await db.one(
      `SELECT * FROM payments WHERE case_id=$1 AND status='pending' AND provider='freedompay' AND amount=$2
         AND redirect_url IS NOT NULL AND created_at > now()-interval '50 minutes' ORDER BY id DESC LIMIT 1`,
      [caseId, tariff.price],
    );
    if (open) return { status: 'pending', payment_id: open.id, redirect_url: open.redirect_url };
    const p = await db.one(
      `INSERT INTO payments (case_id,user_id,tariff_code,amount,provider) VALUES ($1,$2,$3,$4,'freedompay') RETURNING *`,
      [caseId, userId, tariff.code, tariff.price],
    );
    try {
      const { redirect, ref } = await freedomInit(p, { caseId, phone, lang });
      await db.q('UPDATE payments SET redirect_url=$2, provider_ref=$3 WHERE id=$1', [p.id, redirect, ref || null]);
      return { status: 'pending', payment_id: p.id, redirect_url: redirect };
    } catch (e) {
      await db.q(`UPDATE payments SET status='failed' WHERE id=$1`, [p.id]);
      throw e;
    }
  }
  throw Object.assign(new Error('payment_provider_not_configured'), { status: 503 });
}

// Freedom Pay нәтиже хабарламасы (result_url)
async function handleFreedomResult(params) {
  const script = FP_RESULT_PATH.split('/').pop();
  if (!fpVerify(script, params, config.freedomSecret)) return { xml: fpXmlResponse(script, 'error', 'bad signature'), status: 400 };
  const payment = await db.one('SELECT * FROM payments WHERE id=$1', [Number(params.pg_order_id) || 0]);
  if (!payment) return { xml: fpXmlResponse(script, 'error', 'unknown order') };
  if (String(params.pg_result) === '1') {
    if (Number(params.pg_amount) !== payment.amount) return { xml: fpXmlResponse(script, 'error', 'amount mismatch') };
    await markPaid(payment.id, params.pg_payment_id);
  } else if (payment.status === 'pending') {
    await db.q(`UPDATE payments SET status='failed' WHERE id=$1`, [payment.id]);
  }
  return { xml: fpXmlResponse(script, 'ok', 'accepted') };
}

module.exports = { createPayment, markPaid, handleFreedomResult, fpSign, fpVerify, FP_RESULT_PATH };
