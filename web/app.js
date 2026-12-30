// Личные кабинеты: продавец, покупатель, курьер, администратор, поддержка
const { api, esc, money, phone, date, badge, toast, timeline, store } = J;
const $view = document.getElementById('view');
const $tabs = document.getElementById('tabs');
const $dlg = document.getElementById('dlg');
const $dlgBody = document.getElementById('dlgBody');
const S = { user: null, cfg: null, tab: null };

const ROLE_NAMES = { seller: 'Сатушы', client: 'Сатып алушы', courier: 'Курьер', admin: 'Әкімші', support: 'Қолдау' };
const TABS = {
  seller: [['new', 'Жаңа тапсырыс'], ['orders', 'Тапсырыстарым'], ['support', 'Қолдау'], ['profile', 'Профиль']],
  client: [['orders', 'Сәлемдемелерім'], ['support', 'Қолдау'], ['profile', 'Профиль']],
  courier: [['available', 'Бос'], ['mine', 'Жеткізулерім'], ['done', 'Тарих'], ['support', 'Қолдау'], ['profile', 'Профиль']],
  admin: [['dash', 'Шолу'], ['crm', 'CRM'], ['orders', 'Тапсырыстар'], ['couriers', 'Курьерлер'], ['users', 'Пайдаланушылар'], ['tickets', 'Сұрақтар'], ['profile', 'Профиль']],
  support: [['tickets', 'Сұрақтар'], ['crm', 'CRM'], ['orders', 'Тапсырыс іздеу'], ['profile', 'Профиль']],
};

// ---------- helpers ----------
const formData = (f) => Object.fromEntries(new FormData(f));
const shareText = (o) => `Сәлеметсіз бе! «${S.user.shop_name}» дүкенінен тапсырысыңызды TASY курьері жеткізеді. Жеткізу ақысы — ${money(S.cfg.price_buyer)}${S.cfg.online_pay ? '. Төлеу және бақылау' : ', курьерге қолма-қол төлейсіз. Бақылау'}: ${location.origin}/t/${o.code}`;
function openDialog(html) { $dlgBody.innerHTML = html; if (!$dlg.open) $dlg.showModal(); }
$dlg.addEventListener('click', (e) => { if (e.target === $dlg || e.target.closest('[data-close]')) $dlg.close(); });

function orderCard(o, extra = '') {
  return `<div class="card order">
    <div class="row between"><span class="code">${esc(o.code)}</span>${badge(o)}</div>
    <div><b>${esc(o.buyer_name)}</b> · <a href="tel:+${esc(o.buyer_phone)}">${phone(o.buyer_phone)}</a></div>
    <div class="small meta">${icon('box')}<span>${esc(o.item_desc)} · ${o.weight_kg} кг</span></div>
    <div class="small meta">${icon('store')}<span>Алып кету: ${esc(o.pickup_address)}${o.seller ? ` (${esc(o.seller.shop_name || o.seller.name)})` : ''}</span></div>
    <div class="small meta">${icon('pin')}<span>${esc(o.address)}, ${esc(o.district)} ауданы</span></div>
    ${['delivered', 'cancelled'].includes(o.status) ? '' : `<div class="small meta">${icon('clock')}<span>${esc(o.deliver_by)}</span></div>`}
    ${o.comment ? `<div class="small muted meta">${icon('chat')}<span>${esc(o.comment)}</span></div>` : ''}
    <div class="small">Сатушы: <span class="${o.seller_paid ? 'paid' : 'unpaid'}">${o.seller_paid ? 'төленді' : 'төленбеді'}</span> ·
      Сатып алушы: <span class="${o.buyer_paid ? 'paid' : 'unpaid'}">${o.buyer_paid ? 'төленді' : 'төленбеді'}</span></div>
    ${o.courier ? `<div class="small meta">${icon('couriers')}<span>${esc(o.courier.name)} · ${phone(o.courier.phone)}</span></div>` : ''}
    <details><summary>Тарих</summary>${timeline(o.events)}</details>
    ${extra ? `<div class="row">${extra}</div>` : ''}
  </div>`;
}
const list = (items, fn, empty) => items.length ? `<div class="grid">${items.map(fn).join('')}</div>` : `<div class="card muted">${empty}</div>`;

