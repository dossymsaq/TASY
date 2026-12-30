// CRM: воронка, карточка клиента, задачи (администратор и поддержка)
const crm = { mode: 'overview', q: '', source: '', sleeping: '', stage: '', month: '' };
let crmMeta = null;   // этапы и источники с сервера
let crmDirty = false; // карточку изменили — обновить доску после закрытия

const crmDue = (s) => `${s.slice(8, 10)}.${s.slice(5, 7)} ${s.slice(11)}`;
const crmLate = (s, now) => s <= now;
const crmOptions = (map, sel) => Object.entries(map).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(v)}</option>`).join('');
const crmField = (label, name, value = '', attrs = '') => `<div><label for="crm_${name}">${label}</label><input id="crm_${name}" name="${name}" value="${esc(value)}" ${attrs}></div>`;

function crmLead(c, now) {
  return `<button class="lead" draggable="true" data-act="crmOpen" data-id="${c.id}">
    <b>${esc(c.shop_name || c.name)}</b>
    ${c.shop_name ? `<div>${esc(c.name)}</div>` : ''}
    <div class="muted">${c.phone ? phone(c.phone) : '@' + esc(c.instagram || c.tiktok)}</div>
    <div class="muted">${esc(crmMeta.source_names[c.source] || c.source)}</div>
    ${c.orders ? `<div>Заказов: ${c.orders} · ${money(c.revenue)}</div>` : ''}
    ${c.sleeping ? `<div class="unpaid">Нет заказов ${c.idle_days} дн.</div>` : ''}
    ${c.lost_reason ? `<div class="muted">Причина: ${esc(c.lost_reason)}</div>` : ''}
    ${c.next_task_at ? `<div class="${crmLate(c.next_task_at, now) ? 'late' : ''}">Задача: ${crmDue(c.next_task_at)}</div>` : ''}
  </button>`;
}

const crmStage = (k) => `<span class="st ${esc(k)}">${esc(crmMeta.stages[k])}</span>`;
const crmSel = new Set(); // отмеченные в таблице клиенты
let crmRows = [];         // клиенты, показанные сейчас (для выгрузки)

async function crmLoad(filter = {}) {
  crmMeta = await api('GET', '/crm?' + new URLSearchParams(Object.entries(filter).filter(([, v]) => v)));
  return crmMeta;
}
function crmTable(rows, short) {
  crmSel.clear();
  if (!rows.length) return '<p class="muted">Клиентов не найдено. Измените фильтр или добавьте лид.</p>';
  return `<div class="bulk" hidden><b></b>
      <select class="pill" data-crm-bulk aria-label="Сменить этап у отмеченных"><option value="">Сменить этап…</option>${crmOptions(crmMeta.stages)}</select>
      <button class="btn ghost sm" data-act="crmExport">Выгрузить отмеченных</button></div>
    <div class="tbl"><table class="table"><tr><th><input type="checkbox" data-crm-all aria-label="Отметить всех"></th><th>Клиент</th><th>Активность</th><th>Этап</th>${short ? '' : '<th>Заказы</th>'}<th>Контакт</th></tr>
    ${rows.map((c) => `<tr><td><input type="checkbox" data-crm-sel="${c.id}" aria-label="Отметить: ${esc(c.shop_name || c.name)}"></td>
      <td><div class="who">${avatar(c.shop_name || c.name)}<div><button class="link" style="color:inherit;font-weight:500" data-act="crmOpen" data-id="${c.id}">${esc(c.shop_name || c.name)}</button><div class="small muted">${c.phone ? phone(c.phone) : '@' + esc(c.instagram || c.tiktok)}</div></div></div></td>
      <td class="act">${esc((c.last_event || '').slice(0, 80))}${c.sleeping ? `<div class="unpaid small">Нет заказов ${c.idle_days} дн.</div>` : ''}</td>
      <td>${crmStage(c.stage)}</td>${short ? '' : `<td>${c.orders}</td>`}<td>${c.last_contact_at ? date(c.last_contact_at) : '<span class="muted">не было</span>'}</td></tr>`).join('')}
    </table></div>`;
}

// ---------- обзор ----------
const crmMonth = (m, opt = { month: 'long', year: 'numeric' }) => { const s = new Date(m + '-15T00:00Z').toLocaleString('ru-RU', { ...opt, timeZone: 'UTC' }).replace(' г.', ''); return s[0].toUpperCase() + s.slice(1); };
function crmDelta(cur, prev, partial, points) {
  const vs = partial ? 'к тем же дням прошлого месяца' : 'к прошлому месяцу';
  if (cur === null || prev === null || (!points && !prev)) return '<div class="delta">Сравнить пока не с чем</div>';
  const d = points ? cur - prev : Math.round(((cur - prev) / prev) * 100);
  return `<div class="delta"><span class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d > 0 ? '↑' : d < 0 ? '↓' : ''} ${Math.abs(d)}${points ? ' п. п.' : '%'}</span> ${vs}</div>`;
}
function crmRadar(items) {
  const max = Math.max(1, ...items.map((x) => x.orders));
  const pt = (i, r) => { const a = (i / items.length) * 2 * Math.PI - Math.PI / 2; return [150 + Math.cos(a) * r, 118 + Math.sin(a) * r]; };
  const poly = (f) => items.map((x, i) => pt(i, f(x)).map((n) => n.toFixed(1)).join()).join(' ');
  return `<svg class="chart" viewBox="0 0 300 235" role="img" aria-label="${esc(items.map((x) => `${x.name}: ${x.orders}`).join(', '))}">
    ${[1, 2, 3, 4].map((k) => `<polygon class="g" points="${poly(() => k * 20)}"/>`).join('')}
    ${items.map((x, i) => { const [a, b] = pt(i, 80); return `<line class="g" x1="150" y1="118" x2="${a}" y2="${b}"/>`; }).join('')}
    <polygon class="f" points="${poly((x) => (x.orders / max) * 80)}"/><polygon class="l" points="${poly((x) => (x.orders / max) * 80)}"/>
    ${items.map((x, i) => {
      const [a, b] = pt(i, (x.orders / max) * 80); const [tx, ty] = pt(i, 94);
      const anchor = Math.abs(tx - 150) < 5 ? 'middle' : tx > 150 ? 'start' : 'end';
      return `<circle class="d" cx="${a}" cy="${b}" r="4.5"/><circle class="hit" cx="${a}" cy="${b}" r="14" data-tip="${esc(x.name)}: ${x.orders}"/>
        <text x="${tx}" y="${ty - 2}" text-anchor="${anchor}">${esc(x.name)}<tspan class="val" x="${tx}" dy="14">${x.orders}</tspan></text>`;
    }).join('')}</svg>`;
}
function crmWeeks(weeks) {
  const W = 640, H = 190, L = 44, B = 24, T = 10;
  const x = (i) => L + 16 + (i * (W - L - 32)) / 7, y = (p) => T + (1 - p / 100) * (H - B - T);
  const day = (w) => date(w.from).slice(0, 5);
  const pts = weeks.map((w, i) => (w.finished ? { i, p: Math.round((w.delivered / w.finished) * 100), w } : null));
  // Недели без завершённых заказов — разрыв линии, а не ноль
  const runs = []; pts.forEach((p, i) => { if (p) (pts[i - 1] ? runs.at(-1).push(p) : runs.push([p])); });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Доля доставленных заказов по неделям">
    ${[0, 50, 100].map((p) => `<line class="g" x1="${L}" x2="${W}" y1="${y(p)}" y2="${y(p)}"/><text x="0" y="${y(p) + 4}">${p}%</text>`).join('')}
    ${runs.map((r) => { const l = r.map((p) => `${x(p.i)},${y(p.p)}`).join(' '); return `<polygon class="f" points="${x(r[0].i)},${y(0)} ${l} ${x(r.at(-1).i)},${y(0)}"/><polyline class="l" points="${l}"/>`; }).join('')}
    ${pts.filter(Boolean).map((p) => `<circle class="d" cx="${x(p.i)}" cy="${y(p.p)}" r="4.5"/>`).join('')}
    ${weeks.map((w, i) => `<text x="${x(i)}" y="${H - 4}" text-anchor="middle">${day(w)}</text><rect class="hit" x="${x(i) - 36}" y="0" width="72" height="${H - B}" data-tip="Неделя с ${day(w)}: ${pts[i] ? `${pts[i].p}% (${w.delivered} из ${w.finished})` : 'нет завершённых заказов'}"/>`).join('')}
  </svg>`;
}
function crmSum(title, months, key, fmt) {
  const max = Math.max(1, ...months.map((m) => m[key]));
  return `<div class="card sum"><div class="cardhead" style="margin-bottom:6px"><h3>${title}</h3></div><div class="v">${fmt(months.at(-1)[key])}</div>
    <div class="mb">${months.map((m, i) => `<div class="${i === months.length - 1 ? 'on' : ''}" data-tip="${crmMonth(m.month)}: ${fmt(m[key])}"><i style="height:${(m[key] / max) * 100}%"></i></div>`).join('')}</div>
    <div class="ml">${months.map((m) => `<span>${crmMonth(m.month, { month: 'short' })}</span>`).join('')}</div></div>`;
}
async function crmOverview() {
  const [d, o] = await Promise.all([crmLoad(), api('GET', '/crm/overview?month=' + (crm.month || ''))]);
  crm.month = o.month;
  crmRows = d.contacts.filter((c) => !crm.stage || c.stage === crm.stage);
  const kpi = (i, t, v, delta) => `<div class="card kpi"><div class="t"><span class="ib">${icon(i)}</span>${t}</div><div class="v">${v}</div>${delta}</div>`;
  const { cur, prev, partial } = o;
  const smax = Math.max(1, ...d.sources.map((s) => s.contacts));
  return `<div class="kpis">
      ${kpi('users', 'Всего клиентов', cur.total, crmDelta(cur.total, prev.total, partial))}
      ${kpi('user', 'Заказывали доставку', cur.active, crmDelta(cur.active, prev.active, partial))}
      ${kpi('layers', 'Новые, сделавшие заказ', cur.conversion === null ? '—' : cur.conversion + '%', crmDelta(cur.conversion, prev.conversion, partial, true))}
      ${kpi('userPlus', 'Новые клиенты', cur.fresh, crmDelta(cur.fresh, prev.fresh, partial))}
    </div>
    <div class="over">
      <div class="card main"><div class="cardhead"><h3>Последняя активность</h3>
          <select class="pill" data-crm-filter="stage" aria-label="Этап"><option value="">Все этапы</option>${crmOptions(d.stages, crm.stage)}</select>
          <button class="ib" data-act="crmMode" data-m="list" aria-label="Открыть всех клиентов">${icon('arrow')}</button></div>
        ${crmTable(crmRows.slice(0, 8), true)}</div>
      <div class="card"><div class="cardhead"><h3>Заказы по районам</h3></div>${o.districts.some((x) => x.orders) ? crmRadar(o.districts) : '<p class="muted">За этот месяц заказов ещё нет.</p>'}</div>
      <div class="duo">${crmSum('Выручка', o.months, 'revenue', money)}${crmSum('Доставлено заказов', o.months, 'delivered', String)}</div>
      <div class="card wide"><div class="cardhead"><h3>Доля доставленных заказов</h3></div>
        ${o.weeks.some((w) => w.finished) ? `<div class="plot">${crmWeeks(o.weeks)}</div>` : '<p class="muted">Завершённых заказов за 8 недель нет.</p>'}
        <p class="small muted" style="margin:8px 0 0">От завершённых заказов (доставлен или отменён), по неделям.</p></div>
      <div class="card" style="grid-column:1/-1"><div class="cardhead"><h3>Откуда приходят клиенты</h3><span class="small muted">за всё время</span></div>
        ${d.sources.map((s) => `<div class="src"><span>${esc(d.source_names[s.key])}</span><div><div class="bar" style="width:${(s.contacts / smax) * 100}%"></div></div><span><b>${s.contacts}</b> <span class="muted">· активных ${s.active} · ${money(s.revenue)}</span></span></div>`).join('')}</div>
    </div>`;
}

