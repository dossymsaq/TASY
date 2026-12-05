// Толық цикл тесті: тіркелу → құжат жүктеу → тану → талдау → төлем → шағым (DOCX/PDF) → әкімші.
// Іске қосу: DATABASE_URL=postgres://.../qorgau_test npm test
process.env.DATABASE_URL ||= 'postgres://qorgau:qorgau@localhost:5432/qorgau_test';
process.env.STORAGE_DIR ||= require('node:path').join(require('node:os').tmpdir(), 'qorgau-test-storage');
delete process.env.OPENAI_API_KEY;

const test = require('node:test');
const assert = require('node:assert/strict');
const PDFDocument = require('pdfkit');
const path = require('node:path');
const db = require('../src/db');
const auth = require('../src/auth');
const { createApp } = require('../src/app');
const { computeDeadline } = require('../src/rules');
const { sanitizeArticleMentions } = require('../src/analyze');
const { heuristicFacts } = require('../src/extract');
const sms = require('../src/sms');
const config = require('../src/config');
const payments = require('../src/payments');
const { runReminders } = require('../src/reminders');
const { ruleAnalysis } = require('../src/rules');

let server;
let base;

function client() {
  let cookie = '';
  return async (method, url, body, { raw = false, form } = {}) => {
    const headers = { cookie };
    let payload;
    if (form) payload = form;
    else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    const res = await fetch(base + url, { method, headers, body: payload });
    const sc = res.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    if (raw) return { status: res.status, headers: res.headers, buf: Buffer.from(await res.arrayBuffer()) };
    return { status: res.status, body: await res.json() };
  };
}

function makeDecreePdf() {
  return new Promise((resolve) => {
    const doc = new PDFDocument();
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.font(path.join(__dirname, '..', 'fonts', 'DejaVuSans.ttf'));
    doc.text('ПОСТАНОВЛЕНИЕ № 2412345678901 от 20.11.2026');
    doc.text('Статья 592 часть 1 КоАП РК. Штраф 39 320 тенге.');
    doc.text('Транспортное средство 123ABC02. Скорость 82 км/ч при разрешенной 60 км/ч.');
    doc.end();
  });
}