// Делегирование действий
const actions = {};
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  e.preventDefault();
  el.disabled = true;
  try { await actions[el.dataset.act](el.dataset, el); }
  catch (err) { toast(err.message); }
  finally { el.disabled = false; }
});
document.addEventListener('submit', async (e) => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  const err = f.querySelector('.err'); if (err) err.textContent = '';
  const btn = f.querySelector('button[type=submit],button:not([type])'); if (btn) btn.disabled = true;
  try { await forms[f.dataset.form](formData(f), f); }
  catch (ex) { if (err) err.textContent = ex.message; else toast(ex.message); }
  finally { if (btn) btn.disabled = false; }
});

// ---------- auth ----------
function authView(mode = location.hash === '#register-seller' ? 'seller' : 'login') {
  document.body.classList.remove('shell', 'team', 'menu');
  $tabs.innerHTML = '';
  const tab = (m, t) => `<button class="${mode === m ? 'on' : ''}" data-act="authMode" data-m="${m}">${t}</button>`;
  $view.innerHTML = `<div class="auth"><aside><h2>Қала ішінде жеткізу 750 теңге</h2><img src="/img/rider.webp" width="900" height="1011" alt=""></aside><div class="card">
    <nav class="tabs" style="padding-top:0">${tab('login', 'Кіру')}${tab('seller', 'Сатушымын')}${tab('client', 'Сатып алушымын')}</nav>
    ${mode === 'login' ? `
      <form data-form="login" class="stack">
        <div><label>Телефон</label><input name="phone" type="tel" placeholder="+7 7XX XXX XX XX" required></div>
        <div><label>Құпиясөз</label><input name="password" type="password" required></div>
        <div class="err"></div><button class="btn block">Кіру</button>
        ${S.cfg.demo ? '<p class="small muted">Демо: сатушы 77000000004 / seller123, сатып алушы 77000000005 / client123, курьер 77000000003 / courier123, әкімші 77000000001 / admin123, қолдау 77000000002 / support123</p>' : ''}
      </form>` : `
      <form data-form="register" class="stack">
        <input type="hidden" name="role" value="${mode}">
        ${mode === 'seller' ? '<p class="small muted" style="margin:0">Қала ішінде жеткізу — 750 теңге.</p>' : '<p class="small muted" style="margin:0">Нөміріңізге жіберілген сәлемдемелер кабинетте өзі көрінеді.</p>'}
        <div><label>Атыңыз</label><input name="name" required></div>
        <div><label>Телефон</label><input name="phone" type="tel" placeholder="+7 7XX XXX XX XX" required></div>
        ${mode === 'seller' ? `
          <div><label>Дүкен атауы</label><input name="shop_name" required></div>
          <div><label>Тауарды қайдан алып кетеміз</label><input name="pickup_address" placeholder="Көше, үй, кеңсе" required></div>` : ''}
        <div><label>Құпиясөз</label><input name="password" type="password" minlength="6" required></div>
        <div class="err"></div><button class="btn block">Тіркелу</button>
      </form>`}
  </div></div>`;
}
actions.authMode = (d) => authView(d.m);
const forms = {};
forms.login = async (f) => { const r = await api('POST', '/auth/login', f); store.token = r.token; start(); };
forms.register = async (f) => { const r = await api('POST', '/auth/register', f); store.token = r.token; history.replaceState(null, '', '/app'); start(); };
actions.logout = async () => { try { await api('POST', '/auth/logout'); } catch {} store.token = null; S.user = null; authView('login'); };

