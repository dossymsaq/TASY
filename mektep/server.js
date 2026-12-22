const express = require('express');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const cfg = require('./config');
const { q, tx, hashPassword, checkPassword } = require('./db');
const { isCorrect, grade, byTopic, normNumber } = require('./grading');
const excel = require('./excel');

const app = express();
if (cfg.TRUST_PROXY) app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://kinescope.io; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
  });
  next();
});
app.use('/api', express.json({ limit: '1mb' }));

// ---------- көмекші функциялар ----------
class HttpError extends Error { constructor(status, kk, ru) { super(kk); this.status = status; this.kk = kk; this.ru = ru; } }
const fail = (status, kk, ru) => { throw new HttpError(status, kk, ru); };
const now = () => Date.now();
const GONE = ['Табылмады', 'Не найдено'];
const byId = (table, id) => q.get(`SELECT * FROM ${table} WHERE id = ?`, Number(id) || 0) || fail(404, ...GONE);

const FIELDS = {
  name: ['Аты-жөні', 'Имя и фамилия'], title: ['Атауы', 'Название'], subject: ['Пән', 'Предмет'], topic: ['Тақырып', 'Тема'], body: ['Сұрақ', 'Вопрос'],
};
function str(v, field, max = 200) {
  const s = String(v ?? '').trim(), [kk, ru] = FIELDS[field];
  if (!s) fail(400, `«${kk}» өрісін толтырыңыз`, `Заполните поле «${ru}»`);
  if (s.length > max) fail(400, `«${kk}» тым ұзын`, `Поле «${ru}» слишком длинное`);
  return s;
}
const opt = (v, max = 20000) => String(v ?? '').trim().slice(0, max);
function int(v, min, max, kk, ru) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) fail(400, `${kk}: ${min}–${max}`, `${ru}: ${min}–${max}`);
  return n;
}
const intOrNull = (v, ...a) => (v === null || v === undefined || v === '' ? null : int(v, ...a));
const gradeOf = (v) => intOrNull(v, 1, 11, 'Сынып', 'Класс');
const oneOf = (v, list) => (list.includes(v) ? v : fail(400, 'Мәні дұрыс емес: ' + v, 'Неверное значение: ' + v));
const flag = (v) => (v ? 1 : 0);
function link(v) {
  const s = opt(v, 1000);
  if (s && !/^https:\/\/[^\s"'<>]+$/.test(s)) fail(400, 'Сілтеме https:// деп басталуы керек', 'Ссылка должна начинаться с https://');
  return s;
}
function fileUrl(v) {
  const s = opt(v, 200);
  if (s && !/^\/uploads\/[a-f0-9]{32}\.(png|jpg|webp|pdf)$/.test(s)) fail(400, 'Файл дұрыс жүктелмеген', 'Файл загружен неверно');
  return s;
}
function normPhone(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1);
  if (d.length === 10) d = '7' + d;
  if (!/^7\d{10}$/.test(d)) fail(400, 'Телефонды +7 7XX XXX XX XX үлгісімен жазыңыз', 'Введите телефон в формате +7 7XX XXX XX XX');
  return d;
}
function password(v) {
  const s = String(v ?? '');
  if (s.length < 8 || s.length > 200) fail(400, 'Құпиясөз кемінде 8 таңба болуы керек', 'Пароль должен быть не короче 8 символов');
  return s;
}
const linkCode = () => Array.from(crypto.randomBytes(8), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
const publicUser = (u) => ({ id: u.id, role: u.role, name: u.name, phone: u.phone, grade: u.grade, link_code: u.link_code, active: !!u.active, created_at: u.created_at });
const shortName = (n) => { const [a, b] = n.split(/\s+/); return b ? `${a} ${b[0]}.` : a; };
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');

// Бір кілтке (IP, телефон) әрекет санын шектеу. Бір процесс үшін жад жеткілікті.
const hits = new Map();
setInterval(() => { for (const [k, v] of hits) if (v.until < now()) hits.delete(k); }, 60_000).unref();
function limit(key, max, windowMs) {
  let h = hits.get(key);
  if (!h || h.until < now()) hits.set(key, h = { n: 0, until: now() + windowMs });
  if (++h.n > max) fail(429, 'Әрекет тым көп. Біраздан кейін қайталаңыз', 'Слишком много попыток. Повторите позже');
}

// ---------- кіру ----------
const readCookie = (req) => (req.get('cookie') || '').match(/(?:^|;\s*)sid=([a-f0-9]{64})/)?.[1];
const cookieOpts = (req) => ({ httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/' });
function startSession(req, res, userId) {
  const token = crypto.randomBytes(32).toString('hex'), ttl = cfg.SESSION_DAYS * 864e5;
  q.run('DELETE FROM sessions WHERE expires_at < ?', now());
  q.insert('sessions', { token_hash: sha(token), user_id: userId, expires_at: now() + ttl });
  res.cookie('sid', token, { ...cookieOpts(req), maxAge: ttl });
}
function currentUser(req) {
  const t = readCookie(req);
  return t && q.get('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1', sha(t), now());
}
const auth = (...roles) => (req, res, next) => {
  req.user = currentUser(req);
  if (!req.user) fail(401, 'Алдымен жүйеге кіріңіз', 'Сначала войдите в систему');
  if (roles.length && !roles.includes(req.user.role)) fail(403, 'Бұл бөлімге рұқсат жоқ', 'Нет доступа к этому разделу');
  next();
};
const staff = auth('teacher', 'admin'), admin = auth('admin'), student = auth('student'), parent = auth('parent');

const api = express.Router();
api.get('/me', (req, res) => {
  const u = currentUser(req);
  res.json({ user: u ? publicUser(u) : null, school: cfg.SCHOOL_NAME, contact: cfg.CONTACT_PHONE });
});
api.post('/auth/register', (req, res) => {
  limit('reg:' + req.ip, 20, 3600e3);
  const b = req.body || {};
  const role = oneOf(b.role, ['student', 'parent']);
  const name = str(b.name, 'name', 100), phone = normPhone(b.phone), pw = password(b.password);
  if (!b.consent) fail(400, 'Дербес деректерді өңдеуге келісім қажет', 'Нужно согласие на обработку персональных данных');
  if (q.get('SELECT 1 FROM users WHERE phone = ?', phone)) fail(409, 'Бұл телефон тіркелген. Жүйеге кіріңіз', 'Этот телефон уже зарегистрирован. Войдите');
  const id = q.insert('users', { role, name, phone, grade: role === 'student' ? gradeOf(b.grade) : null, link_code: role === 'student' ? linkCode() : null, password_hash: hashPassword(pw), consent_at: now(), created_at: now() });
  startSession(req, res, id);
  res.status(201).json({ user: publicUser(byId('users', id)) });
});
api.post('/auth/login', (req, res) => {
  const phone = normPhone(req.body?.phone);
  limit('login-ip:' + req.ip, 100, 15 * 60e3);
  limit('login:' + phone, 10, 15 * 60e3);
  const u = q.get('SELECT * FROM users WHERE phone = ?', phone);
  if (!u || !checkPassword(String(req.body?.password ?? ''), u.password_hash)) fail(401, 'Телефон немесе құпиясөз қате', 'Неверный телефон или пароль');
  if (!u.active) fail(403, 'Аккаунт бұғатталған. Мектепке хабарласыңыз', 'Аккаунт заблокирован. Свяжитесь со школой');
  hits.delete('login:' + phone);
  startSession(req, res, u.id);
  res.json({ user: publicUser(u) });
});
api.post('/auth/logout', (req, res) => {
  const t = readCookie(req);
  if (t) q.run('DELETE FROM sessions WHERE token_hash = ?', sha(t));
  res.clearCookie('sid', cookieOpts(req)).json({ ok: true });
});
api.post('/auth/password', auth(), (req, res) => {
  limit('pw:' + req.user.id, 10, 15 * 60e3);
  if (!checkPassword(String(req.body?.old ?? ''), req.user.password_hash)) fail(400, 'Қазіргі құпиясөз қате', 'Текущий пароль неверен');
  setPassword(req.user.id, password(req.body.password));
  startSession(req, res, req.user.id);
  res.json({ ok: true });
});
function setPassword(id, pw) {
  q.update('users', id, { password_hash: hashPassword(pw) });
  q.run('DELETE FROM sessions WHERE user_id = ?', id);
}

// ---------- ашық бет ----------
const PUBLIC_COURSE = 'id, title, target, grade, lang, description, schedule, price';
api.get('/courses', (req, res) => res.json({ courses: q.all(`SELECT ${PUBLIC_COURSE} FROM courses WHERE published = 1 ORDER BY grade, title`) }));

// ---------- әрекет (тест тапсыру) логикасы ----------
function finish(a, at = now()) {
  const g = grade(JSON.parse(a.paper), JSON.parse(a.answers));
  q.run('UPDATE attempts SET submitted_at = ?, score = ?, max_score = ? WHERE id = ? AND submitted_at IS NULL', at, g.score, g.max, a.id);
}
// Уақыты біткен, бірақ тапсырылмаған жұмыстарды жабу
function closeExpired() {
  for (const a of q.all('SELECT * FROM attempts WHERE submitted_at IS NULL AND deadline + ? < ?', cfg.SUBMIT_GRACE_MS, now())) finish(a, a.deadline);
}
const reviewOpen = (t) => t.review === 'after_submit' || (t.review === 'after_close' && t.closes_at && t.closes_at < now());
const forStudent = ({ answer, explanation, subject, topic, ...item }) => item;
function attemptResult(a, { full }) {
  const t = byId('tests', a.test_id), paper = JSON.parse(a.paper), answers = JSON.parse(a.answers);
  const r = {
    id: a.id, test: { id: t.id, title: t.title, course_id: t.course_id, review: t.review, closes_at: t.closes_at },
    started_at: a.started_at, submitted_at: a.submitted_at, score: a.score, max_score: a.max_score, topics: byTopic(paper, answers),
  };
  if (full || reviewOpen(t)) r.items = paper.map((i) => ({ ...i, given: answers[i.id] ?? null, correct: isCorrect(i, answers[i.id]) }));
  return r;
}

// ---------- оқушы ----------
function myCourse(req, courseId) {
  return q.get("SELECT c.* FROM courses c JOIN enrollments e ON e.course_id = c.id WHERE c.id = ? AND e.user_id = ? AND e.status = 'active' AND c.published = 1", Number(courseId) || 0, req.user.id)
    || fail(403, 'Бұл курсқа тіркелмегенсіз', 'Вы не записаны на этот курс');
}
function testStatus(t, userId) {
  const list = q.all('SELECT id, submitted_at, score, max_score FROM attempts WHERE test_id = ? AND user_id = ? ORDER BY id', t.id, userId);
  const { n } = q.get('SELECT COUNT(*) n FROM test_questions WHERE test_id = ?', t.id);
  return { id: t.id, lesson_id: t.lesson_id, title: t.title, description: t.description, duration_min: t.duration_min, max_attempts: t.max_attempts, opens_at: t.opens_at, closes_at: t.closes_at, questions: n, attempts: list };
}
api.get('/my/courses', student, (req, res) => {
  closeExpired();
  const courses = q.all(`SELECT c.id, c.title, c.target, c.grade, c.schedule, c.live_url, e.status,
      (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id AND l.published = 1) lessons,
      (SELECT COUNT(*) FROM lesson_done d JOIN lessons l ON l.id = d.lesson_id WHERE l.course_id = c.id AND l.published = 1 AND d.user_id = e.user_id) done
    FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.user_id = ? AND c.published = 1 ORDER BY e.created_at DESC`, req.user.id);
  for (const c of courses) if (c.status !== 'active') c.live_url = '';
  const tests = q.all(`SELECT t.*, c.title course FROM tests t JOIN courses c ON c.id = t.course_id JOIN enrollments e ON e.course_id = c.id
    WHERE e.user_id = ? AND e.status = 'active' AND c.published = 1 AND t.published = 1 AND (t.closes_at IS NULL OR t.closes_at > ?) ORDER BY t.closes_at IS NULL, t.closes_at, t.id`, req.user.id, now())
    .map((t) => ({ course: t.course, ...testStatus(t, req.user.id) }))
    .filter((t) => t.attempts.length === 0 || t.attempts.some((a) => !a.submitted_at));
  res.json({ courses, tests, topics: weakTopics(req.user.id) });
});
api.post('/my/courses/:id', student, (req, res) => {
  const c = byId('courses', req.params.id);
  if (!c.published) fail(404, ...GONE);
  q.run("INSERT OR IGNORE INTO enrollments (course_id, user_id, status, created_at) VALUES (?, ?, 'pending', ?)", c.id, req.user.id, now());
  res.status(201).json({ ok: true });
});
api.get('/my/courses/:id', student, (req, res) => {
  closeExpired();
  const { published, created_at, ...course } = myCourse(req, req.params.id);
  const lessons = q.all('SELECT l.*, EXISTS(SELECT 1 FROM lesson_done d WHERE d.lesson_id = l.id AND d.user_id = ?) done FROM lessons l WHERE l.course_id = ? AND l.published = 1 ORDER BY l.position, l.id', req.user.id, course.id);
  const tests = q.all('SELECT * FROM tests WHERE course_id = ? AND published = 1 ORDER BY id', course.id).map((t) => testStatus(t, req.user.id));
  res.json({ course, lessons, tests, rating: rating(course.id, req.user.id) });
});
api.post('/my/lessons/:id/done', student, (req, res) => {
  const l = byId('lessons', req.params.id);
  myCourse(req, l.course_id);
  if (!l.published) fail(404, ...GONE);
  if (req.body?.done === false) q.run('DELETE FROM lesson_done WHERE lesson_id = ? AND user_id = ?', l.id, req.user.id);
  else q.run('INSERT OR IGNORE INTO lesson_done (lesson_id, user_id, done_at) VALUES (?, ?, ?)', l.id, req.user.id, now());
  res.json({ ok: true });
});
// Рейтинг: әр тесттің ең жақсы нәтижесі (пайызы) бойынша курс ішіндегі орташа. Тапсырылмаған тест — 0.
function rating(courseId, meId) {
  const total = q.get('SELECT COUNT(DISTINCT a.test_id) n FROM attempts a JOIN tests t ON t.id = a.test_id WHERE t.course_id = ? AND t.published = 1 AND a.submitted_at IS NOT NULL', courseId).n;
  if (!total) return [];
  const rows = q.all(`SELECT u.id, u.name, SUM(b.best) s FROM (
      SELECT a.user_id, a.test_id, MAX(a.score * 100.0 / MAX(a.max_score, 0.01)) best FROM attempts a JOIN tests t ON t.id = a.test_id
      WHERE t.course_id = ? AND t.published = 1 AND a.submitted_at IS NOT NULL GROUP BY a.user_id, a.test_id) b
    JOIN users u ON u.id = b.user_id JOIN enrollments e ON e.user_id = u.id AND e.course_id = ? AND e.status = 'active'
    GROUP BY u.id ORDER BY s DESC, u.id`, courseId, courseId);
  let place = 0, prev = null;
  return rows.map((r, i) => { if (r.s !== prev) { place = i + 1; prev = r.s; } return { place, name: shortName(r.name), percent: Math.round(r.s / total), me: r.id === meId }; })
    .filter((r, i) => i < 10 || r.me);
}
function weakTopics(userId) {
  const m = new Map();
  for (const a of q.all('SELECT paper, answers FROM attempts WHERE user_id = ? AND submitted_at IS NOT NULL ORDER BY id DESC LIMIT 20', userId)) {
    for (const t of byTopic(JSON.parse(a.paper), JSON.parse(a.answers))) {
      const k = t.subject + '\u0000' + t.topic, x = m.get(k) || { subject: t.subject, topic: t.topic, total: 0, correct: 0 };
      x.total += t.total; x.correct += t.correct; m.set(k, x);
    }
  }
  return [...m.values()].sort((a, b) => a.correct / a.total - b.correct / b.total || b.total - a.total);
}

function buildPaper(t) {
  const items = q.all('SELECT q.*, tq.points FROM test_questions tq JOIN questions q ON q.id = tq.question_id WHERE tq.test_id = ? ORDER BY tq.position, q.id', t.id)
    .map((x) => ({ id: x.id, type: x.type, subject: x.subject, topic: x.topic, body: x.body, image: x.image, options: JSON.parse(x.options), answer: JSON.parse(x.answer), explanation: x.explanation, points: x.points }));
  if (t.shuffle) for (let i = items.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [items[i], items[j]] = [items[j], items[i]]; }
  return items;
}
api.post('/my/tests/:id/start', student, (req, res) => {
  closeExpired();
  const t = byId('tests', req.params.id);
  myCourse(req, t.course_id);
  if (!t.published) fail(404, ...GONE);
  const id = tx(() => {
    const open = q.get('SELECT id FROM attempts WHERE test_id = ? AND user_id = ? AND submitted_at IS NULL', t.id, req.user.id);
    if (open) return open.id;
    if (t.opens_at && t.opens_at > now()) fail(400, 'Тест әлі ашылған жоқ', 'Тест ещё не открыт');
    if (t.closes_at && t.closes_at <= now()) fail(400, 'Тест жабылды', 'Тест закрыт');
    if (q.get('SELECT COUNT(*) n FROM attempts WHERE test_id = ? AND user_id = ?', t.id, req.user.id).n >= t.max_attempts) fail(400, 'Барлық мүмкіндігіңізді пайдаландыңыз', 'Вы использовали все попытки');
    const paper = buildPaper(t);
    if (!paper.length) fail(400, 'Бұл тестте сұрақ жоқ', 'В этом тесте нет вопросов');
    const start = now();
    return q.insert('attempts', { test_id: t.id, user_id: req.user.id, started_at: start, deadline: Math.min(start + t.duration_min * 60e3, t.closes_at ?? Infinity), paper: JSON.stringify(paper) });
  });
  res.status(201).json({ id });
});
function myAttempt(req) {
  closeExpired();
  const a = byId('attempts', req.params.id);
  if (a.user_id !== req.user.id) fail(404, ...GONE);
  return a;
}
api.get('/my/attempts/:id', student, (req, res) => {
  const a = myAttempt(req);
  if (a.submitted_at) return res.json({ result: attemptResult(a, { full: false }) });
  res.json({ attempt: { id: a.id, title: byId('tests', a.test_id).title, left_ms: a.deadline - now(), items: JSON.parse(a.paper).map(forStudent), answers: JSON.parse(a.answers) } });
});
function cleanAnswers(paper, given) {
  const out = {};
  for (const i of paper) {
    const v = given?.[i.id];
    if (v === undefined || v === null) continue;
    if (i.type === 'multi') { if (Array.isArray(v)) out[i.id] = v.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < i.options.length); }
    else if (i.type === 'single') { if (Number.isInteger(v) && v >= 0 && v < i.options.length) out[i.id] = v; }
    else out[i.id] = String(v).slice(0, 200);
  }
  return out;
}
api.put('/my/attempts/:id', student, (req, res) => {
  const a = myAttempt(req);
  if (a.submitted_at) fail(409, 'Уақыт бітті, жұмыс тапсырылды', 'Время вышло, работа сдана');
  a.answers = JSON.stringify(cleanAnswers(JSON.parse(a.paper), req.body?.answers));
  tx(() => {
    q.run('UPDATE attempts SET answers = ? WHERE id = ? AND submitted_at IS NULL', a.answers, a.id);
    if (req.body?.submit) finish(a, Math.min(now(), a.deadline));
  });
  res.json({ ok: true, left_ms: a.deadline - now() });
});

// ---------- ата-ана ----------
api.post('/parent/children', parent, (req, res) => {
  limit('link:' + req.user.id, 10, 15 * 60e3);
  const s = q.get("SELECT id FROM users WHERE role = 'student' AND link_code = ?", opt(req.body?.code, 20).toUpperCase());
  if (!s) fail(404, 'Мұндай код жоқ. Баланың кабинетінен қайта қараңыз', 'Такого кода нет. Проверьте код в кабинете ребёнка');
  q.run('INSERT OR IGNORE INTO children (parent_id, student_id) VALUES (?, ?)', req.user.id, s.id);
  res.status(201).json({ ok: true });
});
api.get('/parent/children', parent, (req, res) => {
  closeExpired();
  const kids = q.all('SELECT u.id, u.name, u.grade FROM children c JOIN users u ON u.id = c.student_id WHERE c.parent_id = ? ORDER BY u.name', req.user.id);
  for (const k of kids) Object.assign(k, progress(k.id));
  res.json({ children: kids });
});
function progress(userId) {
  const courses = q.all(`SELECT c.id, c.title, c.schedule, e.status, (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id AND l.published = 1) lessons,
      (SELECT COUNT(*) FROM lesson_done d JOIN lessons l ON l.id = d.lesson_id WHERE l.course_id = c.id AND l.published = 1 AND d.user_id = e.user_id) done
    FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.user_id = ?`, userId);
  const results = q.all('SELECT a.id, t.title, c.title course, a.submitted_at, a.score, a.max_score FROM attempts a JOIN tests t ON t.id = a.test_id JOIN courses c ON c.id = t.course_id WHERE a.user_id = ? AND a.submitted_at IS NOT NULL ORDER BY a.submitted_at DESC LIMIT 50', userId);
  const missed = q.all(`SELECT t.title, c.title course, t.closes_at FROM tests t JOIN courses c ON c.id = t.course_id JOIN enrollments e ON e.course_id = c.id
    WHERE e.user_id = ? AND e.status = 'active' AND t.published = 1 AND t.closes_at < ? AND t.closes_at > e.created_at AND NOT EXISTS (SELECT 1 FROM attempts a WHERE a.test_id = t.id AND a.user_id = e.user_id) ORDER BY t.closes_at DESC LIMIT 20`, userId, now());
  return { courses, results, missed, topics: weakTopics(userId) };
}

// ---------- мұғалім: курс, сабақ ----------
const TARGETS = ['nis', 'rfmsh', 'bil', 'english', 'ielts', 'other'];
const courseRow = (b) => ({
  title: str(b.title, 'title'), target: oneOf(b.target, TARGETS), grade: gradeOf(b.grade), lang: oneOf(b.lang || 'kk', ['kk', 'ru', 'en']), description: opt(b.description), schedule: opt(b.schedule, 300),
  live_url: link(b.live_url), price: intOrNull(b.price, 0, 100_000_000, 'Бағасы', 'Цена'), published: flag(b.published),
});
api.get('/staff/courses', staff, (req, res) => res.json({ courses: q.all(`SELECT c.*,
    (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status = 'active') students, (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status = 'pending') pending,
    (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) lessons, (SELECT COUNT(*) FROM tests t WHERE t.course_id = c.id) tests FROM courses c ORDER BY c.id DESC`) }));
api.post('/staff/courses', staff, (req, res) => res.status(201).json({ id: q.insert('courses', { ...courseRow(req.body || {}), created_at: now() }) }));
api.put('/staff/courses/:id', staff, (req, res) => { q.update('courses', byId('courses', req.params.id).id, courseRow(req.body || {})); res.json({ ok: true }); });
api.get('/staff/courses/:id', staff, (req, res) => {
  const course = byId('courses', req.params.id);
  res.json({
    course,
    lessons: q.all('SELECT * FROM lessons WHERE course_id = ? ORDER BY position, id', course.id),
    tests: q.all('SELECT t.*, (SELECT COUNT(*) FROM test_questions x WHERE x.test_id = t.id) questions, (SELECT COUNT(DISTINCT user_id) FROM attempts a WHERE a.test_id = t.id) takers FROM tests t WHERE course_id = ? ORDER BY id DESC', course.id),
    students: q.all('SELECT u.id, u.name, u.phone, u.grade, e.status FROM enrollments e JOIN users u ON u.id = e.user_id WHERE e.course_id = ? ORDER BY e.status DESC, u.name', course.id),
  });
});
api.put('/staff/courses/:id/students/:uid', staff, (req, res) => {
  const c = byId('courses', req.params.id), u = byId('users', req.params.uid);
  if (u.role !== 'student') fail(400, 'Тек оқушыны қосуға болады', 'Можно добавить только ученика');
  q.run("INSERT INTO enrollments (course_id, user_id, status, created_at) VALUES (?, ?, 'active', ?) ON CONFLICT DO UPDATE SET status = 'active'", c.id, u.id, now());
  res.json({ ok: true });
});
api.delete('/staff/courses/:id/students/:uid', staff, (req, res) => { q.run('DELETE FROM enrollments WHERE course_id = ? AND user_id = ?', Number(req.params.id), Number(req.params.uid)); res.json({ ok: true }); });
api.get('/staff/students', staff, (req, res) => {
  const s = opt(req.query.q, 60).toLowerCase(), digits = s.replace(/\D/g, '');
  const all = q.all("SELECT id, name, phone, grade FROM users WHERE role = 'student' AND active = 1 ORDER BY name");
  // SQLite LOWER() кириллицаны білмейді, сондықтан іздеу JS-те
  res.json({ students: all.filter((u) => u.name.toLowerCase().includes(s) || (digits.length > 2 && u.phone.includes(digits.replace(/^8/, '7')))).slice(0, 30) });
});
api.get('/staff/students/:id', staff, (req, res) => {
  closeExpired();
  const u = byId('users', req.params.id);
  if (u.role !== 'student') fail(404, ...GONE);
  res.json({ student: { id: u.id, name: u.name, phone: u.phone, grade: u.grade }, ...progress(u.id) });
});
const lessonRow = (b) => ({ title: str(b.title, 'title'), body: opt(b.body, 100000), video_url: link(b.video_url), file_url: fileUrl(b.file_url), published: flag(b.published) });
api.post('/staff/courses/:id/lessons', staff, (req, res) => {
  const c = byId('courses', req.params.id);
  const { p } = q.get('SELECT COALESCE(MAX(position), 0) + 1 p FROM lessons WHERE course_id = ?', c.id);
  res.status(201).json({ id: q.insert('lessons', { ...lessonRow(req.body || {}), course_id: c.id, position: p }) });
});
api.put('/staff/lessons/:id', staff, (req, res) => { q.update('lessons', byId('lessons', req.params.id).id, lessonRow(req.body || {})); res.json({ ok: true }); });
api.delete('/staff/lessons/:id', staff, (req, res) => { q.run('DELETE FROM lessons WHERE id = ?', byId('lessons', req.params.id).id); res.json({ ok: true }); });
api.put('/staff/courses/:id/order', staff, (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
  tx(() => ids.forEach((id, i) => q.run('UPDATE lessons SET position = ? WHERE id = ? AND course_id = ?', i + 1, id, Number(req.params.id))));
  res.json({ ok: true });
});

// ---------- мұғалім: сұрақ базасы ----------
function questionRow(b) {
  const type = oneOf(b.type, ['single', 'multi', 'number', 'text']);
  let options = [], answer;
  const bad = () => fail(400, 'Дұрыс жауапты көрсетіңіз', 'Укажите правильный ответ');
  const given = Array.isArray(b.answer) ? b.answer : bad();
  if (type === 'single' || type === 'multi') {
    options = (Array.isArray(b.options) ? b.options : []).map((o) => opt(o, 1000));
    if (options.length < 2 || options.length > 8 || options.includes('')) fail(400, 'Кемінде екі жауап нұсқасын толтырыңыз', 'Заполните минимум два варианта ответа');
    answer = [...new Set(given.map(Number))].sort();
    if (!answer.length || answer.some((a) => !Number.isInteger(a) || a < 0 || a >= options.length) || (type === 'single' && answer.length !== 1)) bad();
  } else {
    answer = given.map((a) => opt(a, 200)).filter(Boolean);
    if (!answer.length) bad();
    if (type === 'number' && answer.some((a) => normNumber(a) === null)) fail(400, 'Жауап сан болуы керек', 'Ответ должен быть числом');
  }
  return {
    subject: str(b.subject, 'subject', 80), topic: str(b.topic, 'topic', 120), grade: gradeOf(b.grade), lang: oneOf(b.lang || 'kk', ['kk', 'ru', 'en']), difficulty: int(b.difficulty ?? 1, 1, 3, 'Қиындық', 'Сложность'),
    type, body: str(b.body, 'body', 10000), image: fileUrl(b.image), options: JSON.stringify(options), answer: JSON.stringify(answer), explanation: opt(b.explanation, 10000),
  };
}
const outQuestion = (x) => ({ ...x, options: JSON.parse(x.options), answer: JSON.parse(x.answer) });
api.get('/staff/questions', staff, (req, res) => {
  const where = ['archived = 0'], args = [];
  for (const f of ['subject', 'topic', 'lang']) if (req.query[f]) { where.push(f + ' = ?'); args.push(String(req.query[f])); }
  for (const f of ['grade', 'difficulty']) if (req.query[f]) { where.push(f + ' = ?'); args.push(Number(req.query[f]) || 0); }
  let rows = q.all(`SELECT * FROM questions WHERE ${where.join(' AND ')} ORDER BY id DESC`, ...args);
  const s = opt(req.query.q, 100).toLowerCase();
  if (s) rows = rows.filter((r) => r.body.toLowerCase().includes(s));
  const page = Math.max(1, Number(req.query.page) || 1), size = 50;
  res.json({
    total: rows.length, page, pages: Math.max(1, Math.ceil(rows.length / size)), questions: rows.slice((page - 1) * size, page * size).map(outQuestion),
    subjects: q.all('SELECT subject, topic, COUNT(*) n FROM questions WHERE archived = 0 GROUP BY subject, topic ORDER BY subject, topic'),
  });
});
api.get('/staff/questions/:id', staff, (req, res) => res.json({ question: outQuestion(byId('questions', req.params.id)) }));
api.post('/staff/questions', staff, (req, res) => res.status(201).json({ id: q.insert('questions', { ...questionRow(req.body || {}), author_id: req.user.id, created_at: now() }) }));
// Сұрақ түзетілсе, оны бұрын тапсырғандардың нәтижесі де қайта есептеледі.
api.put('/staff/questions/:id', staff, (req, res) => {
  const id = byId('questions', req.params.id).id, row = questionRow(req.body || {});
  const regraded = tx(() => {
    q.update('questions', id, row);
    let n = 0;
    for (const a of q.all('SELECT a.* FROM attempts a JOIN test_questions tq ON tq.test_id = a.test_id WHERE tq.question_id = ?', id)) {
      const paper = JSON.parse(a.paper), item = paper.find((p) => p.id === id);
      if (!item) continue;
      // Нұсқалар саны не түрі өзгерсе, ескі жауап мағынасын жоғалтады — ол жұмысқа тиіспейміз
      if (item.type !== row.type || item.options.length !== JSON.parse(row.options).length) continue;
      Object.assign(item, { subject: row.subject, topic: row.topic, body: row.body, image: row.image, options: JSON.parse(row.options), answer: JSON.parse(row.answer), explanation: row.explanation });
      const g = grade(paper, JSON.parse(a.answers));
      q.run('UPDATE attempts SET paper = ?, score = ?, max_score = ? WHERE id = ?', JSON.stringify(paper), a.submitted_at ? g.score : null, a.submitted_at ? g.max : null, a.id);
      if (a.submitted_at) n++;
    }
    return n;
  });
  res.json({ ok: true, regraded });
});
api.delete('/staff/questions/:id', staff, (req, res) => {
  const x = byId('questions', req.params.id);
  const used = q.all('SELECT t.title FROM test_questions tq JOIN tests t ON t.id = tq.test_id WHERE tq.question_id = ?', x.id).map((t) => t.title);
  if (used.length) fail(409, 'Сұрақ мына тестте тұр: ' + used.join(', '), 'Вопрос используется в тесте: ' + used.join(', '));
  q.update('questions', x.id, { archived: 1 });
  res.json({ ok: true });
});
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
api.get('/staff/import/template', staff, async (req, res) => { res.type(XLSX).attachment('suraqtar-ulgi.xlsx').send(await excel.template()); });
api.post('/staff/import', staff, express.raw({ type: XLSX, limit: cfg.MAX_UPLOAD_MB + 'mb' }), async (req, res) => {
  if (!Buffer.isBuffer(req.body) || !req.body.length) fail(400, 'Excel (.xlsx) файлын таңдаңыз', 'Выберите файл Excel (.xlsx)');
  const parsed = await excel.parse(req.body).catch(() => fail(400, 'Файл оқылмады. .xlsx үлгісімен сақтап көріңіз', 'Файл не читается. Сохраните в формате .xlsx'));
  if (req.query.save !== '1') return res.json(parsed);
  if (parsed.errors.length) fail(400, 'Алдымен файлдағы қателерді түзетіңіз', 'Сначала исправьте ошибки в файле');
  // Бір файл екі рет жүктелсе, сұрақ қайталанбауы керек
  const key = (x) => JSON.stringify([x.subject, x.body, x.options]);
  const ids = tx(() => {
    const have = new Set(q.all('SELECT subject, body, options FROM questions WHERE archived = 0').map(key)), added = [];
    for (const { row, ...x } of parsed.questions) {
      const r = questionRow(x);
      if (have.has(key(r))) continue;
      have.add(key(r)); added.push(q.insert('questions', { ...r, author_id: req.user.id, created_at: now() }));
    }
    return added;
  });
  res.status(201).json({ ids, skipped: parsed.questions.length - ids.length });
});
const MAGIC = [['png', (b) => b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'], ['jpg', (b) => b.subarray(0, 3).toString('hex') === 'ffd8ff'], ['webp', (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'], ['pdf', (b) => b.toString('latin1', 0, 5) === '%PDF-']];
api.post('/staff/upload', staff, express.raw({ type: () => true, limit: cfg.MAX_UPLOAD_MB + 'mb' }), (req, res) => {
  const ext = Buffer.isBuffer(req.body) && MAGIC.find(([, test]) => test(req.body))?.[0];
  if (!ext) fail(400, 'Тек PNG, JPG, WEBP немесе PDF жүктеуге болады', 'Можно загрузить только PNG, JPG, WEBP или PDF');
  const name = crypto.randomBytes(16).toString('hex') + '.' + ext;
  fs.writeFileSync(path.join(cfg.DATA_DIR, 'uploads', name), req.body);
  res.status(201).json({ url: '/uploads/' + name });
});

// ---------- мұғалім: тест ----------
function testRow(b, courseId) {
  const row = {
    title: str(b.title, 'title'), description: opt(b.description, 5000), duration_min: int(b.duration_min, 1, 600, 'Уақыты (минут)', 'Время (минут)'), max_attempts: int(b.max_attempts ?? 1, 1, 100, 'Тапсыру саны', 'Число попыток'),
    opens_at: intOrNull(b.opens_at, 0, 8e15, 'Ашылуы', 'Открытие'), closes_at: intOrNull(b.closes_at, 0, 8e15, 'Жабылуы', 'Закрытие'), review: oneOf(b.review || 'after_submit', ['after_submit', 'after_close', 'never']),
    shuffle: flag(b.shuffle), published: flag(b.published), lesson_id: intOrNull(b.lesson_id, 1, 1e12, 'Сабақ', 'Урок'),
  };
  if (row.lesson_id && byId('lessons', row.lesson_id).course_id !== courseId) fail(400, 'Сабақ басқа курстан', 'Урок из другого курса');
  if (row.opens_at && row.closes_at && row.opens_at >= row.closes_at) fail(400, 'Жабылу уақыты ашылудан кейін болуы керек', 'Закрытие должно быть позже открытия');
  if (row.review === 'after_close' && !row.closes_at) fail(400, 'Жауаптар жабылған соң ашылуы үшін жабылу уақытын қойыңыз', 'Чтобы показать ответы после закрытия, укажите время закрытия');
  return row;
}
function saveTestQuestions(testId, list) {
  if (!Array.isArray(list)) return;
  if (new Set(list.map((x) => Number(x.id))).size !== list.length) fail(400, 'Сұрақ қайталанып тұр', 'Вопрос повторяется');
  q.run('DELETE FROM test_questions WHERE test_id = ?', testId);
  list.forEach((x, i) => {
    const points = Number(x.points);
    if (!(points > 0 && points <= 1000)) fail(400, 'Ұпай 0-ден үлкен болуы керек', 'Балл должен быть больше 0');
    q.insert('test_questions', { test_id: testId, question_id: byId('questions', x.id).id, position: i + 1, points });
  });
}
function checkPublishable(id) {
  const t = byId('tests', id);
  if (t.published && !q.get('SELECT 1 FROM test_questions WHERE test_id = ?', id)) fail(400, 'Жариялау үшін тестке сұрақ қосыңыз', 'Чтобы опубликовать, добавьте вопросы');
}
api.post('/staff/courses/:id/tests', staff, (req, res) => {
  const c = byId('courses', req.params.id), row = testRow(req.body || {}, c.id);
  const id = tx(() => { const i = q.insert('tests', { ...row, course_id: c.id, created_at: now() }); saveTestQuestions(i, req.body.questions); checkPublishable(i); return i; });
  res.status(201).json({ id });
});
api.get('/staff/tests/:id', staff, (req, res) => {
  const test = byId('tests', req.params.id);
  res.json({
    test, course: q.get('SELECT id, title FROM courses WHERE id = ?', test.course_id), lessons: q.all('SELECT id, title FROM lessons WHERE course_id = ? ORDER BY position', test.course_id),
    questions: q.all('SELECT q.*, tq.points FROM test_questions tq JOIN questions q ON q.id = tq.question_id WHERE tq.test_id = ? ORDER BY tq.position', test.id).map(outQuestion),
    started: q.get('SELECT COUNT(*) n FROM attempts WHERE test_id = ?', test.id).n,
  });
});
api.put('/staff/tests/:id', staff, (req, res) => {
  const t = byId('tests', req.params.id), row = testRow(req.body || {}, t.course_id);
  tx(() => { q.update('tests', t.id, row); saveTestQuestions(t.id, req.body.questions); checkPublishable(t.id); });
  res.json({ ok: true });
});
api.delete('/staff/tests/:id', staff, (req, res) => {
  const t = byId('tests', req.params.id);
  if (q.get('SELECT 1 FROM attempts WHERE test_id = ?', t.id)) fail(409, 'Тестті оқушылар тапсырған, өшіруге болмайды. Жариялаудан алып тастаңыз', 'Тест уже сдавали, удалить нельзя. Снимите его с публикации');
  q.run('DELETE FROM tests WHERE id = ?', t.id);
  res.json({ ok: true });
});
api.get('/staff/tests/:id/results', staff, (req, res) => {
  closeExpired();
  const test = byId('tests', req.params.id);
  const attempts = q.all('SELECT a.*, u.name FROM attempts a JOIN users u ON u.id = a.user_id WHERE a.test_id = ? AND a.submitted_at IS NOT NULL ORDER BY a.score DESC, a.submitted_at - a.started_at', test.id);
  const stat = new Map();
  for (const a of attempts) {
    const answers = JSON.parse(a.answers);
    for (const i of JSON.parse(a.paper)) { const s = stat.get(i.id) || { id: i.id, body: i.body, topic: i.topic, total: 0, correct: 0 }; s.total++; if (isCorrect(i, answers[i.id])) s.correct++; stat.set(i.id, s); }
  }
  res.json({
    test: { id: test.id, title: test.title, course_id: test.course_id },
    attempts: attempts.map((a) => ({ id: a.id, user_id: a.user_id, name: a.name, score: a.score, max_score: a.max_score, submitted_at: a.submitted_at, minutes: Math.max(1, Math.round((a.submitted_at - a.started_at) / 60e3)) })),
    questions: [...stat.values()].sort((a, b) => a.correct / a.total - b.correct / b.total),
    absent: q.all("SELECT u.id, u.name FROM enrollments e JOIN users u ON u.id = e.user_id WHERE e.course_id = ? AND e.status = 'active' AND NOT EXISTS (SELECT 1 FROM attempts a WHERE a.test_id = ? AND a.user_id = u.id) ORDER BY u.name", test.course_id, test.id),
  });
});
api.get('/staff/attempts/:id', staff, (req, res) => {
  closeExpired();
  const a = byId('attempts', req.params.id);
  if (!a.submitted_at) fail(409, 'Оқушы әлі тапсырып жатыр', 'Ученик ещё сдаёт тест');
  res.json({ result: { ...attemptResult(a, { full: true }), student: byId('users', a.user_id).name } });
});

// ---------- админ ----------
api.get('/admin/users', admin, (req, res) => {
  const s = opt(req.query.q, 60).toLowerCase(), digits = s.replace(/\D/g, '');
  const all = q.all('SELECT * FROM users ORDER BY id DESC').filter((u) => (!req.query.role || u.role === req.query.role) && (!s || u.name.toLowerCase().includes(s) || (digits.length > 2 && u.phone.includes(digits.replace(/^8/, '7')))));
  res.json({ total: all.length, users: all.slice(0, 200).map(publicUser) });
});
api.post('/admin/users', admin, (req, res) => {
  const b = req.body || {}, role = oneOf(b.role, ['student', 'parent', 'teacher', 'admin']), phone = normPhone(b.phone);
  const row = { role, name: str(b.name, 'name', 100), phone, grade: role === 'student' ? gradeOf(b.grade) : null, link_code: role === 'student' ? linkCode() : null, password_hash: hashPassword(password(b.password)), created_at: now() };
  if (q.get('SELECT 1 FROM users WHERE phone = ?', phone)) fail(409, 'Бұл телефон тіркелген', 'Этот телефон уже зарегистрирован');
  res.status(201).json({ id: q.insert('users', row) });
});
api.patch('/admin/users/:id', admin, (req, res) => {
  const u = byId('users', req.params.id), b = req.body || {};
  if (b.active !== undefined) {
    if (u.id === req.user.id) fail(400, 'Өзіңізді бұғаттай алмайсыз', 'Нельзя заблокировать себя');
    q.update('users', u.id, { active: flag(b.active) });
    if (!b.active) q.run('DELETE FROM sessions WHERE user_id = ?', u.id);
  }
  if (b.password !== undefined) setPassword(u.id, password(b.password));
  if (b.name !== undefined) q.update('users', u.id, { name: str(b.name, 'name', 100) });
  if (b.grade !== undefined && u.role === 'student') q.update('users', u.id, { grade: gradeOf(b.grade) });
  res.json({ ok: true });
});

api.use((req, res) => fail(404, ...GONE));
app.use('/api', api);

// ---------- файлдар ----------
app.use('/uploads', express.static(path.join(cfg.DATA_DIR, 'uploads'), { maxAge: '30d', immutable: true }));
app.use('/katex', express.static(path.join(__dirname, 'node_modules/katex/dist'), { maxAge: '7d' }));
app.use(express.static(path.join(__dirname, 'public')));

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  let { status = 500, kk, ru } = err;
  if (err.type === 'entity.too.large') { kk = `Файл ${cfg.MAX_UPLOAD_MB} МБ-тан аспауы керек`; ru = `Файл должен быть не больше ${cfg.MAX_UPLOAD_MB} МБ`; }
  if (!kk) { if (status >= 500) console.error(err); kk = status < 500 ? 'Сұраныс қате' : 'Серверде қате шықты'; ru = status < 500 ? 'Неверный запрос' : 'Ошибка на сервере'; }
  res.status(status).json({ error: req.get('X-Lang') === 'ru' ? ru : kk });
});

// Алғашқы іске қосу: админ аккаунтын жасау
function ensureAdmin() {
  if (q.get("SELECT 1 FROM users WHERE role = 'admin'")) return;
  const phone = normPhone(process.env.ADMIN_PHONE || '77000000001');
  const pw = process.env.ADMIN_PASSWORD ? password(process.env.ADMIN_PASSWORD) : crypto.randomBytes(9).toString('base64url');
  q.insert('users', { role: 'admin', name: 'Әкімші', phone, password_hash: hashPassword(pw), created_at: now() });
  console.log(`Админ аккаунты жасалды. Телефон: +${phone}` + (process.env.ADMIN_PASSWORD ? '' : `, құпиясөз: ${pw} (кіргесін ауыстырыңыз)`));
}
ensureAdmin();
if (require.main === module) app.listen(cfg.PORT, () => console.log(`${cfg.SCHOOL_NAME}: http://localhost:${cfg.PORT}`));
module.exports = app;
