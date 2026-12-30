// Платёжный модуль. Режим задаёт PAYMENT_MODE:
//  cash — онлайн-оплаты нет: курьер берёт наличные у продавца при заборе и у покупателя при вручении;
//  mock — тест: любой онлайн-платёж «проходит» без денег, только для проверки.
// Чтобы принимать деньги онлайн, замените charge()/refund() на вызовы Kaspi Pay / Freedom Pay / Halyk ePay:
//  1) charge() создаёт счёт у провайдера и возвращает ссылку на оплату;
//  2) провайдер присылает webhook → вызвать markPaid() в routes.
const crypto = require('node:crypto');

const MODE = process.env.PAYMENT_MODE || 'cash';
const ONLINE = MODE !== 'cash';

async function charge({ orderCode, payer, amount }) {
  if (MODE !== 'mock') throw new Error('Төлем жүйесі бапталмаған');
  return { ok: true, provider_ref: `MOCK-${orderCode}-${payer}-${crypto.randomBytes(3).toString('hex')}`, amount };
}

async function refund({ provider_ref }) {
  if (MODE !== 'mock') throw new Error('Төлем жүйесі бапталмаған');
  return { ok: true, provider_ref };
}

module.exports = { charge, refund, MODE, ONLINE };
