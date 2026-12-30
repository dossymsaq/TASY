// Резервная копия базы на ходу, без остановки банка: node backup.js [--daily]
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { DB_FILE } = require('./config');

const DIR = process.env.BANK_BACKUP_DIR || path.join(__dirname, 'backups');
const KEEP = 14;

function backup() {
  if (!fs.existsSync(DB_FILE)) throw new Error(`Нет базы ${DB_FILE}`);
  fs.mkdirSync(DIR, { recursive: true });
  const name = `bank-${new Date().toISOString().replace(/[:.]/g, '-')}.sqlite`;
  const file = path.join(DIR, name); const part = `${file}.part`;
  try {
    const src = new DatabaseSync(DB_FILE);
    try { src.exec('PRAGMA busy_timeout = 5000'); src.prepare('VACUUM INTO ?').run(part); } finally { src.close(); }
    // Копия, которую нельзя открыть, хуже её отсутствия: проверяем сразу
    const copy = new DatabaseSync(part, { readOnly: true });
    try { if (copy.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw new Error('Копия повреждена'); } finally { copy.close(); }
    fs.renameSync(part, file);
  } catch (e) { fs.rmSync(part, { force: true }); throw e; }
  const old = fs.readdirSync(DIR).filter((f) => /^bank-[\dTZ-]+\.sqlite$/.test(f)).sort().slice(0, -KEEP);
  for (const f of old) fs.unlinkSync(path.join(DIR, f));
  console.log(`Копия готова: ${file}`);
  return file;
}

module.exports = { backup };
if (require.main === module) {
  if (process.argv.includes('--daily')) {
    const run = () => { try { backup(); } catch (e) { console.error('Копия не создана:', e.message); } };
    run(); setInterval(run, 24 * 3600e3);
    process.on('SIGTERM', () => process.exit(0));
  } else backup();
}
