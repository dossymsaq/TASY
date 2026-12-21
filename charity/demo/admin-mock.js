/* Басшы кабинетінің ДЕМО нұсқасы: серверсіз, ойдан жасалған деректермен.
   build-admin-demo.js осы файлды admin.html ішіне қосады. Нағыз сайтта қолданылмайды. */
(() => {
  const now = Date.now(), day = 86400000, rnd = a => a[Math.floor(Math.random() * a.length)];
  const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const code = () => { let s = ''; for (let i = 0; i < 8; i++) s += rnd(ABC); return s.slice(0, 4) + '-' + s.slice(4); };
  const names = ['Айгерім Бекова', 'Нұрлан Сапаров', 'Әсел Қайратқызы', 'Ерлан Төлеуов', 'Дана Маратқызы', 'Бауыржан Жұмабаев', '', 'Жалғас Серікұлы', 'Мөлдір Аманова', 'Тимур Әлиев', ''];
  const amts = [500, 1000, 2000, 2000, 5000, 5000, 10000, 20000, 50000];
  let nid = 1;
  const don = (at, amount, name, status = 'paid') => ({ id: 'd' + nid++, name: name ?? rnd(names), amount: amount || rnd(amts), method: 'kaspi', status, code: code(), at });
  const D = [];
  for (let i = 0; i < 90; i++) D.push(don(now - Math.random() * 30 * day));
  D.push(don(now - 25 * day, 20000000, 'ЖШС «Алтын Құрылыс»'), don(now - 12 * day, 10000000, 'Серік Нұрланов'), don(now - 3 * day, 3500000, 'Ерболат Қасымов'));
  for (let i = 0; i < 6; i++) D.push(don(now - Math.random() * 5 * 3600000));
  D.push(don(now - 40 * 60000, 5000, 'Ақбота Сейітқызы', 'pending'), don(now - 12 * 60000, 20000, 'Жалғас Серікұлы', 'pending'), don(now - 2 * day, 2000, '', 'failed'));
  D.sort((a, b) => b.at - a.at);
  let qid = 1;
  const fam = (position, name, family, city, story, need, price, status = 'waiting', housed_at = null, created_at = now - 100 * day) => ({ id: qid++, position, name, family, city, story, need, price, status, housed_at, created_at });
  const Q = [
    fam(1, 'Айгүл Бекова', 'Ана және 4 бала', 'Астана', 'Жолдасынан айырылған, жалдамалы пәтерде тұрады, ақысын төлеуге шамасы жетпейді.', '2 бөлмелі пәтер', 18500000),
    fam(2, 'Нұргүл Сейітова', 'Ана және 3 бала', 'Қарағанды', 'Баласы мүгедек, тұрақты жұмысқа шыға алмайды.', '2 бөлмелі пәтер', 14000000),
    fam(3, 'Ерлан Жақыпов', 'Ата-ана және 5 бала', 'Шымкент', 'Үйі өрттен жанып кеткен, туыстарында уақытша тұрып жатыр.', '3 бөлмелі үй', 21000000),
    fam(4, 'Гүлмира Әбенова', 'Әже және 2 немере', 'Түркістан', 'Ата-анасыз қалған немерелерін жалғыз өзі бағып отыр.', '1 бөлмелі пәтер', 9500000),
    fam(5, 'Самат Оразов', 'Ата-ана және 3 бала', 'Павлодар', 'Апатты жағдайдағы баракта тұрады, қыста жылу жоқ.', '2 бөлмелі пәтер', 13000000),
    fam(0, 'Мадина Құсайынова', 'Ана және 3 бала', 'Астана', 'Жалдамалы пәтерден шығарылған еді.', '2 бөлмелі пәтер', 17000000, 'housed', now - 20 * day, now - 300 * day),
  ];
  let uid = 1;
  const U = [{ id: uid++, login: 'demo', name: 'Қор басшысы', pass: 'demo12345', created_at: now - 40 * day },
             { id: uid++, login: 'aigerim', name: 'Айгерім Бекова', pass: 'x'.repeat(12), created_at: now - 10 * day }];
  let me = null;

  const waiting = () => Q.filter(f => f.status === 'waiting').sort((a, b) => a.position - b.position);
  const renumber = () => waiting().forEach((f, i) => f.position = i + 1);
  function stats() {
    const paid = D.filter(d => d.status === 'paid'), total = paid.reduce((s, d) => s + d.amount, 0);
    const t0 = new Date(); t0.setHours(0, 0, 0, 0);
    const spent = Q.filter(f => f.status === 'housed').reduce((s, f) => s + f.price, 0), w = waiting();
    return { total, today: paid.filter(d => d.at >= t0).reduce((s, d) => s + d.amount, 0), count: paid.length,
      balance: Math.max(0, total - spent), nextPrice: w[0] ? w[0].price : 0, waiting: w.length, housed: Q.length - w.length };
  }
  const R = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  const listQ = () => [...waiting(), ...Q.filter(f => f.status === 'housed').sort((a, b) => b.housed_at - a.housed_at)];
  const FQ = ['name', 'family', 'city', 'story', 'need', 'price'];
  const readQ = b => Object.fromEntries(FQ.map(k => [k, k === 'price' ? Math.max(0, Math.round(+b.price || 0)) : String(b[k] || '').trim().slice(0, 400)]));

  async function handle(path, opt) {
    const u = new URL(path, location.href), p = u.pathname, M = (opt.method || 'GET').toUpperCase();
    const b = opt.body ? JSON.parse(opt.body) : {};
    if (p.endsWith('/api/admin/login')) {
      const a = U.find(x => x.login.toLowerCase() === String(b.login || '').toLowerCase());
      if (!a || a.pass !== b.password) return R(401, { error: 'Логин немесе құпиясөз қате' });
      me = a; return R(200, { ok: true });
    }
    if (p.endsWith('/api/admin/logout')) { me = null; return R(200, { ok: true }); }
    if (!me) return R(401, { error: 'Кіру қажет' });
    if (p.endsWith('/api/admin/me')) return R(200, { id: me.id, login: me.login, name: me.name });
    if (p.endsWith('/api/admin/donations')) {
      const q = (u.searchParams.get('q') || '').toLowerCase(), qc = q.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const st = u.searchParams.get('status');
      const rows = D.filter(d => (!st || d.status === st) && (!q || d.name.toLowerCase().includes(q) || String(d.amount).includes(q) || (qc && d.code.replace('-', '').includes(qc)))).slice(0, 500);
      const pend = D.filter(d => d.status === 'pending');
      return R(200, { ...stats(), pendingCount: pend.length, pendingSum: pend.reduce((a, d) => a + d.amount, 0), rows });
    }
    let dm = /\/api\/admin\/donations\/([\w-]+)\/(paid|failed|pending)$/.exec(p);
    if (dm) {
      const d = D.find(x => x.id === dm[1]); if (!d) return R(404, { error: 'Табылмады' });
      d.status = dm[2]; return R(200, { ok: true });
    }
    if (p.endsWith('/api/admin/password')) {
      if (b.old !== me.pass) return R(400, { error: 'Қазіргі құпиясөз қате' });
      if (String(b.password || '').length < 10) return R(400, { error: 'Құпиясөз кемінде 10 таңбадан тұруы керек' });
      me.pass = b.password; return R(200, { ok: true });
    }
    if (p.endsWith('/api/admin/users') && M === 'GET') return R(200, { me: me.id, users: U.map(({ pass, ...x }) => x) });
    if (p.endsWith('/api/admin/users') && M === 'POST') {
      const login = String(b.login || '').trim();
      if (!/^[a-z0-9._-]{3,32}$/i.test(login)) return R(400, { error: 'Логин: 3–32 латын әрпі, сан, нүкте, сызықша' });
      if (String(b.password || '').length < 10) return R(400, { error: 'Құпиясөз кемінде 10 таңбадан тұруы керек' });
      if (U.some(x => x.login.toLowerCase() === login.toLowerCase())) return R(400, { error: 'Мұндай логин бар' });
      U.push({ id: uid++, login, name: String(b.name || '').trim(), pass: b.password, created_at: Date.now() }); return R(200, { ok: true });
    }
    let m = /\/api\/admin\/users\/(\d+)$/.exec(p);
    if (m && M === 'DELETE') {
      if (+m[1] === me.id) return R(400, { error: 'Өзіңізді өшіре алмайсыз' });
      const i = U.findIndex(x => x.id === +m[1]); if (i >= 0) U.splice(i, 1); return R(200, { ok: true });
    }
    if (p.endsWith('/api/admin/queue') && M === 'GET') return R(200, { queue: listQ(), stats: stats() });
    if (p.endsWith('/api/admin/queue') && M === 'POST') {
      const o = readQ(b); if (!o.name) return R(400, { error: 'Аты-жөнін жазыңыз' });
      Q.push({ id: qid++, position: waiting().length + 1, ...o, status: 'waiting', housed_at: null, created_at: Date.now() });
      return R(200, { ok: true });
    }
    m = /\/api\/admin\/queue\/(\d+)(?:\/(move|housed|waiting))?$/.exec(p);
    if (m) {
      const f = Q.find(x => x.id === +m[1]); if (!f) return R(404, { error: 'Табылмады' });
      if (!m[2] && M === 'PUT') Object.assign(f, readQ(b));
      else if (!m[2] && M === 'DELETE') { Q.splice(Q.indexOf(f), 1); renumber(); }
      else if (m[2] === 'move') {
        const w = waiting(), i = w.indexOf(f), j = b.dir === 'up' ? i - 1 : i + 1;
        if (w[j]) [f.position, w[j].position] = [w[j].position, f.position];
      } else if (m[2] === 'housed') { f.status = 'housed'; f.housed_at = Date.now(); f.position = 0; renumber(); }
      else if (m[2] === 'waiting') { f.status = 'waiting'; f.housed_at = null; f.position = waiting().length + 1; }
      return R(200, { ok: true });
    }
    return R(404, { error: 'Табылмады' });
  }
  window.fetch = (path, opt = {}) => new Promise(ok => setTimeout(() => ok(handle(String(path), opt)), 120));

  // жаңа садақалар келіп тұрады
  const listeners = [];
  window.EventSource = class { addEventListener(t, fn) { if (t === 'donation') listeners.push(fn); } close() {} };
  (function tick() {
    setTimeout(() => { D.unshift(don(Date.now(), 0, undefined, Math.random() < .3 ? 'pending' : 'paid')); listeners.forEach(fn => fn({ data: '{}' })); tick(); }, 6000 + Math.random() * 6000);
  })();
  // кейбір көрсету терезелерінде confirm() бұғатталады, демода әрекетті бірден орындаймыз
  window.confirm = () => true;
  // көрсету терезесі файл жүктеуге рұқсат бермейді: CSV орнына түсініктеме шығарамыз
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('#csv'); if (!b) return;
    e.stopImmediatePropagation(); e.preventDefault();
    const n = document.createElement('p'); n.className = 'warn';
    n.textContent = 'Демода файл жүктелмейді. Нағыз кабинетте бұл батырма садақалар тізімін Excel-де ашылатын CSV файл етіп жүктейді.';
    b.closest('.bar').after(n); setTimeout(() => n.remove(), 6000);
  }, true);
})();
