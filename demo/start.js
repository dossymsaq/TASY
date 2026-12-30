// Запуск сервера в браузере и учебные данные
let SQL, app;
async function call(method, url, body, token) {
  const [path, query] = ('/api' + url).split('?');
  const headers = { authorization: token ? 'Bearer ' + token : '' };
  const req = { method, path, body: body && JSON.parse(JSON.stringify(body)), query: Object.fromEntries(new URLSearchParams(query)), params: {}, ip: 'demo', get: (h) => headers[h.toLowerCase()] };
  const res = { code: 200, data: {}, done: false, set() { return res; }, status(c) { res.code = c; return res; }, json(d) { res.data = JSON.parse(JSON.stringify(d)); res.done = true; }, sendStatus(c) { res.code = c; res.done = true; }, sendFile() { res.done = true; } };
  try { await app(req, res); } catch (e) { app.onError(e, req, res); }
  return { status: res.code, data: res.data };
}
async function seedData() {
  const { db } = load('./db'), cfg = load('./config');
  const run = (q, ...a) => db.prepare(q).run(...a);
  const login = async (phone, password) => (await call('POST', '/auth/login', { phone, password })).data.token;
  const admin = await login('77000000001', 'admin123'), courier = await login('77000000003', 'courier123'), dana = await login('77000000004', 'seller123'), client = await login('77000000005', 'client123');
  const streets = [['Төле би көшесі, 187', 'Алмалы'], ['Сәтбаев көшесі, 30', 'Бостандық'], ['Достық даңғылы, 89', 'Медеу'], ['Жандосов көшесі, 98', 'Әуезов'], ['Сүйінбай даңғылы, 211', 'Жетісу']];
  const items = ['Гүл шоғы', 'Көйлек', 'Кітап', 'Косметика', 'Құжат'], buyers = ['Әсел', 'Ержан', 'Мөлдір', 'Санжар', 'Айша'];
  const order = async (token, i) => (await call('POST', '/seller/orders', { buyer_name: buyers[i % 5], buyer_phone: i % 5 ? '7700000002' + (i % 5) : '77000000005', address: streets[(i * 2) % 5][0], district: streets[(i * 2) % 5][1], item_desc: items[(i * 3) % 5], weight_kg: [0.5, 1, 1.5, 2][i % 4] }, token)).data.order;
  const deliver = async (o) => {
    await call('POST', `/courier/orders/${o.id}/take`, {}, courier);
    await call('POST', `/courier/orders/${o.id}/pickup`, { cash_received: true }, courier);
    const code = db.prepare('SELECT confirm_code c FROM orders WHERE id = ?').get(o.id).c;
    await call('POST', `/courier/orders/${o.id}/deliver`, { confirm_code: code, cash_received: true }, courier);
  };
  const back = (o, days) => {
    const t = `-${Math.round(days * 1440)} minutes`;
    run("UPDATE orders SET created_at=datetime('now',?), updated_at=datetime('now',?), delivered_at=CASE WHEN status='delivered' THEN datetime('now',?) END WHERE id=?", t, t, t, o.id);
    run("UPDATE payments SET created_at=datetime('now',?) WHERE order_id=?", t, o.id);
    run("UPDATE order_events SET created_at=datetime('now',?) WHERE order_id=?", t, o.id);
  };
  // Магазины: [имя, магазин, источник, заказов, дней с последнего заказа, дней в базе]
  const shops = [['Мадина', 'Madina Store', 'instagram', 14, 1, 82], ['Аружан', 'Aru Beauty', 'tiktok', 10, 3, 64], ['Олег', 'Teplo Knit', 'whatsapp', 6, 19, 75], ['Нұрлан', 'Qazaq Gifts', 'instagram', 0, 0, 9], ['Ирина', 'Book Nook', 'site', 0, 0, 2], ['Сәуле', 'Silk Way', 'instagram', 0, 0, 1]];
  for (const [i, [name, shop_name, source, n, last, age]] of shops.entries()) {
    const phone = '7700000001' + i;
    await call('POST', '/leads', { name, phone, shop_name, source, comment: 'Күніне бірнеше тапсырыс' });
    if (i < 4) {
      const { token } = (await call('POST', '/auth/register', { role: 'seller', name, phone, password: 'demo123', shop_name, pickup_address: 'Достық даңғылы, ' + (5 + i) })).data;
      for (let k = 0; k < n; k++) {
        const o = await order(token, k + i);
        if (k % 7 === 5) await call('POST', `/admin/orders/${o.id}/cancel`, { reason: 'сатып алушы бас тартты' }, admin); else await deliver(o);
        back(o, last + k * ((age - last) / (n + 1)) + 0.1);
      }
    }
    const c = db.prepare('SELECT id FROM crm_contacts WHERE phone = ?').get(phone).id;
    if (i === 4) await call('PATCH', '/crm/contacts/' + c, { stage: 'talks' }, admin);
    if (i !== 5) for (const t of db.prepare('SELECT id FROM crm_tasks WHERE contact_id = ?').all(c)) await call('POST', `/crm/tasks/${t.id}/done`, {}, admin);
    run("UPDATE crm_contacts SET created_at=datetime('now',?) WHERE id=?", `-${age} days`, c);
    run("UPDATE crm_events SET created_at=datetime('now',?) WHERE contact_id=?", `-${age} days`, c);
  }
  const day = (n) => new Date(Date.now() + (cfg.UTC_OFFSET_HOURS + n * 24) * 3600e3).toISOString().slice(0, 10);
  const teplo = db.prepare("SELECT id FROM crm_contacts WHERE shop_name = 'Teplo Knit'").get().id;
  await call('POST', `/crm/contacts/${teplo}/tasks`, { title: 'Неге тапсырыс бермей жүргенін сұрау', due_at: day(-1) + 'T11:00' }, admin);
  // Заказы демо-продавца в разных состояниях, все для демо-покупателя
  for (const d of [12, 8, 4]) { const o = await order(dana, 0); await deliver(o); back(o, d); }
  const way = await order(dana, 5), taken = await order(dana, 10);
  for (const o of [way, taken]) await call('POST', `/courier/orders/${o.id}/take`, {}, courier);
  await call('POST', `/courier/orders/${way.id}/pickup`, { cash_received: true }, courier);
  await order(dana, 15); await order(dana, 1);
  run("UPDATE orders SET code='K7QX2M9A' WHERE id=?", way.id); // код из подсказки на главной
  await call('POST', '/tickets', { subject: 'Курьер қашан келеді?', message: 'Бүгін кешке үйде боламын, 19:00-ге дейін жеткізе аласыздар ма?', order_code: 'K7QX2M9A' }, client);
  run('DELETE FROM sessions');
}
const ready = (async () => {
  SQL = await initSqlJs();
  if (window.TASY_SHARED) return startShared();
  let fresh; try { fresh = !localStorage.getItem(DB_KEY); } catch { fresh = true; }
  try { app = load('./index'); }
  catch (e) { // сохранённая копия повреждена: начинаем заново
    if (fresh) throw e;
    localStorage.removeItem(DB_KEY); for (const k in cache) delete cache[k];
    fresh = true; app = load('./index');
  }
  if (fresh) { await seedData(); saveDb(); }
})();
window.demoFetch = async (url, { method, body, headers }) => {
  await ready;
  if (window.TASY_SHARED) return sharedFetch(method, url, body && JSON.parse(body), (headers.Authorization || '').replace('Bearer ', ''));
  const r = await call(method, url, body && JSON.parse(body), (headers.Authorization || '').replace('Bearer ', ''));
  if (method !== 'GET') saveDb();
  return { ok: r.status < 400, status: r.status, json: async () => r.data };
};
window.demoReset = () => { try { localStorage.removeItem(DB_KEY); localStorage.removeItem('jt_token'); } catch {} location.href = 'index.html'; };
