const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { KK, translate, accountName, operationTitle } = require('../public/i18n.mjs');
const cfg = require('../config');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const code = (f) => read(f).replace(/(^|\s)\/\/ .*$/gm, '');
const RU = /[А-Яа-яЁё]/;
const known = (s) => Object.hasOwn(KK, s) || translate('kk', s) !== s;

test('каждая строка интерфейса переведена', () => {
  const src = code('public/app.js');
  const keys = [...src.matchAll(/'([^'\n]*)'/g)].map((m) => m[1]).filter((s) => RU.test(s) && !['Рус', 'Қаз', 'Русский', 'Қазақша'].includes(s));
  assert.ok(keys.length > 100);
  assert.deepEqual(keys.filter((k) => !Object.hasOwn(KK, k)), []);
  const bare = src.replace(/'[^'\n]*'/g, '').split('\n').filter((l) => RU.test(l));
  assert.deepEqual(bare, [], 'русский текст мимо t()');
});
test('каждая ошибка сервера и услуга переведены', () => {
  const errors = ['index.js', 'ledger.js', 'auth.js'].flatMap((f) => [...code(f).matchAll(/(?:fail\(\d+, |error: )(['`])(.*?)\1/g)].map((m) => m[2].replace(/\$\{[^}]*\}/g, '7')));
  assert.ok(errors.length > 30);
  const fields = [...code('index.js').matchAll(/(?:text|optional)\([\w.]+, '([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual([...errors, ...fields, ...cfg.SERVICES.flatMap((s) => [s.name, s.field, s.hint].filter((x) => RU.test(x)))].filter((s) => !known(s)), []);
});
test('параметры в переводах совпадают, имена клиентов не переводятся', () => {
  const params = (s) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
  for (const [ru, kk] of Object.entries(KK)) assert.deepEqual(params(kk), params(ru), ru);
  assert.equal(translate('kk', 'Заполните поле «Имя»'), '«Аты» өрісін толтырыңыз');
  assert.equal(operationTitle('kk', 'own', 'В копилку «Карта $& Имя»'), '«Карта $& Имя» жинағына');
  assert.equal(operationTitle('kk', 'transfer', 'Пополнение'), 'Пополнение');
  assert.equal(accountName('kk', 'goal', 'Счёт в тенге'), 'Счёт в тенге');
  assert.equal(translate('ru', 'Имя'), 'Имя');
});
