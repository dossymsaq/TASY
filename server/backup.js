// Ежедневная копия базы в папку backups рядом с файлом базы
const fs = require('node:fs');
const path = require('node:path');
const cfg = require('./config');

function backup(db, dir = path.join(path.dirname(cfg.DB_FILE), 'backups')) {
  fs.mkdirSync(dir, { recursive: true });
  const day = new Date(Date.now() + cfg.UTC_OFFSET_HOURS * 3600e3).toISOString().slice(0, 10);
  const file = path.join(dir, `tasy-${day}.sqlite`);
  if (!fs.existsSync(file)) {
    const part = file + '.part'; // недописанная копия не должна выглядеть готовой
    fs.rmSync(part, { force: true });
    db.prepare('VACUUM INTO ?').run(part);
    fs.renameSync(part, file);
  }
  const copies = fs.readdirSync(dir).filter((f) => /^tasy-\d{4}-\d\d-\d\d\.sqlite$/.test(f)).sort();
  for (const f of copies.slice(0, -cfg.BACKUP_KEEP)) fs.rmSync(path.join(dir, f));
  return file;
}

function startBackups(db) {
  const run = () => { try { backup(db); } catch (e) { console.error('Дерекқор көшірмесі жасалмады:', e.message); } };
  run();
  setInterval(run, 3600e3).unref();
}
module.exports = { backup, startBackups };