test.before(async () => {
  await db.q('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await db.migrate();
  await auth.ensureAdmin({ log() {} });
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  server.close();
  await db.close();
});

test('шағым мерзімі: алған күннен 10 тәулік, демалыс күні келесі жұмыс күніне ауысады', () => {
  const d = computeDeadline({ received_date: '2026-11-20' }, 10, new Date(2026, 10, 25));
  assert.equal(d.deadline, '2026-11-30'); // 30.11.2026 — дүйсенбі
  assert.equal(d.basis, 'received_date');
  assert.equal(d.days_left, 5);
  const sat = computeDeadline({ decree_date: '2026-11-18' }, 10, new Date(2026, 11, 10)); // 28.11 — сенбі
  assert.equal(sat.deadline, '2026-11-30');
  assert.equal(sat.moved_from_weekend, true);
  assert.equal(sat.expired, true);
});

test('тексерілмеген бап нөмірлері ЖИ мәтінінен алынып тасталады', () => {
  const r = sanitizeArticleMentions('Согласно ст. 592 и статьи 999 КоАП, а также 777-бабына сәйкес', new Set(['592']), 'ru');
  assert.match(r.text, /ст\. 592/);
  assert.doesNotMatch(r.text, /999|777/);
  assert.deepEqual(r.removed.sort(), ['777', '999']);
});

test('қарапайым тану үлгілері', () => {
  const f = heuristicFacts('Постановление № 2412345678901 от 20.11.2026, ст. 592 ч. 1, штраф 39 320 тг, авто 123 ABC 02');
  assert.equal(f.decree_number, '2412345678901');
  assert.equal(f.decree_date, '2026-11-20');
  assert.equal(f.article, '592');
  assert.equal(f.article_part, '1');
  assert.equal(f.fine_amount, '39320');
  assert.equal(f.vehicle_plate, '123ABC02');
});

test('толық цикл', async () => {
  const api = client();
  let r = await api('POST', '/api/auth/register', { phone: '8 701 111 22 33', password: 'short' });
  assert.equal(r.status, 400);
  r = await api('POST', '/api/auth/register', { phone: '8 701 111 22 33', password: 'qwerty123', full_name: 'Асқаров Ерлан', code: '000000' });
  assert.equal(r.status, 400);
  assert.equal(r.body.error, 'bad_code');
  const code = (await api('POST', '/api/auth/send-code', { phone: '87011112233', purpose: 'register' })).body.dev_code;
  assert.match(code, /^\d{6}$/);
  assert.match(sms.sent.at(-1).text, new RegExp(code));
  r = await api('POST', '/api/auth/send-code', { phone: '87011112233', purpose: 'register' });
  assert.equal(r.status, 429); // минутына бір код
  r = await api('POST', '/api/auth/register', { phone: '8 701 111 22 33', password: 'qwerty123', full_name: 'Асқаров Ерлан', code });
  assert.equal(r.status, 201);
  assert.equal(r.body.user.phone, '77011112233');

  r = await api('POST', '/api/cases', { violation_type: 'camera' });
  const id = r.body.id;
  assert.ok(id);

  // Құжатты жүктеу және тану
  const form = new FormData();
  form.append('kind', 'decree');
  form.append('files', new Blob([await makeDecreePdf()], { type: 'application/pdf' }), 'postanovlenie.pdf');
  r = await api('POST', `/api/cases/${id}/files`, undefined, { form });
  assert.equal(r.status, 201);
  assert.equal(r.body[0].has_text, true);

  r = await api('POST', `/api/cases/${id}/recognize`);
  assert.equal(r.body.method, 'heuristic');
  assert.equal(r.body.facts.article, '592');
  assert.equal(r.body.facts.decree_number, '2412345678901');

  // Мән-жайсыз талдау → негіз жоқ, шағым жасалмайды
  r = await api('POST', `/api/cases/${id}/analyze`, { lang: 'kk' });
  assert.equal(r.body.analysis.verdict, 'no_grounds');
  assert.equal(r.body.analysis.engine, 'rules');
  r = await api('GET', `/api/cases/${id}/complaint`);
  assert.equal(r.status, 409);

  // Пайдаланушы мән-жайды растайды, бірақ дәлелдеме жоқ → әлсіз
  r = await api('PATCH', `/api/cases/${id}`, {
    facts: { ...r.body.facts, decree_number: '2412345678901', decree_date: '2026-11-20', received_date: '2026-11-25', article: '592', article_part: '1', vehicle_plate: '123ABC02' },
    circumstances: ['vehicle_sold', 'no_verification', 'loading_boarding'],
  });
  assert.deepEqual(r.body.circumstances, ['vehicle_sold', 'no_verification']); // тұраққа қатысты мән-жай камерада қабылданбайды
  assert.equal(r.body.status, 'draft');
  r = await api('POST', `/api/cases/${id}/analyze`, { lang: 'kk' });
  const a = r.body.analysis;
  assert.equal(a.verdict, 'weak');
  assert.ok(a.missing_evidence.some((e) => e.includes('Сату-сатып алу')));
  assert.ok(a.citations.every((c) => c.verified === false));
  assert.ok(a.citations.some((c) => c.ref === 'koap-camera-owner'));
  assert.equal(a.deadline.basis, 'received_date');

  // Дәлелдеме қосылды → негіз бар
  const ev = new FormData();
  ev.append('kind', 'evidence');
  ev.append('files', new Blob([Buffer.from('fake-jpeg')], { type: 'image/jpeg' }), 'договор.jpg');
  r = await api('POST', `/api/cases/${id}/files`, undefined, { form: ev });
  assert.equal(r.status, 201);
  r = await api('POST', `/api/cases/${id}/analyze`, { lang: 'kk' });
  assert.equal(r.body.analysis.verdict, 'grounds');

  // Файл шифрланып сақталады және қайта ашылады
  const fileId = r.body.files.find((f) => f.kind === 'evidence').id;
  const dl = await api('GET', `/api/cases/${id}/files/${fileId}`, undefined, { raw: true });
  assert.equal(dl.buf.toString(), 'fake-jpeg');

  // Шағым: алдын ала қарау тегін, жүктеу — төлемнен кейін
  r = await api('PATCH', `/api/cases/${id}`, { applicant: { full_name: 'Асқаров Ерлан', iin: '900101300123', address: 'Астана қ.', phone: '+77011112233' }, complaint_lang: 'kk' });
  assert.equal(r.status, 200);
  r = await api('GET', `/api/cases/${id}/complaint`);
  assert.equal(r.status, 200);
  assert.match(r.body.text, /ШАҒЫМ/);
  assert.match(r.body.text, /592-бабының 1-бөлігі/);
  assert.match(r.body.text, /СҰРАЙМЫН/);
  let doc = await api('GET', `/api/cases/${id}/complaint?format=docx`, undefined, { raw: true });
  assert.equal(doc.status, 402);
  r = await api('POST', `/api/cases/${id}/pay`);
  assert.equal(r.body.status, 'paid');
  doc = await api('GET', `/api/cases/${id}/complaint?format=docx`, undefined, { raw: true });
  assert.equal(doc.status, 200);
  assert.equal(doc.buf.subarray(0, 2).toString(), 'PK');
  doc = await api('GET', `/api/cases/${id}/complaint?format=pdf`, undefined, { raw: true });
  assert.equal(doc.buf.subarray(0, 4).toString(), '%PDF');

  // Орыс тіліндегі шағым
  await api('PATCH', `/api/cases/${id}`, { complaint_lang: 'ru' });
  r = await api('GET', `/api/cases/${id}/complaint`);
  assert.match(r.body.text, /ЖАЛОБА/);
  assert.match(r.body.text, /ч\. 1 ст\. 592/);

  // Жеке кабинет тарихы
  r = await api('GET', '/api/cases');
  assert.equal(r.body.length, 1);
  assert.equal(r.body[0].status, 'complaint_ready');

  // Басқа пайдаланушы бұл істі көре алмайды
  const other = client();
  const oc = (await other('POST', '/api/auth/send-code', { phone: '77022223344' })).body.dev_code;
  await other('POST', '/api/auth/register', { phone: '77022223344', password: 'password1', code: oc });
  r = await other('GET', `/api/cases/${id}`);
  assert.equal(r.status, 404);
  r = await other('GET', '/api/admin/stats');
  assert.equal(r.status, 403);
});

test('әкімші панелі', async () => {
  const adm = client();
  let r = await adm('POST', '/api/auth/login', { phone: '77000000000', password: 'admin12345' });
  assert.equal(r.status, 200);
  r = await adm('GET', '/api/admin/stats');
  assert.equal(r.body.revenue.total, 2990);
  assert.ok(r.body.laws.total > 10);

  r = await adm('PATCH', '/api/admin/tariffs/complaint', { price: 3490 });
  assert.equal(r.body.price, 3490);

  r = await adm('POST', '/api/admin/laws', { ref_key: 'bad key', source: 'KoAP', title_kk: 'x', title_ru: 'x' });
  assert.equal(r.status, 400);
  r = await adm('GET', '/api/admin/laws');
  const law = r.body.find((l) => l.ref_key === 'koap-592');
  r = await adm('PUT', `/api/admin/laws/${law.id}`, { ...law, verified: true, edition_date: '2026-01-01' });
  assert.equal(r.body.verified, true);

  r = await adm('POST', '/api/admin/court-cases', { court: 'Сот', case_number: '1', source_url: '' });
  assert.equal(r.status, 400);

  r = await adm('GET', '/api/admin/users?q=7011');
  assert.equal(r.body.length, 1);
  r = await adm('PATCH', `/api/admin/users/${r.body[0].id}`, { blocked: true });
  assert.equal(r.body.blocked, true);
  const blocked = client();
  r = await blocked('POST', '/api/auth/login', { phone: '77011112233', password: 'qwerty123' });
  assert.equal(r.status, 403);
});

test('жылдамдық: өлшеу қателігін тексеру ұсынылады', () => {
  const r = ruleAnalysis({ violationType: 'camera', facts: { measured_speed: '72', allowed_speed: '60' }, circumstances: [], evidenceCount: 0, lang: 'kk', appealDays: 10 });
  assert.ok(r.checks.some((c) => c.key === 'speed_margin' && c.text.includes('12 км/сағ')));
  const none = ruleAnalysis({ violationType: 'camera', facts: { measured_speed: '58', allowed_speed: '60' }, circumstances: [], evidenceCount: 0, lang: 'ru', appealDays: 10 });
  assert.ok(none.checks.some((c) => c.key === 'speed_no_excess'));
});

test('құпиясөзді SMS арқылы қалпына келтіру', async () => {
  const api = client();
  const c = (await api('POST', '/api/auth/send-code', { phone: '77055556677' })).body.dev_code;
  await api('POST', '/api/auth/register', { phone: '77055556677', password: 'oldpass123', code: c });
  const anon = client();
  let r = await anon('POST', '/api/auth/send-code', { phone: '77099999999', purpose: 'reset' });
  assert.equal(r.body.ok, true);
  assert.equal(r.body.dev_code, undefined); // тіркелмеген нөмірге код жіберілмейді
  const rc = (await anon('POST', '/api/auth/send-code', { phone: '77055556677', purpose: 'reset' })).body.dev_code;
  for (let i = 0; i < 5; i++) await anon('POST', '/api/auth/reset', { phone: '77055556677', code: '111111', password: 'newpass123' });
  r = await anon('POST', '/api/auth/reset', { phone: '77055556677', code: rc, password: 'newpass123' });
  assert.equal(r.status, 400); // 5 қате әрекеттен кейін код жарамсыз
  await db.q("DELETE FROM sms_codes WHERE phone='77055556677'");
  const rc2 = (await anon('POST', '/api/auth/send-code', { phone: '77055556677', purpose: 'reset' })).body.dev_code;
  r = await anon('POST', '/api/auth/reset', { phone: '77055556677', code: rc2, password: 'newpass123' });
  assert.equal(r.status, 200);
  r = await api('GET', '/api/me');
  assert.equal(r.body.user, null); // ескі сессиялар жабылды
  r = await anon('POST', '/api/auth/login', { phone: '77055556677', password: 'newpass123' });
  assert.equal(r.status, 200);
});

test('мерзім туралы SMS еске салу және сотқа шағым', async () => {
  const api = client();
  const c = (await api('POST', '/api/auth/send-code', { phone: '77010001122' })).body.dev_code;
  await api('POST', '/api/auth/register', { phone: '77010001122', password: 'qwerty123', code: c, lang: 'kk' });
  const id = (await api('POST', '/api/cases', { violation_type: 'police' })).body.id;
  const today = new Date();
  const iso = (d) => d.toISOString().slice(0, 10);
  const received = new Date(today.getTime() - 9 * 86400e3);
  await api('PATCH', `/api/cases/${id}`, {
    facts: { decree_number: 'P-77', decree_date: iso(received), received_date: iso(received), article: '592' },
    circumstances: ['rights_not_explained'],
  });
  let r = await api('POST', `/api/cases/${id}/analyze`, { lang: 'kk' });
  assert.equal(r.body.verdict, 'weak');
  const before = sms.sent.length;
  assert.equal(await runReminders({ force: true }), 1);
  assert.match(sms.sent.at(-1).text, /P-77.*мерзімі/);
  assert.match(sms.sent.at(-1).text, new RegExp(`/app#/case/${id}/3`));
  assert.equal(await runReminders({ force: true }), 0); // қайталанбайды
  assert.equal(sms.sent.length, before + 1);
  await api('PATCH', '/api/me', { notify: false });
  await db.q('UPDATE cases SET reminded_at=NULL WHERE id=$1', [id]);
  assert.equal(await runReminders({ force: true }), 0); // хабарламадан бас тартқан

  await api('PATCH', `/api/cases/${id}`, { applicant: { full_name: 'Тест', recipient_type: 'court' } });
  r = await api('GET', `/api/cases/${id}/complaint`);
  assert.match(r.body.text, /аудандық \(қалалық\) сотына/);
  assert.match(r.body.text, /менің қатысуыммен/);
});

test('Freedom Pay: төлем сілтемесі және қолтаңбалы хабарлама', async () => {
  const api = client();
  const c = (await api('POST', '/api/auth/send-code', { phone: '77013334455' })).body.dev_code;
  await api('POST', '/api/auth/register', { phone: '77013334455', password: 'qwerty123', code: c });
  const id = (await api('POST', '/api/cases', { violation_type: 'camera' })).body.id;
  await api('PATCH', `/api/cases/${id}`, { facts: { decree_number: '1', decree_date: '2026-11-20' }, circumstances: ['no_photo'] });
  await api('POST', `/api/cases/${id}/analyze`);

  Object.assign(config, { paymentMode: 'freedompay', freedomMerchantId: '555', freedomSecret: 'secret', publicUrl: 'https://qorgau.example' });
  const realFetch = global.fetch;
  let sentParams;
  global.fetch = async (url, opts) => {
    if (!String(url).includes('init_payment.php')) return realFetch(url, opts);
    sentParams = Object.fromEntries(new URLSearchParams(opts.body.toString()));
    return new Response('<response><pg_status>ok</pg_status><pg_payment_id>9001</pg_payment_id><pg_redirect_url>https://pay.example/9001</pg_redirect_url></response>');
  };
  try {
    let r = await api('POST', `/api/cases/${id}/pay`);
    assert.equal(r.body.status, 'pending');
    assert.equal(r.body.redirect_url, 'https://pay.example/9001');
    assert.ok(payments.fpVerify('init_payment.php', sentParams, 'secret'));
    assert.equal(sentParams.pg_result_url, 'https://qorgau.example/api/payments/freedompay/result');
    r = await api('POST', `/api/cases/${id}/pay`); // қайта басқанда сол сілтеме
    assert.equal(r.body.payment_id, Number(sentParams.pg_order_id));

    const cb = { pg_order_id: sentParams.pg_order_id, pg_payment_id: '9001', pg_amount: sentParams.pg_amount, pg_result: '1', pg_salt: 'x' };
    let res = await fetch(base + payments.FP_RESULT_PATH, { method: 'POST', body: new URLSearchParams({ ...cb, pg_sig: 'bad' }) });
    assert.equal(res.status, 400);
    assert.equal((await api('GET', `/api/cases/${id}`)).body.paid, false);
    cb.pg_sig = payments.fpSign('result', cb, 'secret');
    res = await fetch(base + payments.FP_RESULT_PATH, { method: 'POST', body: new URLSearchParams(cb) });
    assert.match(await res.text(), /<pg_status>ok<\/pg_status>/);
    assert.equal((await api('GET', `/api/cases/${id}`)).body.paid, true);
  } finally {
    global.fetch = realFetch;
    config.paymentMode = 'mock';
  }
});
