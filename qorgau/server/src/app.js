// HTTP API және сайтты тарату.
const path = require('node:path');
const express = require('express');
const multer = require('multer');
const db = require('./db');
const config = require('./config');
const auth = require('./auth');
const storage = require('./storage');
const ai = require('./ai');
const extract = require('./extract');
const { analyzeCase } = require('./analyze');
const { FACT_KEYS, FACT_LABELS, circumstancesFor, BY_KEY } = require('./rules');
const documents = require('./documents');
const payments = require('./payments');
const { buildChecklist } = require('./checklist');
const sms = require('./sms');

const TYPES = ['camera', 'police', 'parking', 'other'];
const APPLICANT_KEYS = ['full_name', 'iin', 'address', 'phone', 'email', 'recipient_type', 'recipient', 'statement'];

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const langOf = (req) => (req.query.lang || req.body?.lang || req.user?.lang) === 'ru' ? 'ru' : 'kk';
const str = (v, max = 300) => (v === null || v === undefined ? '' : String(v).trim().slice(0, max));

function cleanFacts(input) {
  const out = {};
  for (const k of FACT_KEYS) {
    const v = str(input?.[k]);
    if (v) out[k] = v;
  }
  return out;
}

function httpError(status, code) {
  const e = new Error(code);
  e.status = status;
  return e;
}

async function ownCase(req) {
  const c = await db.one('SELECT * FROM cases WHERE id=$1', [Number(req.params.id) || 0]);
  if (!c || (c.user_id !== req.user.id && req.user.role !== 'admin')) throw httpError(404, 'not_found');
  return c;
}