// ---------- layout ----------
const isStaff = () => ['admin', 'support'].includes(S.user?.role);
function renderTabs() {
  // На телефоне у продавца, покупателя и курьера вкладки видны сразу, без меню
  $tabs.innerHTML = isStaff() ? '' : TABS[S.user.role].map(([k, t]) => `<button class="${S.tab === k ? 'on' : ''}" data-act="tab" data-k="${k}">${t}</button>`).join('');
  $tabs.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  renderShell();
}
actions.tab = (d) => go(d.k);
async function go(tab) {
  S.tab = tab; renderTabs();
  const view = VIEWS[S.user.role][tab] || VIEWS.common[tab];
  $view.innerHTML = '<p class="muted">Жүктелуде…</p>';
  try { const html = await view(); $view.innerHTML = (tab !== 'crm' ? shellTitle(tab) : '') + html; }
  catch (e) { if (e.status === 401) { store.token = null; return authView('login'); } $view.innerHTML = `<div class="card err">${esc(e.message)}</div>`; }
}
const reload = () => go(S.tab);

// ---------- common views ----------
const VIEWS = { common: {} };
VIEWS.common.profile = async () => {
  const u = S.user;
  return `<div class="card" style="max-width:520px">
    <form data-form="profile" class="stack">
      <div><label>Аты</label><input name="name" value="${esc(u.name)}" required></div>
      <div><label>Телефон</label><input value="${phone(u.phone)}" disabled></div>
      ${u.role === 'seller' ? `
        <div><label>Дүкен</label><input name="shop_name" value="${esc(u.shop_name)}" required></div>
        <div><label>Әдеттегі алып кету мекенжайы</label><input name="pickup_address" value="${esc(u.pickup_address)}" required></div>` : ''}
      <div class="err"></div>
      <div class="row"><button class="btn">Сақтау</button><button type="button" class="btn ghost" data-act="logout">Шығу</button></div>
    </form></div>`;
};
forms.profile = async (f) => { S.user = (await api('PATCH', '/me', f)).user; toast('Сақталды'); renderTabs(); };

// Поддержка для клиентов/продавцов/курьеров
VIEWS.common.support = async () => {
  const { tickets } = await api('GET', '/tickets');
  return `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
    <div class="card"><h2>Жаңа сұрақ</h2>
      <form data-form="newTicket" class="stack">
        <div><label>Тақырып</label><input name="subject" required></div>
        <div><label>Тапсырыс коды (бар болса)</label><input name="order_code" placeholder="Міндетті емес"></div>
        <div><label>Хабарлама</label><textarea name="message" required></textarea></div>
        <div class="err"></div><button class="btn">Жіберу</button>
      </form></div>
    <div class="stack"><h2>Сұрақтарым</h2>${ticketRows(tickets)}</div>
  </div>`;
};
forms.newTicket = async (f) => { if (!f.order_code) delete f.order_code; await api('POST', '/tickets', f); toast('Сұрағыңыз жіберілді'); reload(); };
const TSTATUS = { open: ['Жауап күтуде', 'new'], answered: ['Жауап берілді', 'ready'], closed: ['Жабылды', 'delivered'] };
function ticketRows(tickets) {
  if (!tickets.length) return '<div class="card muted">Әзірге сұрақ жоқ</div>';
  return tickets.map((t) => `<div class="card" style="cursor:pointer" data-act="openTicket" data-id="${t.id}">
    <div class="row between"><b>#${t.id} ${esc(t.subject)}</b><span class="badge ${TSTATUS[t.status][1]}">${TSTATUS[t.status][0]}</span></div>
    <div class="small muted">${esc(t.contact_name || '')} ${t.contact_phone ? '· ' + phone(t.contact_phone) : ''} ${t.order_code ? '· тапсырыс ' + esc(t.order_code) : ''} · ${date(t.updated_at)}</div>
    <div class="small">${esc((t.last_message || '').slice(0, 140))}</div></div>`).join('');
}
actions.openTicket = async (d) => {
  const { ticket: t, messages, order } = await api('GET', `/tickets/${d.id}`);
  const isStaff = ['support', 'admin'].includes(S.user.role);
  openDialog(`<div class="row between"><h3 style="margin:0">#${t.id} ${esc(t.subject)}</h3><button class="btn ghost sm" data-close>✕</button></div>
    <p class="small muted">${esc(t.contact_name || '')} · ${phone(t.contact_phone)} ${t.order_code ? '· тапсырыс ' + esc(t.order_code) : ''}</p>
    ${order ? `<details style="margin-bottom:12px"><summary>Тапсырыс ${esc(order.code)} — ${esc(order.status_text)}</summary>${orderCard(order)}</details>` : ''}
    <div class="chat">${messages.map((m) => `<div class="msg ${['support', 'admin'].includes(m.author_role) ? 'staff' : ''}">
      <div class="who">${esc(m.author_name || ROLE_NAMES[m.author_role] || 'Қонақ')} · ${date(m.created_at)}</div>${esc(m.body)}</div>`).join('')}</div>
    ${t.status !== 'closed' || isStaff ? `<form data-form="reply" data-id="${t.id}" class="stack" style="margin-top:12px">
      <textarea name="message" placeholder="Жауабыңыз" required></textarea><div class="err"></div>
      <div class="row"><button class="btn">Жіберу</button>${t.status !== 'closed' ? `<button type="button" class="btn ghost" data-act="closeTicket" data-id="${t.id}">Сұрақты жабу</button>` : ''}</div>
    </form>` : '<p class="muted">Сұрақ жабылды</p>'}`);
  const chat = $dlgBody.querySelector('.chat'); chat.scrollTop = chat.scrollHeight;
};
forms.reply = async (f, form) => { await api('POST', `/tickets/${form.dataset.id}/messages`, f); await actions.openTicket({ id: form.dataset.id }); if (S.tab.includes('ticket') || S.tab === 'support') reload(); };
actions.closeTicket = async (d) => { await api('POST', `/tickets/${d.id}/close`); $dlg.close(); reload(); };

