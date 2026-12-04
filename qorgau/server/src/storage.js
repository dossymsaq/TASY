// Қорғалған серверлік қойма: әр файл AES-256-GCM арқылы шифрланып сақталады.
// Файл форматы: [12 байт IV][16 байт auth tag][шифрланған мазмұн]
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const config = require('./config');

let key;

function getKey() {
  if (key) return key;
  fs.mkdirSync(config.storageDir, { recursive: true });
  if (config.fileKeyHex) {
    key = Buffer.from(config.fileKeyHex, 'hex');
  } else {
    if (config.isProd) throw new Error('FILE_ENCRYPTION_KEY орнатылмаған');
    const keyFile = path.join(config.storageDir, '.key');
    if (!fs.existsSync(keyFile)) fs.writeFileSync(keyFile, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
    key = Buffer.from(fs.readFileSync(keyFile, 'utf8').trim(), 'hex');
  }
  if (key.length !== 32) throw new Error('FILE_ENCRYPTION_KEY 64 hex таңбадан тұруы керек');
  return key;
}

function save(buffer) {
  const name = crypto.randomBytes(16).toString('hex') + '.bin';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const enc = Buffer.concat([cipher.update(buffer), cipher.final()]);
  fs.writeFileSync(path.join(config.storageDir, name), Buffer.concat([iv, cipher.getAuthTag(), enc]), { mode: 0o600 });
  return name;
}

function load(name) {
  if (!/^[a-f0-9]{32}\.bin$/.test(name)) throw new Error('bad storage name');
  const data = fs.readFileSync(path.join(config.storageDir, name));
  const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), data.subarray(0, 12));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]);
}

function remove(name) {
  try { fs.unlinkSync(path.join(config.storageDir, name)); } catch { /* жоқ болса — елемейміз */ }
}

module.exports = { save, load, remove };