const caseFiles = (id) => db.all(
  'SELECT id,case_id,kind,original_name,mime,size,storage_name,extracted_text,created_at FROM case_files WHERE case_id=$1 ORDER BY id',
  [id],
);
const publicFile = ({ storage_name, extracted_text, ...f }) => ({ ...f, has_text: Boolean(extracted_text && extracted_text.trim()) });

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
  app.use(express.json({ limit: '1mb' }));
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'same-origin');
    res.set('X-Frame-Options', 'DENY');
    next();
  });
  app.use(auth.loadUser);

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 10 },
    fileFilter: (_req, file, cb) => cb(null, Boolean(extract.ALLOWED[file.mimetype])),
  });

  // ---------- Жалпы ----------
  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  app.get('/api/config', wrap(async (req, res) => {
    const tariffs = await db.all('SELECT * FROM tariffs WHERE active ORDER BY sort');
    res.json({ ai_enabled: ai.enabled(), payment_mode: config.paymentMode, appeal_days: config.appealDays, sms_mock: config.smsMode === 'mock', phone_verification: config.requirePhoneVerification, tariffs });
  }));

  app.get('/api/circumstances', (req, res) => {
    const type = TYPES.includes(req.query.type) ? req.query.type : 'camera';
    res.json(circumstancesFor(type, langOf(req)));
  });

  app.get('/api/fact-labels', (req, res) => {
    const L = langOf(req);
    res.json(FACT_KEYS.map((k) => ({ key: k, label: FACT_LABELS[k][L] })));
  });

  // ---------- Авторизация ----------
  // SMS код жіберу: purpose = register (тіркелу) | reset (құпиясөзді қалпына келтіру)
  app.post('/api/auth/send-code', wrap(async (req, res) => {
    const phone = auth.normalizePhone(req.body.phone);
    const purpose = req.body.purpose === 'reset' ? 'reset' : 'register';
    if (!phone) throw httpError(400, 'bad_phone');
    const exists = await db.one('SELECT id FROM users WHERE phone=$1', [phone]);
    if (purpose === 'register' && exists) throw httpError(409, 'phone_taken');
    // Қалпына келтіруде нөмірдің тіркелгенін жарияламаймыз — жауап бірдей
    if (purpose === 'reset' && !exists) return res.json({ ok: true });
    const code = await auth.issueCode(phone, purpose);
    const ru = langOf(req) === 'ru';
    await sms.send(phone, ru ? `QORGAU AI: код подтверждения ${code}. Никому не сообщайте его.` : `QORGAU AI: растау коды ${code}. Оны ешкімге айтпаңыз.`);
    res.json({ ok: true, ...(config.smsMode === 'mock' && !config.isProd ? { dev_code: code } : {}) });
  }));

  app.post('/api/auth/register', wrap(async (req, res) => {
    const phone = auth.normalizePhone(req.body.phone);
    const password = String(req.body.password || '');
    if (!phone) throw httpError(400, 'bad_phone');
    if (password.length < 8) throw httpError(400, 'weak_password');
    if (await db.one('SELECT id FROM users WHERE phone=$1', [phone])) throw httpError(409, 'phone_taken');
    const verified = await auth.checkCode(phone, 'register', req.body.code);
    if (config.requirePhoneVerification && !verified) throw httpError(400, 'bad_code');
    const user = await db.one(
      `INSERT INTO users (phone,password_hash,full_name,lang,phone_verified) VALUES ($1,$2,$3,$4,$5) RETURNING id,phone,full_name,role,lang,notify`,
      [phone, auth.hashPassword(password), str(req.body.full_name, 120), langOf(req), verified],
    );
    auth.setSessionCookie(res, await auth.createSession(user.id));
    res.status(201).json({ user });
  }));

  app.post('/api/auth/reset', wrap(async (req, res) => {
    const phone = auth.normalizePhone(req.body.phone);
    const password = String(req.body.password || '');
    if (!phone) throw httpError(400, 'bad_phone');
    if (password.length < 8) throw httpError(400, 'weak_password');
    if (!(await auth.checkCode(phone, 'reset', req.body.code))) throw httpError(400, 'bad_code');
    const u = await db.one(
      `UPDATE users SET password_hash=$2, phone_verified=TRUE WHERE phone=$1 RETURNING id,phone,full_name,role,lang,notify,blocked`,
      [phone, auth.hashPassword(password)],
    );
    if (!u) throw httpError(400, 'bad_code');
    await db.q('DELETE FROM sessions WHERE user_id=$1', [u.id]);
    if (u.blocked) throw httpError(403, 'blocked');
    auth.setSessionCookie(res, await auth.createSession(u.id));
    res.json({ user: u });
  }));

  app.post('/api/auth/login', wrap(async (req, res) => {
    const phone = auth.normalizePhone(req.body.phone);
    const key = `${req.ip}|${phone}`;
    if (auth.tooManyAttempts(key)) throw httpError(429, 'too_many_attempts');
    const u = phone && await db.one('SELECT * FROM users WHERE phone=$1', [phone]);
    if (!u || !auth.verifyPassword(String(req.body.password || ''), u.password_hash)) {
      auth.recordFailure(key);
      throw httpError(401, 'bad_credentials');
    }
    if (u.blocked) throw httpError(403, 'blocked');
    auth.setSessionCookie(res, await auth.createSession(u.id));
    res.json({ user: { id: u.id, phone: u.phone, full_name: u.full_name, role: u.role, lang: u.lang, notify: u.notify } });
  }));

  app.post('/api/auth/logout', wrap(async (req, res) => {
    await auth.destroySession(req.sessionToken);
    res.clearCookie(auth.COOKIE, { path: '/' });
    res.json({ ok: true });
  }));

  app.get('/api/me', (req, res) => res.json({ user: req.user || null }));

  app.patch('/api/me', auth.requireUser, wrap(async (req, res) => {
    const user = await db.one(
      `UPDATE users SET full_name=COALESCE($2,full_name), lang=COALESCE($3,lang), notify=COALESCE($4,notify) WHERE id=$1 RETURNING id,phone,full_name,role,lang,notify`,
      [req.user.id, req.body.full_name !== undefined ? str(req.body.full_name, 120) : null, ['kk', 'ru'].includes(req.body.lang) ? req.body.lang : null,
        typeof req.body.notify === 'boolean' ? req.body.notify : null],
    );
    res.json({ user });
  }));

  // ---------- Істер (айыппұлдар) ----------
  app.get('/api/cases', auth.requireUser, wrap(async (req, res) => {
    res.json(await db.all(
      `SELECT id,violation_type,status,verdict,deadline,paid,facts->>'decree_number' AS decree_number,facts->>'article' AS article,
              facts->>'fine_amount' AS fine_amount,facts->>'decree_date' AS decree_date,created_at,updated_at
       FROM cases WHERE user_id=$1 ORDER BY created_at DESC`,
      [req.user.id],
    ));
  }));

  app.post('/api/cases', auth.requireUser, wrap(async (req, res) => {
    const type = TYPES.includes(req.body.violation_type) ? req.body.violation_type : 'camera';
    const c = await db.one(
      `INSERT INTO cases (user_id,violation_type,notes,complaint_lang,applicant) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [req.user.id, type, str(req.body.notes, 5000), langOf(req), JSON.stringify({ full_name: req.user.full_name, phone: '+' + req.user.phone })],
    );
    res.status(201).json(c);
  }));

  app.get('/api/cases/:id', auth.requireUser, wrap(async (req, res) => {
    const c = await ownCase(req);
    res.json({ ...c, files: (await caseFiles(c.id)).map(publicFile) });
  }));

  app.patch('/api/cases/:id', auth.requireUser, wrap(async (req, res) => {
    const c = await ownCase(req);
    const b = req.body;
    let stale = false;
    const next = { violation_type: c.violation_type, facts: c.facts, circumstances: c.circumstances, notes: c.notes, applicant: c.applicant, complaint_lang: c.complaint_lang };
    if (b.violation_type !== undefined) {
      if (!TYPES.includes(b.violation_type)) throw httpError(400, 'bad_type');
      stale ||= b.violation_type !== c.violation_type;
      next.violation_type = b.violation_type;
    }
    if (b.facts !== undefined) { next.facts = cleanFacts(b.facts); stale = true; }
    if (b.circumstances !== undefined) {
      next.circumstances = [...new Set((Array.isArray(b.circumstances) ? b.circumstances : []).map(String))]
        .filter((k) => BY_KEY[k]?.types.includes(next.violation_type));
      stale = true;
    }
    if (b.notes !== undefined) { next.notes = str(b.notes, 5000); stale = true; }
    if (b.applicant !== undefined) {
      next.applicant = {};
      for (const k of APPLICANT_KEYS) {
        const v = str(b.applicant?.[k], k === 'statement' ? 3000 : 300);
        if (v) next.applicant[k] = v;
      }
      if (next.applicant.iin && !/^\d{12}$/.test(next.applicant.iin)) throw httpError(400, 'bad_iin');
      if (next.applicant.recipient_type && !['official', 'court'].includes(next.applicant.recipient_type)) delete next.applicant.recipient_type;
    }
    if (b.complaint_lang !== undefined) next.complaint_lang = b.complaint_lang === 'ru' ? 'ru' : 'kk';
    const updated = await db.one(
      `UPDATE cases SET violation_type=$2,facts=$3,circumstances=$4,notes=$5,applicant=$6,complaint_lang=$7,
         status=CASE WHEN $8 THEN 'draft' ELSE status END, updated_at=now() WHERE id=$1 RETURNING *`,
      [c.id, next.violation_type, JSON.stringify(next.facts), JSON.stringify(next.circumstances), next.notes, JSON.stringify(next.applicant), next.complaint_lang, stale],
    );
    res.json(updated);
  }));

  app.delete('/api/cases/:id', auth.requireUser, wrap(async (req, res) => {
    const c = await ownCase(req);
    for (const f of await caseFiles(c.id)) storage.remove(f.storage_name);
    await db.q('DELETE FROM cases WHERE id=$1', [c.id]);
    res.json({ ok: true });
  }));

  // ---------- Файлдар ----------
  app.post('/api/cases/:id/files', auth.requireUser, upload.array('files', 10), wrap(async (req, res) => {
    const c = await ownCase(req);
    const kind = req.body.kind === 'evidence' ? 'evidence' : 'decree';
    if (!req.files?.length) throw httpError(400, 'no_files');
    const saved = [];
    for (const file of req.files) {
      const text = await extract.fileText(file.buffer, file.mimetype);
      const name = storage.save(file.buffer);
      const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8').slice(0, 200);
      saved.push(await db.one(
        `INSERT INTO case_files (case_id,kind,original_name,mime,size,storage_name,extracted_text) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [c.id, kind, originalName, file.mimetype, file.size, name, text],
      ));
    }
    await db.q(`UPDATE cases SET status='draft', updated_at=now() WHERE id=$1`, [c.id]);
    res.status(201).json(saved.map(publicFile));
  }));

  app.get('/api/cases/:id/files/:fid', auth.requireUser, wrap(async (req, res) => {
    const c = await ownCase(req);
    const f = await db.one('SELECT * FROM case_files WHERE id=$1 AND case_id=$2', [Number(req.params.fid) || 0, c.id]);
    if (!f) throw httpError(404, 'not_found');
    res.set('Content-Type', f.mime);
    res.set('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(f.original_name)}`);
    res.send(storage.load(f.storage_name));
  }));

  app.delete('/api/cases/:id/files/:fid', auth.requireUser, wrap(async (req, res) => {
    const c = await ownCase(req);
    const f = await db.one('DELETE FROM case_files WHERE id=$1 AND case_id=$2 RETURNING storage_name', [Number(req.params.fid) || 0, c.id]);
    if (!f) throw httpError(404, 'not_found');
    storage.remove(f.storage_name);
    await db.q(`UPDATE cases SET status='draft', updated_at=now() WHERE id=$1`, [c.id]);
    res.json({ ok: true });
  }));

  // ---------- Тану, талдау, шағым ----------
  app.post('/api/cases/:id/recognize', auth.requireUser, wrap(async (req, res) => {
    const c = await ownCase(req);
    const files = (await caseFiles(c.id)).filter((f) => f.kind === 'decree');
    const { facts, method } = await extract.recognize(files.map((f) => f.extracted_text));
    // Танылған деректер тек бос өрістерді толтырады; пайдаланушы бәрін тексеріп растайды
    const merged = { ...facts, ...c.facts };
    const updated = await db.one(
      `UPDATE cases SET extracted=$2, facts=$3, updated_at=now() WHERE id=$1 RETURNING *`,
      [c.id, JSON.stringify({ facts, method, at: new Date().toISOString() }), JSON.stringify(cleanFacts(merged))],
    );
    res.json({ recognized: facts, method, facts: updated.facts, has_text: files.some((f) => f.extracted_text?.trim()) });
  }));

  app.post('/api/cases/:id/analyze', auth.requireUser, wrap(async (req, res) => {
    const c = await ownCase(req);
    const files = await caseFiles(c.id);
    const lang = langOf(req);
    const analysis = await analyzeCase(c, files, lang);
    const updated = await db.one(
      `UPDATE cases SET analysis=$2, verdict=$3, reminded_at=CASE WHEN deadline IS DISTINCT FROM $4::date THEN NULL ELSE reminded_at END,
         deadline=$4, status='analyzed', updated_at=now() WHERE id=$1 RETURNING *`,
      [c.id, JSON.stringify(analysis), analysis.verdict, analysis.deadline?.deadline || null],
    );
    res.json({ ...updated, files: files.map(publicFile) });
  }));

  app.post('/api/cases/:id/pay', auth.requireUser, wrap(async (req, res) => {
    const c = await ownCase(req);
    if (c.paid) return res.json({ status: 'paid' });
    if (c.status === 'draft' || !c.analysis) throw httpError(409, 'analyze_first');
    if (c.verdict === 'no_grounds') throw httpError(409, 'no_grounds');
    const tariff = await db.one(`SELECT * FROM tariffs WHERE code='complaint' AND active`);
    if (!tariff) throw httpError(503, 'tariff_unavailable');
    res.json(await payments.createPayment({ caseId: c.id, userId: req.user.id, tariff, phone: req.user.phone, lang: langOf(req) }));
  }));

  app.get('/api/cases/:id/complaint', auth.requireUser, wrap(async (req, res) => {
    const c = await ownCase(req);
    if (c.status === 'draft' || !c.analysis) throw httpError(409, 'analyze_first');
    if (c.verdict === 'no_grounds') throw httpError(409, 'no_grounds');
    const format = ['docx', 'pdf', 'json'].includes(req.query.format) ? req.query.format : 'json';
    const tariff = await db.one(`SELECT price FROM tariffs WHERE code='complaint'`);
    if (format !== 'json' && !c.paid && (tariff?.price || 0) > 0) throw httpError(402, 'payment_required');
    const files = await caseFiles(c.id);
    const lang = c.complaint_lang;
    // Шағым тілі талдау тілінен өзгеше болса, мәтіндер сол тілде болуы үшін талдауды қайталаймыз
    let analysis = c.analysis;
    if (analysis.lang !== lang) {
      analysis = await analyzeCase(c, files, lang);
      await db.q('UPDATE cases SET analysis=$2 WHERE id=$1', [c.id, JSON.stringify(analysis)]);
    }
    const complaint = documents.buildComplaint({ caseRow: c, analysis, files, lang });
    const text = documents.complaintToText(complaint);
    await db.q(`UPDATE cases SET complaint_text=$2, status='complaint_ready', updated_at=now() WHERE id=$1`, [c.id, text]);
    if (format === 'json') return res.json({ complaint, text, paid: c.paid, price: tariff?.price || 0 });
    const fname = `${lang === 'ru' ? 'zhaloba' : 'shagym'}-${c.id}.${format}`;
    res.set('Content-Disposition', `attachment; filename="${fname}"`);
    if (format === 'docx') {
      res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      return res.send(await documents.toDocx(complaint));
    }
    res.set('Content-Type', 'application/pdf');
    res.send(await documents.toPdf(complaint));
  }));

  // Freedom Pay нәтиже хабарламасы (қолтаңбасы тексеріледі)
  app.post(payments.FP_RESULT_PATH, express.urlencoded({ extended: false, limit: '64kb' }), wrap(async (req, res) => {
    const r = await payments.handleFreedomResult({ ...req.body });
    res.status(r.status || 200).type('application/xml').send(r.xml);
  }));

  // ---------- Әкімші панелі ----------
  const admin = express.Router();
  admin.use(auth.requireAdmin);

  admin.get('/stats', wrap(async (_req, res) => {
    const [users, cases, verdicts, revenue, byType] = await Promise.all([
      db.one(`SELECT count(*)::int AS total, count(*) FILTER (WHERE created_at > now()-interval '30 days')::int AS month FROM users WHERE role='user'`),
      db.one(`SELECT count(*)::int AS total, count(*) FILTER (WHERE status='complaint_ready')::int AS complaints FROM cases`),
      db.all(`SELECT COALESCE(verdict,'pending') AS verdict, count(*)::int AS n FROM cases GROUP BY 1`),
      db.one(`SELECT COALESCE(sum(amount),0)::int AS total, count(*)::int AS n FROM payments WHERE status='paid'`),
      db.all(`SELECT violation_type, count(*)::int AS n FROM cases GROUP BY 1`),
    ]);
    const laws = await db.one(`SELECT count(*)::int AS total, count(*) FILTER (WHERE verified)::int AS verified FROM law_articles`);
    res.json({ users, cases, verdicts, revenue, byType, laws, ai_enabled: ai.enabled(), payment_mode: config.paymentMode });
  }));

  admin.get('/users', wrap(async (req, res) => {
    const term = `%${str(req.query.q, 50).replace(/\D/g, '') || str(req.query.q, 50)}%`;
    res.json(await db.all(
      `SELECT u.id,u.phone,u.full_name,u.role,u.blocked,u.created_at,
              (SELECT count(*)::int FROM cases c WHERE c.user_id=u.id) AS cases,
              (SELECT COALESCE(sum(amount),0)::int FROM payments p WHERE p.user_id=u.id AND p.status='paid') AS paid
       FROM users u WHERE ($1='%%' OR u.phone LIKE $1 OR u.full_name ILIKE $1) ORDER BY u.created_at DESC LIMIT 200`,
      [term],
    ));
  }));

  admin.patch('/users/:id', wrap(async (req, res) => {
    const id = Number(req.params.id);
    if (id === req.user.id) throw httpError(400, 'cannot_change_self');
    const u = await db.one(
      `UPDATE users SET blocked=COALESCE($2,blocked), role=COALESCE($3,role) WHERE id=$1 RETURNING id,phone,full_name,role,blocked`,
      [id, typeof req.body.blocked === 'boolean' ? req.body.blocked : null, ['user', 'admin'].includes(req.body.role) ? req.body.role : null],
    );
    if (!u) throw httpError(404, 'not_found');
    if (u.blocked) await db.q('DELETE FROM sessions WHERE user_id=$1', [u.id]);
    res.json(u);
  }));

  admin.get('/cases', wrap(async (_req, res) => {
    res.json(await db.all(
      `SELECT c.id,c.violation_type,c.status,c.verdict,c.deadline,c.paid,c.created_at,u.phone,u.full_name,
              c.facts->>'article' AS article, c.facts->>'decree_number' AS decree_number
       FROM cases c JOIN users u ON u.id=c.user_id ORDER BY c.created_at DESC LIMIT 300`,
    ));
  }));

  admin.get('/tariffs', wrap(async (_req, res) => res.json(await db.all('SELECT * FROM tariffs ORDER BY sort'))));
  admin.patch('/tariffs/:code', wrap(async (req, res) => {
    const b = req.body;
    const price = b.price !== undefined ? Math.max(0, Math.round(Number(b.price) || 0)) : null;
    const t = await db.one(
      `UPDATE tariffs SET price=COALESCE($2,price), active=COALESCE($3,active), name_kk=COALESCE($4,name_kk), name_ru=COALESCE($5,name_ru),
         desc_kk=COALESCE($6,desc_kk), desc_ru=COALESCE($7,desc_ru) WHERE code=$1 RETURNING *`,
      [req.params.code, price, typeof b.active === 'boolean' ? b.active : null, b.name_kk ? str(b.name_kk) : null, b.name_ru ? str(b.name_ru) : null,
        b.desc_kk !== undefined ? str(b.desc_kk) : null, b.desc_ru !== undefined ? str(b.desc_ru) : null],
    );
    if (!t) throw httpError(404, 'not_found');
    res.json(t);
  }));

  const LAW_FIELDS = ['ref_key', 'source', 'article', 'part', 'title_kk', 'title_ru', 'summary_kk', 'summary_ru', 'source_url', 'edition_date', 'effective_from', 'effective_to', 'verified', 'tags'];
  const lawValues = (b) => LAW_FIELDS.map((k) => {
    if (k === 'verified') return Boolean(b.verified);
    if (k === 'tags') return Array.isArray(b.tags) ? b.tags.map((t) => str(t, 30)).filter(Boolean) : str(b.tags).split(',').map((t) => t.trim()).filter(Boolean);
    if (['edition_date', 'effective_from', 'effective_to', 'article', 'part'].includes(k)) return str(b[k]) || null;
    return str(b[k], k.startsWith('summary') ? 3000 : 500);
  });
  const checkLaw = (b) => {
    if (!/^[a-z0-9-]{2,60}$/.test(str(b.ref_key))) throw httpError(400, 'bad_ref_key');
    if (!['KoAP', 'PDD', 'NP_VS', 'OTHER'].includes(b.source)) throw httpError(400, 'bad_source');
    if (!str(b.title_kk) || !str(b.title_ru)) throw httpError(400, 'title_required');
    if (b.source_url && !/^https:\/\//.test(b.source_url)) throw httpError(400, 'bad_url');
  };

  admin.get('/laws/checklist.docx', wrap(async (_req, res) => {
    const laws = await db.all('SELECT * FROM law_articles ORDER BY source, ref_key');
    res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.set('Content-Disposition', 'attachment; filename="qorgau-zannama-tekseru.docx"');
    res.send(await buildChecklist(laws, { appealDays: config.appealDays }));
  }));
  admin.get('/laws', wrap(async (_req, res) => res.json(await db.all('SELECT * FROM law_articles ORDER BY source, ref_key'))));
  admin.post('/laws', wrap(async (req, res) => {
    checkLaw(req.body);
    const cols = LAW_FIELDS.join(',');
    const ph = LAW_FIELDS.map((_, i) => `$${i + 1}`).join(',');
    res.status(201).json(await db.one(`INSERT INTO law_articles (${cols}) VALUES (${ph}) RETURNING *`, lawValues(req.body)));
  }));
  admin.put('/laws/:id', wrap(async (req, res) => {
    checkLaw(req.body);
    const set = LAW_FIELDS.map((k, i) => `${k}=$${i + 2}`).join(',');
    const row = await db.one(`UPDATE law_articles SET ${set}, updated_at=now() WHERE id=$1 RETURNING *`, [Number(req.params.id), ...lawValues(req.body)]);
    if (!row) throw httpError(404, 'not_found');
    res.json(row);
  }));
  admin.delete('/laws/:id', wrap(async (req, res) => {
    await db.q('DELETE FROM law_articles WHERE id=$1', [Number(req.params.id)]);
    res.json({ ok: true });
  }));

  const CC_FIELDS = ['court', 'case_number', 'decision_date', 'article', 'violation_type', 'outcome', 'summary_kk', 'summary_ru', 'source_url', 'verified'];
  const ccValues = (b) => CC_FIELDS.map((k) => {
    if (k === 'verified') return Boolean(b.verified);
    if (k === 'outcome') return ['cancelled', 'upheld', 'changed'].includes(b.outcome) ? b.outcome : 'cancelled';
    if (k === 'violation_type') return TYPES.includes(b.violation_type) ? b.violation_type : null;
    if (['decision_date', 'article'].includes(k)) return str(b[k]) || null;
    return str(b[k], k.startsWith('summary') ? 3000 : 500);
  });
  const checkCC = (b) => {
    if (!str(b.court) || !str(b.case_number)) throw httpError(400, 'court_and_number_required');
    if (!/^https:\/\//.test(str(b.source_url))) throw httpError(400, 'source_url_required');
  };
  admin.get('/court-cases', wrap(async (_req, res) => res.json(await db.all('SELECT * FROM court_cases ORDER BY decision_date DESC NULLS LAST, id DESC'))));
  admin.post('/court-cases', wrap(async (req, res) => {
    checkCC(req.body);
    const ph = CC_FIELDS.map((_, i) => `$${i + 1}`).join(',');
    res.status(201).json(await db.one(`INSERT INTO court_cases (${CC_FIELDS.join(',')}) VALUES (${ph}) RETURNING *`, ccValues(req.body)));
  }));
  admin.put('/court-cases/:id', wrap(async (req, res) => {
    checkCC(req.body);
    const set = CC_FIELDS.map((k, i) => `${k}=$${i + 2}`).join(',');
    const row = await db.one(`UPDATE court_cases SET ${set} WHERE id=$1 RETURNING *`, [Number(req.params.id), ...ccValues(req.body)]);
    if (!row) throw httpError(404, 'not_found');
    res.json(row);
  }));
  admin.delete('/court-cases/:id', wrap(async (req, res) => {
    await db.q('DELETE FROM court_cases WHERE id=$1', [Number(req.params.id)]);
    res.json({ ok: true });
  }));

  app.use('/api/admin', admin);

  app.use('/api', (_req, res) => res.status(404).json({ error: 'not_found' }));

  // ---------- Сайт ----------
  const pub = path.join(__dirname, '..', '..', 'public');
  app.use(express.static(pub, { extensions: ['html'] }));

  app.use((err, _req, res, _next) => {
    if (err instanceof multer.MulterError) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'file_too_large' : 'upload_error' });
    const status = err.status || 500;
    if (status >= 500) console.error('[qorgau]', err);
    res.status(status).json({ error: status >= 500 && !err.status ? 'server_error' : err.message });
  });

  return app;
}

module.exports = { createApp };