// ---------- все клиенты и воронка ----------
const crmFilters = (d, withStage) => `<div class="row" style="margin-bottom:14px">
    ${withStage ? `<select class="pill" data-crm-filter="stage" aria-label="Этап"><option value="">Все этапы</option>${crmOptions(d.stages, crm.stage)}</select>` : ''}
    <select class="pill" data-crm-filter="source" aria-label="Источник"><option value="">Все источники</option>${crmOptions(d.source_names, crm.source)}</select>
    <label style="display:flex;gap:8px;align-items:center;margin:0;font-weight:500"><input type="checkbox" data-crm-filter="sleeping" value="1" ${crm.sleeping ? 'checked' : ''}> Не заказывают ${d.sleep_days}+ дней</label>
    ${crm.q ? `<button class="btn ghost sm" data-act="crmClearQ" aria-label="Сбросить поиск">Поиск: ${esc(crm.q)} ✕</button>` : ''}</div>`;
async function crmList() {
  const d = await crmLoad({ q: crm.q, source: crm.source, sleeping: crm.sleeping });
  crmRows = d.contacts.filter((c) => !crm.stage || c.stage === crm.stage);
  return `${crmFilters(d, true)}<div class="card"><div class="cardhead"><h3>Клиенты <span class="muted">${crmRows.length}</span></h3></div>${crmTable(crmRows.slice(0, 200))}
    ${crmRows.length > 200 ? '<p class="small muted">Показаны первые 200. Уточните поиск или фильтр.</p>' : ''}</div>`;
}
async function crmBoard() {
  const d = await crmLoad({ q: crm.q, source: crm.source, sleeping: crm.sleeping });
  crmRows = d.contacts;
  const col = ([key, title]) => {
    const items = d.contacts.filter((c) => c.stage === key);
    return `<div class="col" data-stage="${key}"><h3>${esc(title)} <span class="muted">${items.length}</span></h3>
      ${items.slice(0, 50).map((c) => crmLead(c, d.now)).join('')}
      ${items.length > 50 ? `<p class="small muted">Ещё ${items.length - 50}. Уточните поиск, чтобы увидеть их.</p>` : ''}</div>`;
  };
  return `${crmFilters(d)}<div class="board">${Object.entries(d.stages).map(col).join('')}</div>`;
}

