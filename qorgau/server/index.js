const config = require('./src/config');
const db = require('./src/db');
const auth = require('./src/auth');
const ai = require('./src/ai');
const { createApp } = require('./src/app');
const { startReminders } = require('./src/reminders');

(async () => {
  await db.migrate();
  await auth.ensureAdmin();
  startReminders();
  createApp().listen(config.port, () => {
    console.log(`[qorgau] QORGAU AI: http://localhost:${config.port}`);
    console.log(`[qorgau] ЖИ режимі: ${ai.enabled() ? 'OpenAI (' + config.openaiModel + ')' : 'ережелер (OPENAI_API_KEY орнатылмаған)'}`);
    console.log(`[qorgau] Төлем режимі: ${config.paymentMode}; SMS: ${config.smsMode}`);
  });
})().catch((e) => {
  console.error('[qorgau] іске қосу қатесі:', e);
  process.exit(1);
});