// ---------- продавец ----------
VIEWS.seller = {
  new: async () => {
    const c = S.cfg;
    return `<div class="card" style="max-width:760px">
      <p class="muted small">Қала ішінде жеткізу — <b>${money(c.price_seller)}</b>${c.online_pay ? '' : ', курьерге қолма-қол төлейсіз'}. Салмағы ${c.max_weight_kg} кг-ға дейін, тек ${c.city} ішінде.<br>${c.cutoff}-ге дейін берсеңіз, сол күні ${c.deliver_until}-ге дейін жетеді, кейінгісі ертең жетеді.<br>Сатып алушы да ${money(c.price_buyer)} төлейді.</p>
      <form data-form="createOrder" class="fields">
        <div><label>Сатып алушының аты</label><input name="buyer_name" required></div>
        <div><label>Сатып алушының телефоны</label><input name="buyer_phone" type="tel" placeholder="+7 7XX XXX XX XX" required></div>
        <div class="full"><label>Жеткізу мекенжайы</label><input name="address" placeholder="Көше, үй, кіреберіс, пәтер" required></div>
        <div><label>Аудан</label><select name="district" required><option value="">Таңдаңыз</option>${c.districts.map((d) => `<option>${esc(d)}</option>`).join('')}</select></div>
        <div><label>Салмағы, кг (${c.max_weight_kg} кг-ға дейін)</label><input name="weight_kg" type="number" step="0.1" min="0.1" max="${c.max_weight_kg}" required></div>
        <div class="full"><label>Не жеткіземіз</label><input name="item_desc" placeholder="Мысалы: көйлек, 30×20 см қорап" required></div>
        <div class="full"><label>Алып кететін мекенжай</label><input name="pickup_address" value="${esc(S.user.pickup_address)}" required></div>
        <div class="full"><label>Курьерге түсініктеме</label><textarea name="comment" placeholder="Міндетті емес"></textarea></div>
        <div class="full err"></div>
        <div class="full row"><button class="btn sun">Тапсырыс беру — ${money(c.price_seller)}</button></div>
      </form></div>`;
  },
  orders: async () => {
    const [{ orders }, st] = await Promise.all([api('GET', '/seller/orders'), api('GET', '/seller/stats')]);
    return `<div class="grid" style="margin-bottom:16px">
      <div class="card stat"><div class="v">${st.total || 0}</div><div class="l">барлық тапсырыс</div></div>
      <div class="card stat"><div class="v">${st.active || 0}</div><div class="l">орындалуда</div></div>
      <div class="card stat"><div class="v">${st.delivered || 0}</div><div class="l">жеткізілді</div></div>
      <div class="card stat"><div class="v">${money(st.spent)}</div><div class="l">жеткізуге төленді</div></div>
    </div>
    ${list(orders, (o) => orderCard(o, [
      S.cfg.online_pay && !o.seller_paid && o.status === 'new' ? `<button class="btn sun sm" data-act="sellerPay" data-id="${o.id}">${money(S.cfg.price_seller)} төлеу</button>` : '',
      o.status !== 'cancelled' ? `<button class="btn ghost sm" data-act="share" data-code="${o.code}">Сатып алушыға сілтеме</button>` : '',
      ['new', 'ready'].includes(o.status) ? `<button class="btn ghost sm" data-act="sellerCancel" data-id="${o.id}" data-paid="${o.seller_paid ? 1 : 0}">Бас тарту</button>` : '',
    ].join('')), 'Әзірге тапсырыс жоқ. Алғашқысын «Жаңа тапсырыс» бөлімінде жасаңыз')}`;
  },
};
VIEWS.seller.support = VIEWS.common.support;
forms.createOrder = async (f) => {
  const { order } = await api('POST', '/seller/orders', { ...f, pay_now: true });
  toast(S.cfg.online_pay ? 'Тапсырыс жасалды және төленді' : 'Тапсырыс жасалды');
  await go('orders');
  showShare(order);
};
actions.sellerPay = async (d) => { await api('POST', `/seller/orders/${d.id}/pay`); toast('Төленді'); reload(); };
actions.sellerCancel = async (d) => { if (!confirm('Тапсырыстан бас тартасыз ба?' + (d.paid === '1' ? ' Төлем қайтарылады.' : ''))) return; await api('POST', `/seller/orders/${d.id}/cancel`); reload(); };
actions.share = async (d) => { const { orders } = await api('GET', '/seller/orders'); showShare(orders.find((o) => o.code === d.code)); };
function showShare(o) {
  const link = `${location.origin}/t/${o.code}`;
  const text = shareText(o);
  openDialog(`<div class="row between"><h3 style="margin:0">Сілтемені сатып алушыға жіберіңіз</h3><button class="btn ghost sm" data-close>✕</button></div>
    <p class="muted small">${S.cfg.online_pay ? `Сатып алушы осы сілтеме арқылы жеткізу ақысын (${money(S.cfg.price_buyer)}) төлейді, тапсырыс күйі мен алу кодын көреді.` : `Сатып алушы осы сілтемеден тапсырыс күйі мен алу кодын көреді. Жеткізу ақысын (${money(S.cfg.price_buyer)}) курьерге қолма-қол төлейді.`}</p>
    <input value="${esc(link)}" readonly onclick="this.select()">
    <div class="row" style="margin-top:12px">
      <a class="btn" target="_blank" rel="noopener" href="https://wa.me/${esc(o.buyer_phone)}?text=${encodeURIComponent(text)}">WhatsApp</a>
      <a class="btn ghost" target="_blank" rel="noopener" href="https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}">Telegram</a>
      <button class="btn ghost" data-act="copy" data-text="${esc(text)}">Көшіру</button>
    </div>`);
}
actions.copy = async (d) => { await navigator.clipboard.writeText(d.text); toast('Көшірілді'); };