async function crmTasks() {
  const { tasks, now } = await api('GET', '/crm/tasks');
  if (!tasks.length) return '<div class="card muted">Задач нет. Добавьте их в карточке клиента.</div>';
  return `<div class="card">${tasks.map((t) => `<div class="task">
    <div><b>${esc(t.title)}</b><div class="small"><span class="${crmLate(t.due_at, now) ? 'late' : 'muted'}">${crmDue(t.due_at)}</span> ·
      <button class="link" data-act="crmOpen" data-id="${t.contact_id}">${esc(t.shop_name || t.name)}</button>${t.phone ? ` · <a href="tel:+${esc(t.phone)}">${phone(t.phone)}</a>` : ''}</div></div>
    <button class="btn ghost sm" data-act="crmDone" data-id="${t.id}">Готово</button></div>`).join('')}</div>`;
}

async function crmView() {
  staffCounts();
  const body = await { overview: crmOverview, list: crmList, board: crmBoard, tasks: crmTasks }[crm.mode]();
  const tab = (m, t) => `<button class="${crm.mode === m ? 'on' : ''}" data-act="crmMode" data-m="${m}">${t}</button>`;
  const now = new Date(Date.now() + 5 * 3600e3);
  const months = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
  return `<div class="pagehead"><h1>Клиенты</h1><div class="row" style="gap:8px">
      ${crm.mode === 'overview' ? `<select class="pill" data-crm-filter="month" aria-label="Месяц">${months.map((m) => `<option value="${m}" ${m === crm.month ? 'selected' : ''}>${crmMonth(m)}</option>`).join('')}</select>` : ''}
      ${crm.mode === 'tasks' ? '' : `<button class="btn ghost sm" style="min-height:40px" data-act="crmExportAll">${icon('upload')}Экспорт</button>`}
      <button class="ib" data-act="crmReload" aria-label="Обновить">${icon('refresh')}</button>
      <button class="btn sm" style="min-height:40px" data-act="crmNew">Добавить лид</button></div></div>
    <nav class="pills" style="margin-bottom:16px" aria-label="Клиенты">${tab('overview', 'Обзор')}${tab('list', 'Все клиенты')}${tab('board', 'Воронка')}${tab('tasks', `Задачи${S.crmDue ? ` <span class="n">${S.crmDue}</span>` : ''}`)}</nav>${body}`;
}
VIEWS.admin.crm = VIEWS.support.crm = crmView;
actions.crmMode = (d) => { crm.mode = d.m; reload(); };
actions.crmReload = () => reload();
actions.crmClearQ = () => { crm.q = ''; staffSearchValue(''); reload(); };

