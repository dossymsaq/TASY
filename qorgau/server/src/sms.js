// SMS жіберу: растау кодтары және мерзім туралы еске салу.
// SMS_MODE=mock — SMS жіберілмейді, тек журналға жазылады (әзірлеу/тест).
// SMS_MODE=mobizon — Mobizon.kz (MOBIZON_API_KEY, қажет болса MOBIZON_SENDER).
// Басқа провайдер (SMSC.kz, Kcell т.б.) қосу үшін send() ішіне жаңа тармақ жазыңыз.
const config = require('./config');

const sent = []; // mock режимінде соңғы хабарламалар (тесттер үшін)

async function send(phone, text) {
  if (config.smsMode === 'mock') {
    sent.push({ phone, text, at: new Date() });
    if (sent.length > 100) sent.shift();
    if (!config.isProd) console.log(`[sms:mock] +${phone}: ${text}`);
    return { ok: true, mock: true };
  }
  if (config.smsMode === 'mobizon') {
    const url = new URL('https://api.mobizon.kz/service/message/sendsmsmessage');
    url.searchParams.set('recipient', phone);
    url.searchParams.set('text', text);
    url.searchParams.set('apiKey', config.mobizonApiKey);
    if (config.mobizonSender) url.searchParams.set('from', config.mobizonSender);
    url.searchParams.set('output', 'json');
    const res = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(15e3) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.code !== 0) {
      console.error('[sms] mobizon error', res.status, data.message || '');
      throw Object.assign(new Error('sms_failed'), { status: 502 });
    }
    return { ok: true, id: data.data?.messageId };
  }
  throw Object.assign(new Error('sms_not_configured'), { status: 503 });
}

module.exports = { send, sent };
