const path = require('node:path');
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
module.exports = {
  PORT: Number(process.env.PORT || 3000),
  DATA_DIR,
  SCHOOL_NAME: process.env.SCHOOL_NAME || 'ILIM ACADEMY',
  CONTACT_PHONE: process.env.CONTACT_PHONE || '77014708910', // WhatsApp нөмірі, мысалы 77011234567
  // HTTPS прокси (nginx, Caddy) артында тұрса, TRUST_PROXY=1 қойыңыз
  TRUST_PROXY: process.env.TRUST_PROXY === '1',
  SESSION_DAYS: 30,
  MAX_UPLOAD_MB: 10,
  SUBMIT_GRACE_MS: 10_000, // баяу интернетке арналған қосымша уақыт
};
