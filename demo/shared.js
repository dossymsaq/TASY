// Ортақ база: бүкіл дерекқордың сығылған көшірмесі артефакт қоймасындағы бір құжатта тұрады.
// Өзгеріс енгізетін сұраныс кезекпен орындалады: құлып алу → соңғы нұсқаны оқу → орындау → жазу.
const ME = Math.random().toString(36).slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let state, lock, version = 0, tail = Promise.resolve();
const tell = (mode, text) => window.dispatchEvent(new CustomEvent('tasy-shared', { detail: { mode, text } }));

const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const pack = async (bytes) => {
  const z = await pipe(bytes, new CompressionStream('gzip'));
  let s = '';
  for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192));
  return btoa(s);
};
const unpack = (s) => pipe(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), new DecompressionStream('gzip'));

// Кіру белгілері (token) ортақ базаға түспейді, тек осы құрылғыда сақталады
const SESSIONS = 'tasy_sessions';
const sessions = () => load('./db').db.prepare('SELECT token, user_id FROM sessions').all();
const putSessions = (list) => { for (const s of list) load('./db').db.prepare('INSERT OR IGNORE INTO sessions (token, user_id) SELECT ?, id FROM users WHERE id = ?').run(s.token, s.user_id); };
const keepSessions = () => { try { localStorage.setItem(SESSIONS, JSON.stringify(sessions())); } catch {} };

async function apply(doc) {
  const bytes = await unpack(doc.z);
  const mine = sessions(), old = sql;
  sql = new SQL.Database(bytes);
  sql.exec('PRAGMA foreign_keys = ON');
  old.close();
  putSessions(mine);
  version = doc.v;
}
async function commit() {
  const mine = sessions();
  sql.exec('DELETE FROM sessions');
  const bytes = sql.export();
  sql.exec('PRAGMA foreign_keys = ON');
  putSessions(mine);
  const doc = { v: version + 1, z: await pack(bytes) };
  await state.set(doc);
  version = doc.v;
}
// Қойма растаған нұсқаны ғана қолданамыз, браузердегі ескі көшірмені емес
async function latest() {
  for (let i = 0; i < 4; i++) {
    const snap = await state.get();
    if (!snap.metadata?.fromCache) return snap;
    await wait(400);
  }
  throw new Error('offline');
}
async function take() {
  for (let i = 0; i < 25; i++) {
    if ((await lock.acquire({ holder: ME, ttlMs: 8000 })).acquired) return;
    await wait(250 + Math.random() * 350);
  }
  throw new Error('busy');
}
const inQueue = (fn) => {
  const run = tail.then(async () => {
    await take();
    try { return await fn(); }
    finally { lock.acquire({ holder: ME, ttlMs: 1000 }).catch(() => {}); } // құлып бір секундтан кейін босайды
  });
  tail = run.catch(() => {});
  return run;
};
const message = (e) => (e.message === 'busy' ? 'Қазір басқа адам сақтап жатыр, қайталап көріңіз'
  : e.code === 'invalid_argument' ? 'Сізге бұл сынақта тек көруге рұқсат берілген'
  : e.code === 'quota_exceeded' ? 'Сынақ базасы толды, «Басынан бастау» түймесін басыңыз'
  : 'Ортақ базамен байланыс жоқ, қайталап көріңіз');

async function sharedFetch(method, url, body, token) {
  const reply = (r) => ({ ok: r.status < 400, status: r.status, json: async () => r.data });
  if (method === 'GET') { await tail; return reply(await call(method, url, body, token)); }
  // Кіру мен шығу ортақ деректі өзгертпейді
  if (/^\/auth\/log(in|out)$/.test(url)) { const r = await call(method, url, body, token); keepSessions(); return reply(r); }
  if (!state) { const r = await call(method, url, body, token); keepSessions(); return reply(r); }
  try {
    return reply(await inQueue(async () => {
      const snap = await latest();
      if (snap.exists && snap.data().v !== version) await apply(snap.data());
      const r = await call(method, url, body, token);
      if (r.status < 400) {
        try { await commit(); keepSessions(); }
        catch (e) { if (snap.exists) await apply(snap.data()); throw e; }
      }
      return r;
    }));
  } catch (e) { return reply({ status: 503, data: { error: message(e) } }); }
}

async function reseed() {
  const { db } = load('./db');
  db.exec('PRAGMA foreign_keys = OFF');
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all();
  // Демо пайдаланушылар (алғашқы бесеуі) қалады, қалғаны жаңадан толтырылады
  for (const { name } of tables) if (name !== 'users') db.exec(`DELETE FROM ${name}`);
  db.exec("DELETE FROM users WHERE id > 5; UPDATE users SET active = 1; DELETE FROM sqlite_sequence WHERE name != 'users'; PRAGMA foreign_keys = ON");
  await seedData();
}
async function startShared() {
  app = load('./index');
  try {
    const use = window.claude?.use;
    const store = use && await Promise.race([use('db'), wait(20000)]);
    if (!store) throw new Error('no store');
    state = store.doc('shared/almaty'); lock = store.doc('shared/almaty-lock');
    const snap = await latest();
    if (snap.exists) await apply(snap.data());
    else await inQueue(async () => { // база бос: алғаш ашқан адам үлгі деректі бір рет толтырады
      const again = await latest();
      if (again.exists) return apply(again.data());
      await reseed();
      return commit();
    });
    state.onSnapshot((s) => {
      if (!s.exists || s.metadata?.fromCache) return;
      const doc = s.data();
      // Өз жазбамыз аяқталғанша күтеміз, содан кейін жаңасы болса ғана қабылдаймыз
      tail = tail.then(() => (doc.v > version ? apply(doc) : null)).catch(() => {});
    }, () => tell('off', 'Ортақ базамен байланыс үзілді, бетті жаңартыңыз'));
    tell('on', 'Ортақ база қосулы');
  } catch (e) {
    state = null;
    if (!load('./db').db.prepare('SELECT 1 FROM orders').get()) await reseed();
    tell('off', 'Ортақ база қосылмады: өзгеріс сақталмайды');
  }
  try { putSessions(JSON.parse(localStorage.getItem(SESSIONS)) || []); } catch {}
}
window.sharedReset = () => inQueue(async () => {
  const snap = await latest();
  if (snap.exists) await apply(snap.data());
  await reseed(); await commit();
}).then(() => '', message);
