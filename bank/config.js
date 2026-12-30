const path = require('node:path');

module.exports = {
  PORT: Number(process.env.PORT) || 3100,
  DB_FILE: process.env.BANK_DB_FILE || path.join(__dirname, 'bank.sqlite'),
  DEMO: process.env.BANK_DEMO === '1',
  SECURE_COOKIE: process.env.NODE_ENV === 'production',
  // Сколько прокси стоит перед приложением (nginx = 1): нужно, чтобы видеть настоящий IP
  TRUST_PROXY: Number(process.env.TRUST_PROXY) || 0,

  // По умолчанию счёт открывают только по приглашению администратора
  OPEN_REGISTRATION: process.env.BANK_OPEN_REGISTRATION === '1',
  INVITE_DAYS: 7,

  SESSION_HOURS: 12,
  WELCOME_BONUS: 100_000_00, // тиын
  DAILY_LIMIT: 1_000_000_00, // тиын, переводы людям и платежи за 24 часа
  MAX_ACCOUNTS: 20,

  // Курс к тенге × 100. buy — банк покупает валюту, sell — продаёт. Значения условные.
  RATES: {
    KZT: { buy: 100, sell: 100 },
    USD: { buy: 505_00, sell: 515_00 },
    EUR: { buy: 590_00, sell: 603_00 },
  },

  SERVICES: [
    { id: 'mobile', name: 'Мобильная связь', field: 'Номер телефона', pattern: '^\\+?[78]\\d{10}$', hint: '+77011234567' },
    { id: 'utilities', name: 'Коммунальные услуги', field: 'Лицевой счёт', pattern: '^\\d{6,12}$', hint: '6–12 цифр' },
    { id: 'internet', name: 'Интернет и ТВ', field: 'Номер договора', pattern: '^\\d{6,12}$', hint: '6–12 цифр' },
    { id: 'transport', name: 'Транспортная карта', field: 'Номер карты', pattern: '^\\d{8,19}$', hint: '8–19 цифр' },
    { id: 'education', name: 'Образование', field: 'Номер договора', pattern: '^\\d{4,12}$', hint: '4–12 цифр' },
  ],
};