// ---------- покупатель ----------
VIEWS.client = {
  orders: async () => {
    const { orders } = await api('GET', '/client/orders');
    return list(orders, (o) => orderCard(o, `
      ${!['delivered', 'cancelled'].includes(o.status) ? `<span class="badge">Алу коды: <b>${esc(o.confirm_code)}</b></span>` : ''}
      ${S.cfg.online_pay && !o.buyer_paid && o.status !== 'cancelled' ? `<a class="btn sun sm" href="/t/${esc(o.code)}">${money(S.cfg.price_buyer)} төлеу</a>` : ''}`),
    'Нөміріңізге әзірге сәлемдеме жоқ');
  },
  support: VIEWS.common.support,
};

// ---------- курьер ----------
let courierData = null;
async function courierLoad() { courierData = await api('GET', '/courier/orders'); return courierData; }
VIEWS.courier = {
  available: async () => {
    const { available } = await courierLoad();
    return list(available, (o) => orderCard(o, `<button class="btn sm" data-act="take" data-id="${o.id}">Тапсырысты алу</button>`), 'Бос тапсырыс жоқ. Кейінірек жаңартыңыз.');
  },
  mine: async () => {
    const { mine } = await courierLoad();
    return list(mine, (o) => orderCard(o, `
      ${o.status === 'assigned' ? `<a class="btn ghost sm" href="tel:+${esc(o.seller_phone)}">Сатушыға қоңырау шалу</a><button class="btn sm" data-act="pickup" data-id="${o.id}" data-paid="${o.seller_paid ? 1 : 0}">Сатушыдан алдым</button>` : ''}
      ${o.status === 'picked_up' ? `<button class="btn sun sm" data-act="deliverDlg" data-id="${o.id}" data-paid="${o.buyer_paid ? 1 : 0}">Тапсыру</button>` : ''}
      <a class="btn ghost sm" target="_blank" rel="noopener" href="https://2gis.kz/almaty/search/${encodeURIComponent(o.address)}">2ГИС бағыты</a>`), 'Орындалып жатқан жеткізу жоқ');
  },
  done: async () => {
    const { done } = await courierLoad();
    return `<div class="card stat" style="margin-bottom:16px"><div class="v">${done.length}</div><div class="l">соңғы жеткізулер</div></div>` + list(done, (o) => orderCard(o), 'Әзірге бос');
  },
  support: VIEWS.common.support,
};
actions.take = async (d) => { await api('POST', `/courier/orders/${d.id}/take`); toast('Тапсырыс сізде'); go('mine'); };
actions.pickup = async (d) => {
  const cash = d.paid !== '1';
  if (cash && !confirm(`Сатушыдан ${money(S.cfg.price_seller)} қолма-қол алдыңыз ба?`)) return;
  await api('POST', `/courier/orders/${d.id}/pickup`, { cash_received: cash }); reload();
};
actions.deliverDlg = (d) => openDialog(`<div class="row between"><h3 style="margin:0">Сәлемдемені тапсыру</h3><button class="btn ghost sm" data-close>✕</button></div>
  <form data-form="deliver" data-id="${d.id}" class="stack">
    <div><label>Сатып алушының алу коды</label><input name="confirm_code" inputmode="numeric" maxlength="4" required autofocus></div>
    ${d.paid === '1' ? '<p class="paid">Сатып алушы онлайн төледі</p>' : `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="cash_received" style="width:auto;min-height:0"> ${money(S.cfg.price_buyer)} қолма-қол алдым</label>`}
    <div class="err"></div><button class="btn sun">Тапсырғанымды растау</button>
  </form>`);
