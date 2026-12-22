const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mektep-'));
process.env.ADMIN_PHONE = '77000000001';
process.env.ADMIN_PASSWORD = 'admin-pass-1';
const app = require('../server');
const { q } = require('../db');
const excel = require('../excel');
const { isCorrect } = require('../grading');

let server, base;
before(() => new Promise((r) => { server = app.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); }); }));
after(() => { server.close(); fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true }); });

function client() {
  let cookie = '';
  return async (method, url, body, type) => {
    const res = await fetch(base + '/api' + url, { method, headers: { cookie, ...(body ? { 'Content-Type': type || 'application/json' } : {}) }, body: body && (type ? body : JSON.stringify(body)) });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, data: await res.json().catch(() => null) };
  };
}
async function login(phone, password) { const c = client(); assert.equal((await c('POST', '/auth/login', { phone, password })).status, 200); return c; }
const reg = async (role, name, phone) => { const c = client(); const r = await c('POST', '/auth/register', { role, name, phone, password: 'secret-123', grade: 6, consent: true }); assert.equal(r.status, 201); return Object.assign(c, { user: r.data.user }); };
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

let admin, teacher, kid, courseId, ids;
test('админ мұғалім қосады, мұғалім курс ашады', async () => {
  admin = await login('8 700 000 00 01', 'admin-pass-1');
  assert.equal((await admin('POST', '/admin/users', { role: 'teacher', name: 'Мұғалім', phone: '77010000001', password: 'teacher-1' })).status, 201);
  teacher = await login('77010000001', 'teacher-1');
  const r = await teacher('POST', '/staff/courses', { title: 'НЗМ интенсив', target: 'nis', grade: 6, live_url: 'https://zoom.us/j/1', published: true });
  courseId = r.data.id;
  assert.equal((await teacher('POST', '/staff/courses', { title: 'X', target: 'nis', live_url: 'javascript:alert(1)' })).status, 400);
  assert.equal((await teacher('GET', '/admin/users')).status, 403);
});

test('Excel үлгісі импортталады, қате жолдар көрсетіледі', async () => {
  const file = await excel.template();
  let r = await teacher('POST', '/staff/import', file, XLSX);
  assert.equal(r.data.questions.length, 4); assert.equal(r.data.errors.length, 0);
  r = await teacher('POST', '/staff/import?save=1', file, XLSX);
  assert.equal(r.status, 201); ids = r.data.ids;
  r = await teacher('POST', '/staff/import?save=1', file, XLSX);
  assert.deepEqual(r.data, { ids: [], skipped: 4 }, 'қайталанған сұрақ қосылмайды');
  const write = require('write-excel-file/node'); const w = write.default || write;
  const bad = await w([['Пән', 'Тақырып', 'Сұрақ', 'A', 'B', 'Дұрыс жауап'].map((value) => ({ value })), ['М', 'Т', 'С', '1', '2', 'Е'].map((value) => ({ value })), ['М', 'Т', 'С', '1', '2', 'В'].map((value) => ({ value }))]).toBuffer();
  r = await teacher('POST', '/staff/import', bad, XLSX);
  assert.deepEqual(r.data.errors.map((e) => e.row), [2]);
  assert.deepEqual(r.data.questions[0].answer, [1], 'кирилл В әрпі B деп оқылады');
  assert.equal((await teacher('POST', '/staff/import?save=1', bad, XLSX)).status, 400);
  assert.equal((await teacher('POST', '/staff/import', Buffer.from('zzz'), XLSX)).status, 400);
});