function crmCsv(rows) {
  // Апостроф не даёт Excel выполнить как формулу текст, присланный через форму на сайте
  const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  const head = ['Имя', 'Магазин', 'Телефон', 'Instagram', 'TikTok', 'Источник', 'Этап', 'Причина отказа', 'Заказов', 'Доставлено', 'Выручка', 'Последний заказ', 'Добавлен'];
  const lines = rows.map((c) => [c.name, c.shop_name, c.phone, c.instagram, c.tiktok, crmMeta.source_names[c.source], crmMeta.stages[c.stage], c.lost_reason, c.orders, c.delivered, c.revenue, c.last_order_at, c.created_at]);
  const url = URL.createObjectURL(new Blob(['\ufeff' + [head, ...lines].map((r) => r.map(cell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `clients-${new Date().toISOString().slice(0, 10)}.csv` });
  a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
actions.crmExportAll = () => crmCsv(crmRows);
actions.crmExport = () => crmCsv(crmRows.filter((c) => crmSel.has(String(c.id))));
document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.dataset.crmFilter) { crm[t.dataset.crmFilter] = t.type === 'checkbox' ? (t.checked ? '1' : '') : t.value; return reload(); }
  if (t.dataset.crmAll !== undefined || t.dataset.crmSel) {
    const boxes = [...document.querySelectorAll('[data-crm-sel]')];
    if (!t.dataset.crmSel) boxes.forEach((b) => { b.checked = t.checked; });
    crmSel.clear(); boxes.filter((b) => b.checked).forEach((b) => crmSel.add(b.dataset.crmSel));
    const all = document.querySelector('[data-crm-all]');
    all.checked = crmSel.size === boxes.length; all.indeterminate = crmSel.size > 0 && !all.checked;
    const bar = document.querySelector('.bulk'); bar.hidden = !crmSel.size; bar.querySelector('b').textContent = `Отмечено: ${crmSel.size}`;
  }
  if (t.dataset.crmBulk !== undefined && t.value) {
    let lost_reason;
    if (t.value === 'lost') { lost_reason = prompt('Причина отказа для всех отмеченных'); if (lost_reason === null) { t.value = ''; return; } }
    try { for (const id of crmSel) await api('PATCH', '/crm/contacts/' + id, { stage: t.value, lost_reason }); toast('Этап изменён'); }
    catch (err) { toast(err.message); }
    reload();
  }
});

// ---------- карточка ----------
const crmHead = (title) => `<div class="row between"><h3 style="margin:0">${title}</h3><button class="btn ghost sm" data-close aria-label="Закрыть">✕</button></div>`;
const crmFields = (c = {}) => {
  const lock = c.user_id ? 'disabled' : '';
  return `${crmField('Имя', 'name', c.name, `required maxlength="100" ${lock}`)}
    ${crmField('Телефон', 'phone', c.phone ? phone(c.phone) : '', `type="tel" placeholder="+7 7XX XXX XX XX" ${lock}`)}
    ${crmField('Магазин', 'shop_name', c.shop_name || '', `maxlength="100" ${lock}`)}
    <div><label for="crm_source">Источник</label><select id="crm_source" name="source">${crmOptions(crmMeta.source_names, c.source || 'whatsapp')}</select></div>
    ${crmField('Instagram', 'instagram', c.instagram || '', 'placeholder="ник или ссылка"')}
    ${crmField('TikTok', 'tiktok', c.tiktok || '', 'placeholder="ник или ссылка"')}`;
};
async function crmLoadMeta() { if (!crmMeta) await crmLoad(); }

actions.crmNew = async () => {
  await crmLoadMeta();
  openDialog(`${crmHead('Новый лид')}<form data-form="crmNew" class="fields" style="margin-top:16px">${crmFields()}
    <div class="full"><label for="crm_note">Заметка</label><textarea id="crm_note" name="note" maxlength="2000"></textarea></div>
    <div class="full err"></div><div><button class="btn">Добавить</button></div></form>`);
};
forms.crmNew = async (f) => { const { contact } = await api('POST', '/crm/contacts', f); crmDirty = true; await crmShow(contact.id); };

const CRM_KINDS = { note: 'Заметка', call: 'Звонок', chat: 'Переписка' };
async function crmShow(id) {
  await crmLoadMeta();
  const { contact: c, events, tasks, orders, now } = await api('GET', '/crm/contacts/' + id);
  const tomorrow = new Date(Date.parse(now + 'Z') + 864e5).toISOString().slice(0, 10) + 'T10:00';
  const hello = encodeURIComponent(`Здравствуйте, ${c.name}! Это служба доставки Жеткіз 750.`);
  const ext = 'class="btn ghost sm" target="_blank" rel="noopener"';
  openDialog(`<div class="crm-card">${crmHead(esc(c.shop_name || c.name))}
    <p class="muted" style="margin:4px 0 12px">${c.shop_name ? esc(c.name) + ' · ' : ''}${c.phone ? phone(c.phone) : 'телефон не указан'}</p>
    <div class="row">
      ${c.phone ? `<a ${ext} href="https://wa.me/${esc(c.phone)}?text=${hello}">WhatsApp</a><a class="btn ghost sm" href="tel:+${esc(c.phone)}">Позвонить</a>` : ''}
      ${c.instagram ? `<a ${ext} href="https://instagram.com/${esc(c.instagram)}">Instagram</a>` : ''}
      ${c.tiktok ? `<a ${ext} href="https://www.tiktok.com/@${esc(c.tiktok)}">TikTok</a>` : ''}
    </div>
    <div class="row" style="margin-top:12px"><label for="crmStage" style="margin:0">Этап</label>
      <select id="crmStage" data-crm-stage="${c.id}" data-was="${c.stage}" style="width:auto">${crmOptions(crmMeta.stages, c.stage)}</select>
      ${c.lost_reason ? `<span class="muted small">Причина: ${esc(c.lost_reason)}</span>` : ''}</div>
    ${c.user_id ? `<p class="small">Заказов: <b>${c.orders}</b> · доставлено: <b>${c.delivered}</b> · выручка: <b>${money(c.revenue)}</b>${c.last_order_at ? ` · последний заказ ${date(c.last_order_at)}` : ''}</p>` : ''}
    ${c.sleeping ? `<p class="unpaid small">Не заказывает уже ${c.idle_days} дн. Стоит написать.</p>` : ''}

    <h4>Задачи</h4>
    ${tasks.map((t) => `<div class="task"><div>${esc(t.title)}<div class="small ${crmLate(t.due_at, now) ? 'late' : 'muted'}">${crmDue(t.due_at)}</div></div>
      <button class="btn ghost sm" data-act="crmDone" data-id="${t.id}" data-contact="${c.id}">Готово</button></div>`).join('')}
    <form data-form="crmTask" data-id="${c.id}"><div class="row">
      <input name="title" aria-label="Задача" value="Перезвонить" maxlength="200" required style="flex:1;min-width:150px">
      <input name="due_at" aria-label="Срок" type="datetime-local" value="${tomorrow}" required style="width:auto">
      <button class="btn sm">Добавить</button></div><div class="err"></div></form>

    <h4>Заметки и история</h4>
    <form data-form="crmNote" data-id="${c.id}" class="stack">
      <textarea name="body" aria-label="Заметка" placeholder="О чём договорились?" maxlength="2000" required></textarea>
      <div class="row"><select name="kind" aria-label="Тип записи" style="width:auto">${crmOptions(CRM_KINDS, 'note')}</select><button class="btn sm">Записать</button></div>
      <div class="err"></div></form>
    <ul class="timeline">${events.map((e) => `<li><span class="muted">${date(e.created_at)}${e.actor ? ` · ${esc(e.actor)}` : ''}</span><br>${CRM_KINDS[e.kind] ? `<b>${CRM_KINDS[e.kind]}:</b> ` : ''}<span style="white-space:pre-wrap">${esc(e.body)}</span></li>`).join('')}</ul>

    ${orders.length ? `<h4>Последние заказы</h4><div class="scroll"><table class="table">${orders.map((o) => `<tr><td>${esc(o.code)}</td><td>${badge(o)}</td><td>${esc(o.address)}</td><td>${date(o.created_at)}</td></tr>`).join('')}</table></div>` : ''}

    <details style="margin-top:16px"><summary>Изменить данные</summary>
      ${c.user_id ? '<p class="small muted">Имя, телефон и магазин клиент меняет в своём кабинете.</p>' : ''}
      <form data-form="crmEdit" data-id="${c.id}" class="fields" style="margin-top:12px">${crmFields(c)}
        <div class="full err"></div><div class="full row"><button class="btn sm">Сохранить</button>
        ${!c.user_id && S.user.role === 'admin' ? `<button type="button" class="btn bad sm" data-act="crmDelete" data-id="${c.id}">Удалить лид</button>` : ''}</div></form></details>
  </div>`);
}
actions.crmOpen = (d) => crmShow(d.id);
actions.crmDone = async (d) => {
  await api('POST', `/crm/tasks/${d.id}/done`);
  if (d.contact) { crmDirty = true; await crmShow(d.contact); } else reload();
};
actions.crmDelete = async (d) => {
  if (!confirm('Удалить лид вместе с заметками и задачами?')) return;
  await api('DELETE', '/crm/contacts/' + d.id); crmDirty = true; $dlg.close();
};
const crmSave = (method, path) => async (f, form) => { await api(method, `/crm/contacts/${form.dataset.id}${path}`, f); crmDirty = true; await crmShow(form.dataset.id); };
forms.crmTask = crmSave('POST', '/tasks');
forms.crmNote = crmSave('POST', '/notes');
forms.crmEdit = crmSave('PATCH', '');
$dlg.addEventListener('close', () => { if (crmDirty) { crmDirty = false; if (S.tab === 'crm') reload(); } });

// ---------- смена этапа: список в карточке или перетаскивание ----------
async function crmMove(id, stage) {
  let lost_reason;
  if (stage === 'lost') { lost_reason = prompt('Причина отказа'); if (lost_reason === null) return false; }
  await api('PATCH', '/crm/contacts/' + id, { stage, lost_reason });
  return true;
}
document.addEventListener('change', async (e) => {
  const sel = e.target.closest('[data-crm-stage]');
  if (!sel) return;
  try {
    if (await crmMove(sel.dataset.crmStage, sel.value)) { crmDirty = true; await crmShow(sel.dataset.crmStage); } else sel.value = sel.dataset.was;
  } catch (err) { sel.value = sel.dataset.was; toast(err.message); }
});
let crmDrag = null;
const crmCol = (e) => crmDrag && e.target.closest?.('.board .col');
const crmClear = () => document.querySelectorAll('.col.over').forEach((c) => c.classList.remove('over'));
document.addEventListener('dragstart', (e) => {
  const el = e.target.closest?.('.lead');
  if (!el) return;
  crmDrag = { id: el.dataset.id, from: el.closest('.col').dataset.stage };
  e.dataTransfer.setData('text/plain', el.dataset.id); // нужно Firefox
});
document.addEventListener('dragover', (e) => { const col = crmCol(e); crmClear(); if (col) { e.preventDefault(); col.classList.add('over'); } });
document.addEventListener('dragend', () => { crmDrag = null; crmClear(); });
document.addEventListener('drop', async (e) => {
  const col = crmCol(e);
  if (!col) return;
  e.preventDefault();
  const { id, from } = crmDrag;
  if (col.dataset.stage === from) return;
  try { if (await crmMove(id, col.dataset.stage)) reload(); } catch (err) { toast(err.message); }
});