forms.deliver = async (f, form) => { await api('POST', `/courier/orders/${form.dataset.id}/deliver`, { ...f, cash_received: !!f.cash_received }); $dlg.close(); toast('Жеткізілді!'); reload(); };

// ---------- администратор / поддержка ----------
let couriersCache = [];
function adminOrderExtra(o) {
  if (S.user.role !== 'admin') return '';
  const canAssign = ['ready', 'assigned'].includes(o.status);
  return [
    canAssign ? `<select data-assign="${o.id}" style="width:auto;min-height:34px;padding:4px 8px"><option value="">Курьер тағайындау…</option>${couriersCache.filter((c) => c.active).map((c) => `<option value="${c.id}" ${o.courier_id === c.id ? 'selected' : ''}>${esc(c.name)} (${c.active_orders})</option>`).join('')}</select>` : '',
    !['delivered', 'cancelled'].includes(o.status) ? `<button class="btn ghost sm" data-act="adminCancel" data-id="${o.id}">Бас тарту</button>` : '',
  ].join('');
}
document.addEventListener('change', async (e) => {
  const sel = e.target.closest('[data-assign]');
  if (!sel || !sel.value) return;
  try { await api('POST', `/admin/orders/${sel.dataset.assign}/assign`, { courier_id: Number(sel.value) }); toast('Курьер тағайындалды'); reload(); }
  catch (err) { toast(err.message); }
});
actions.adminCancel = async (d) => { const reason = prompt('Бас тарту себебі'); if (reason === null) return; await api('POST', `/admin/orders/${d.id}/cancel`, { reason }); reload(); };