test('оқушы: өтінім, рұқсат, тест, нәтиже, ата-ана', async () => {
  kid = await reg('student', 'Аружан Серікқызы', '77020000001');
  const t = (await teacher('POST', `/staff/courses/${courseId}/tests`, { title: 'Mock 1', duration_min: 30, max_attempts: 1, review: 'after_submit', published: true, questions: ids.map((id) => ({ id, points: 5 })) })).data.id;
  assert.equal((await kid('POST', `/my/tests/${t}/start`)).status, 403, 'тіркелмеген оқушы тапсыра алмайды');
  await kid('POST', `/my/courses/${courseId}`);
  let mine = (await kid('GET', '/my/courses')).data;
  assert.equal(mine.courses[0].status, 'pending'); assert.equal(mine.courses[0].live_url, '');
  assert.equal((await kid('GET', `/my/courses/${courseId}`)).status, 403);
  await teacher('PUT', `/staff/courses/${courseId}/students/${kid.user.id}`);

  const a = (await kid('POST', `/my/tests/${t}/start`)).data.id;
  assert.equal((await kid('POST', `/my/tests/${t}/start`)).data.id, a, 'ашық жұмыс жалғасады');
  const { attempt } = (await kid('GET', `/my/attempts/${a}`)).data;
  assert.ok(attempt.left_ms > 29 * 60e3);
  for (const i of attempt.items) for (const k of ['answer', 'explanation', 'topic']) assert.ok(!(k in i), 'дұрыс жауап оқушыға кетпейді');
  const other = await reg('student', 'Бөтен', '77020000002');
  assert.equal((await other('GET', `/my/attempts/${a}`)).status, 404);

  await kid('PUT', `/my/attempts/${a}`, { answers: { [ids[0]]: 2, [ids[1]]: [2, 0], [ids[2]]: '45,0', [ids[3]]: 'goed' }, submit: true });
  const { result } = (await kid('GET', `/my/attempts/${a}`)).data;
  assert.equal(result.score, 15); assert.equal(result.max_score, 20);
  assert.equal(result.topics[0].topic, 'Past Simple'); assert.equal(result.items.length, 4);
  assert.equal((await kid('PUT', `/my/attempts/${a}`, { answers: {} })).status, 409);
  assert.equal((await kid('POST', `/my/tests/${t}/start`)).status, 400, 'мүмкіндік біреу ғана');

  // мұғалім жауапты түзетсе, нәтиже қайта есептеледі
  const fix = (await teacher('GET', `/staff/questions/${ids[3]}`)).data.question;
  const r = await teacher('PUT', `/staff/questions/${ids[3]}`, { ...fix, answer: ['went', 'goed'] });
  assert.equal(r.data.regraded, 1);
  assert.equal((await teacher('GET', `/staff/tests/${t}/results`)).data.attempts[0].score, 20);
  assert.equal((await teacher('DELETE', `/staff/tests/${t}`)).status, 409);
  assert.equal((await teacher('DELETE', `/staff/questions/${ids[3]}`)).status, 409);
  assert.equal((await kid('GET', `/my/courses/${courseId}`)).data.rating[0].name, 'Аружан С.');

  const mom = await reg('parent', 'Анасы', '77020000003');
  assert.equal((await mom('POST', '/parent/children', { code: 'XXXXXXXX' })).status, 404);
  assert.equal((await mom('POST', '/parent/children', { code: kid.user.link_code.toLowerCase() })).status, 201);
  const child = (await mom('GET', '/parent/children')).data.children[0];
  assert.equal(child.results[0].score, 20);
  assert.equal((await mom('GET', '/staff/courses')).status, 403);
});

test('уақыты біткен жұмыс өзі тапсырылады, жауап ашылу ережесі сақталады', async () => {
  const closes_at = Date.now() + 3600e3;
  const body = { title: 'Mock 2', duration_min: 10, review: 'after_close', closes_at, published: true, questions: [{ id: ids[0], points: 1 }] };
  assert.equal((await teacher('POST', `/staff/courses/${courseId}/tests`, { ...body, closes_at: null })).status, 400);
  assert.equal((await teacher('POST', `/staff/courses/${courseId}/tests`, { ...body, questions: [] })).status, 400, 'бос тест жарияланбайды');
  const t = (await teacher('POST', `/staff/courses/${courseId}/tests`, body)).data.id;
  const a = (await kid('POST', `/my/tests/${t}/start`)).data.id;
  await kid('PUT', `/my/attempts/${a}`, { answers: { [ids[0]]: 2 } });
  q.run('UPDATE attempts SET deadline = ? WHERE id = ?', Date.now() - 60e3, a);
  assert.equal((await kid('PUT', `/my/attempts/${a}`, { answers: { [ids[0]]: 0 } })).status, 409);
  let { result } = (await kid('GET', `/my/attempts/${a}`)).data;
  assert.equal(result.score, 1); assert.equal(result.items, undefined, 'тест жабылмайынша жауап жасырын');
  q.run('UPDATE tests SET closes_at = ? WHERE id = ?', Date.now() - 1, t);
  ({ result } = (await kid('GET', `/my/attempts/${a}`)).data);
  assert.equal(result.items[0].correct, true);
});

test('қауіпсіздік: файл түрі, бұғаттау, кіру шегі', async () => {
  assert.equal((await teacher('POST', '/staff/upload', Buffer.from('<svg onload=alert(1)>'), 'image/png')).status, 400);
  assert.equal((await teacher('POST', '/staff/upload', Buffer.from('89504e470d0a1a0a00', 'hex'), 'image/png')).status, 201);
  assert.equal((await kid('POST', '/staff/upload', Buffer.from('89504e470d0a1a0a00', 'hex'), 'image/png')).status, 403);
  await admin('PATCH', `/admin/users/${kid.user.id}`, { active: false });
  assert.equal((await kid('GET', '/my/courses')).status, 401);
  const c = client(); let last;
  for (let i = 0; i < 11; i++) last = await c('POST', '/auth/login', { phone: '77010000001', password: 'x' });
  assert.equal(last.status, 429);
});

test('жауап тексеру', () => {
  assert.ok(isCorrect({ type: 'number', answer: ['-0.5'] }, '−0,5'));
  assert.ok(!isCorrect({ type: 'number', answer: ['0'] }, ''));
  assert.ok(!isCorrect({ type: 'multi', answer: [0, 2] }, [0]));
  assert.ok(isCorrect({ type: 'text', answer: ["don't"] }, ' Don’t '));
});
