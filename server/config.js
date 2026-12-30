// Бизнес-правила сервиса TASY
// Демо-режим (npm run demo): готовые аккаунты с открытыми паролями и отдельная база
const DEMO = process.env.DEMO === '1' || process.argv.includes('--demo');
module.exports = {
  DEMO,
  PORT: Number(process.env.PORT || 3000),
  DB_FILE: process.env.DB_FILE || __dirname + (DEMO ? '/demo.sqlite' : '/data.sqlite'),
  BACKUP_KEEP: 14, // сколько ежедневных копий базы хранить
  CITY: 'Алматы',
  CUTOFF_HOUR: 15,        // заказ до этого часа доставляем в тот же день, позже — на следующий
  DELIVER_UNTIL_HOUR: 22, // доставляем до этого часа
  PRICE_SELLER: 750, // платит продавец (наш клиент)
  PRICE_BUYER: 750,  // платит покупатель продавца
  MAX_WEIGHT_KG: 2,
  DISTRICTS: ['Алатау', 'Алмалы', 'Әуезов', 'Бостандық', 'Жетісу', 'Медеу', 'Наурызбай', 'Түрксіб'],
  STATUSES: {
    new: 'Сатушының төлемін күтуде',
    ready: 'Курьер ізделуде',
    assigned: 'Курьер тағайындалды',
    picked_up: 'Жолда',
    delivered: 'Жеткізілді',
    cancelled: 'Бас тартылды',
  },
  // CRM
  UTC_OFFSET_HOURS: 5, // Алматы
  CRM_SLEEP_DAYS: 14,  // активный клиент без заказов столько дней считается «спящим»
  CRM_STAGES: { new: 'Жаңа', talks: 'Келіссөз', connected: 'Қосылды', active: 'Белсенді', lost: 'Бас тартты' },
  CRM_SOURCES: { whatsapp: 'WhatsApp', instagram: 'Instagram', tiktok: 'TikTok', site: 'Сайттан өтінім', call: 'Қоңырау', signup: 'Өзі тіркелген', other: 'Басқа' },
};