let orderFilter = { status: '', q: '' };
async function ordersView() {
  if (S.user.role === 'admin') couriersCache = (await api('GET', '/admin/couriers')).couriers;
  const qs = new URLSearchParams(Object.entries(orderFilter).filter(([, v]) => v));
  const { orders } = await api('GET', '/admin/orders?' + qs);
  return `<form data-form="orderFilter" class="row" style="margin-bottom:16px">
      <input name="q" value="${esc(orderFilter.q)}" placeholder="Код, телефон, аты немесе мекенжай" style="flex:1;min-width:200px">
      <select name="status" style="width:auto"><option value="">Барлық күй</option>${Object.entries(S.cfg.statuses).map(([k, v]) => `<option value="${k}" ${orderFilter.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <button class="btn">Іздеу</button>
    </form>${list(orders, (o) => orderCard(o, adminOrderExtra(o)), 'Ештеңе табылмады')}`;
}
forms.orderFilter = async (f) => { orderFilter = f; reload(); };

async function ticketsView() {
  const { tickets } = await api('GET', '/tickets');
  const open = tickets.filter((t) => t.status === 'open').length;
  return `<p class="muted">Жауап күтуде: <b>${open}</b></p>${ticketRows(tickets)}`;
}

VIEWS.admin = {
  dash: async () => {
    const s = await api('GET', '/admin/stats');
    const max = Math.max(1, ...s.daily.map((d) => d.revenue));
    const active = (s.byStatus.ready || 0) + (s.byStatus.assigned || 0) + (s.byStatus.picked_up || 0);
    return `<div class="grid">
      <div class="card stat"><div class="v">${money(s.revenue)}</div><div class="l">жалпы түсім</div></div>
      <div class="card stat"><div class="v">${money(s.revenueToday)}</div><div class="l">бүгінгі түсім</div></div>
      <div class="card stat"><div class="v">${s.ordersToday}</div><div class="l">бүгінгі тапсырыс</div></div>
      <div class="card stat"><div class="v">${s.deliveredToday}</div><div class="l">бүгін жеткізілді</div></div>
      <div class="card stat"><div class="v">${active}</div><div class="l">қазір орындалуда</div></div>
      <div class="card stat"><div class="v">${s.byStatus.new || 0}</div><div class="l">сатушы төлемін күтуде</div></div>
      <div class="card stat"><div class="v">${s.openTickets}</div><div class="l">ашық сұрақ</div></div>
      <div class="card stat"><div class="v">${money(s.cash)}</div><div class="l">курьерлердегі қолма-қол ақша</div></div>
    </div>
    <div class="card" style="margin-top:16px"><h3>14 күндегі түсім</h3>
      ${s.daily.length ? `<div class="bars" style="margin-bottom:24px">${s.daily.map((d) => `<div style="height:${(d.revenue / max) * 100}%" title="${d.day}: ${money(d.revenue)}"><span>${d.day.slice(8)}</span></div>`).join('')}</div>` : '<p class="muted">Әзірге төлем жоқ</p>'}
    </div>
    <div class="card" style="margin-top:16px"><h3>Пайдаланушылар</h3><div class="row">${Object.entries(ROLE_NAMES).map(([k, v]) => `<span class="badge">${v}: ${s.users[k] || 0}</span>`).join('')}</div></div>`;
  },
  orders: ordersView,
  couriers: async () => {
    const { couriers } = await api('GET', '/admin/couriers');
    return `<div class="card scroll"><table class="table"><tr><th>Курьер</th><th>Телефон</th><th>Орындалуда</th><th>Жеткізілді</th><th>Күйі</th></tr>
      ${couriers.map((c) => `<tr><td>${esc(c.name)}</td><td>${phone(c.phone)}</td><td>${c.active_orders}</td><td>${c.delivered}</td><td>${c.active ? '<span class="paid">белсенді</span>' : '<span class="unpaid">бұғатталған</span>'}</td></tr>`).join('')}
    </table></div><p class="muted small">Курьерді «Пайдаланушылар» бөлімінде қосасыз.</p>`;
  },
  users: async () => {
    const { users } = await api('GET', '/admin/users');
    return `<div class="card" style="margin-bottom:16px"><h3>Қызметкер қосу</h3>
      <form data-form="addUser" class="fields">
        <div><label>Рөлі</label><select name="role"><option value="courier">Курьер</option><option value="support">Қолдау</option><option value="admin">Әкімші</option></select></div>
        <div><label>Аты</label><input name="name" required></div>
        <div><label>Телефон</label><input name="phone" type="tel" required></div>
        <div><label>Құпиясөз</label><input name="password" minlength="6" required></div>
        <div class="full err"></div><div><button class="btn">Қосу</button></div>
      </form></div>
      <div class="card scroll"><table class="table"><tr><th>Аты</th><th>Рөлі</th><th>Телефон</th><th>Дүкен</th><th>Тіркелген күні</th><th></th></tr>
      ${users.map((u) => `<tr><td>${esc(u.name)}</td><td>${ROLE_NAMES[u.role]}</td><td>${phone(u.phone)}</td><td>${esc(u.shop_name || '')}</td><td>${date(u.created_at)}</td>
        <td>${u.id === S.user.id ? '' : `<button class="btn ${u.active ? 'ghost' : ''} sm" data-act="toggleUser" data-id="${u.id}" data-on="${u.active ? 0 : 1}">${u.active ? 'Бұғаттау' : 'Бұғаттан шығару'}</button>`}</td></tr>`).join('')}
      </table></div>`;
  },
  tickets: ticketsView,
};
forms.addUser = async (f) => { await api('POST', '/admin/users', f); toast('Қызметкер қосылды'); reload(); };
actions.toggleUser = async (d) => { await api('PATCH', `/admin/users/${d.id}`, { active: d.on === '1' }); reload(); };

VIEWS.support = { tickets: ticketsView, orders: ordersView };

// ---------- start ----------
async function start() {
  try { S.cfg = S.cfg || await api('GET', '/config'); }
  catch { $view.innerHTML = '<div class="card err">Сервер қолжетімсіз</div>'; return; }
  if (!store.token) return authView();
  try { S.user = (await api('GET', '/me')).user; }
  catch (e) {
    // Выходим из аккаунта, только если сервер отклонил вход, а не при обрыве связи
    if (![401, 403].includes(e.status)) { $view.innerHTML = '<div class="card err">Сервермен байланыс жоқ. Бетті жаңартыңыз.</div>'; return; }
    store.token = null; return authView();
  }
  go(TABS[S.user.role][0][0]);
  if (isStaff()) staffCounts();
}
