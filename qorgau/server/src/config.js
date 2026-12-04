// QORGAU AI — баптаулар. Барлығы орта айнымалылары (env) арқылы өзгертіледі.
const path = require('node:path');

const env = process.env;

module.exports = {
  port: Number(env.PORT || 3000),
  isProd: env.NODE_ENV === 'production',
  databaseUrl: env.DATABASE_URL || 'postgres://qorgau:qorgau@localhost:5432/qorgau',

  // Құжаттар сақталатын қорғалған қойма (AES-256-GCM шифрлауымен)
  storageDir: env.STORAGE_DIR || path.join(__dirname, '..', 'storage'),
  fileKeyHex: env.FILE_ENCRYPTION_KEY || '', // 64 hex таңба; бос болса, storage/.key файлы жасалады (тек әзірлеуге)
  maxUploadMb: Number(env.MAX_UPLOAD_MB || 15),

  // Жасанды интеллект (OpenAI API). Кілт болмаса — ережелерге негізделген демо-режим.
  openaiKey: env.OPENAI_API_KEY || '',
  openaiModel: env.OPENAI_MODEL || 'gpt-4.1-mini',
  openaiBaseUrl: env.OPENAI_BASE_URL || 'https://api.openai.com/v1',

  // Шағым беру мерзімі (КоАП РК 43-1-тарауы бойынша — қаулы көшірмесін алған күннен бастап 10 тәулік).
  // Мерзімді әр редакцияда заңгер тексеруі керек.
  appealDays: Number(env.APPEAL_DAYS || 10),

  // Төлем: mock (тест режимі) немесе нақты провайдер (payments.js қараңыз)
  paymentMode: env.PAYMENT_MODE || 'mock',

  // Әкімші аккаунты (бірінші іске қосуда жасалады)
  adminPhone: env.ADMIN_PHONE || '',
  adminPassword: env.ADMIN_PASSWORD || '',

  sessionDays: 30,
};
