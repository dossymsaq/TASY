// Бизнес-правила сервиса TASY
module.exports = {
  PORT: Number(process.env.PORT || 3000),
  DB_FILE: process.env.DB_FILE || __dirname + '/data.sqlite',
  CITY: 'Астана',
  PRICE_SELLER: 750, // платит продавец (наш клиент)
  PRICE_BUYER: 750,  // платит покупатель продавца
  MAX_WEIGHT_KG: 2,
  DISTRICTS: ['Алматы', 'Байқоңыр', 'Есіл', 'Сарыарқа', 'Нұра'],
  STATUSES: {
    new: 'Сатушының төлемін күтуде',
    ready: 'Курьер ізделуде',
    assigned: 'Курьер тағайындалды',
    picked_up: 'Жолда',
    delivered: 'Жеткізілді',
    cancelled: 'Бас тартылды',
  },
  // CRM
  UTC_OFFSET_HOURS: 5, // Астана
  CRM_SLEEP_DAYS: 14,  // активный клиент без заказов столько дней считается «спящим»
  CRM_STAGES: { new: 'Жаңа', talks: 'Келіссөз', connected: 'Қосылды', active: 'Белсенді', lost: 'Бас тартты' },
  CRM_SOURCES: { whatsapp: 'WhatsApp', instagram: 'Instagram', tiktok: 'TikTok', site: 'Сайттан өтінім', call: 'Қоңырау', signup: 'Өзі тіркелген', other: 'Басқа' },
};
