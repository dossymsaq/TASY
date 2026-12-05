// Әкімші панелі: клиенттер, істер, тарифтер, заңнама базасы, сот практикасы.
const view = document.getElementById('view');
const dlg = document.getElementById('dlg');
const dlgForm = document.getElementById('dlg-form');
let tab = 'stats';

const TYPE_KK = { camera: 'Камера', police: 'Полиция', parking: 'Тұрақ', other: 'Басқа' };
const VERDICT_KK = { grounds: 'Негіз бар', weak: 'Дәлел керек', no_grounds: 'Негіз жоқ', pending: 'Талданбаған' };
const OUTCOME_KK = { cancelled: 'Қаулы жойылды', upheld: 'Күшінде қалды', changed: 'Өзгертілді' };

document.querySelectorAll('#tabs button').forEach((b) => b.addEventListener('click', () => {
  tab = b.dataset.tab;
  document.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('active', x === b));
  render();
}));

async function render() {
  view.innerHTML = '<p>Жүктелуде…</p>';
  try {
    await ({ stats, users, cases, tariffs, laws, court }[tab])();
  } catch (e) {
    view.innerHTML = `<div class="notice bad">Қате: ${esc(e.code || e.message)}</div>`;
  }
}

async function stats() {
  const s = await api('GET', '/api/admin/stats');
  const v = Object.fromEntries(s.verdicts.map((x) => [x.verdict, x.n]));
  view.innerHTML = `
    ${!s.ai_enabled ? '<div class="notice warn">OPENAI_API_KEY орнатылмаған — талдау тек заң ережелері бойынша жүргізіледі, суреттерден мәтін танылмайды.</div>' : ''}
    ${s.payment_mode === 'mock' ? '<div class="notice warn">Төлем тест режимінде (PAYMENT_MODE=mock) — нақты ақша алынбайды.</div>' : ''}
    ${s.laws.verified < s.laws.total ? `<div class="notice bad">Заңнама базасында ${s.laws.total - s.laws.verified} норма заңгер тексеруінен өтпеген. Іске қоспас бұрын әр норманы adilet.zan.kz бойынша тексеріп, «Тексерілді» белгісін қойыңыз.</div>` : ''}
    <div class="stats">
      <div class="stat"><b>${s.users.total}</b><span>Клиенттер (30 күнде +${s.users.month})</span></div>
      <div class="stat"><b>${s.cases.total}</b><span>Тексерілген айыппұлдар</span></div>
      <div class="stat"><b>${s.cases.complaints}</b><span>Дайын шағымдар</span></div>
      <div class="stat"><b>${fmtMoney(s.revenue.total)} ₸</b><span>Түсім (${s.revenue.n} төлем)</span></div>
      <div class="stat"><b>${s.laws.verified}/${s.laws.total}</b><span>Тексерілген нормалар</span></div>
    </div>
    <div class="grid2">
      <div class="panel"><h2>Қорытындылар</h2>${Object.keys(VERDICT_KK).map((k) => `<p>${VERDICT_KK[k]}: <b>${v[k] || 0}</b></p>`).join('')}</div>
      <div class="panel"><h2>Бұзушылық түрлері</h2>${s.byType.map((x) => `<p>${TYPE_KK[x.violation_type]}: <b>${x.n}</b></p>`).join('') || '<p class="hint">Дерек жоқ</p>'}</div>
    </div>`;
}

async function users(q = '') {
  const list = await api('GET', `/api/admin/users?q=${encodeURIComponent(q)}`);
  view.innerHTML = `
    <div class="panel">
      <input class="input" id="uq" placeholder="Телефон немесе аты бойынша іздеу" value="${esc(q)}" style="margin-bottom:12px">
      <div class="tbl-wrap"><table class="tbl">
        <tr><th>Телефон</th><th>Аты-жөні</th><th>Рөлі</th><th>Істер</th><th>Төлемдер</th><th>Тіркелген</th><th></th></tr>
        ${list.map((u) => `<tr>
          <td>+${esc(u.phone)}</td><td>${esc(u.full_name)}</td>
          <td>${u.role === 'admin' ? '<span class="badge ok">әкімші</span>' : 'клиент'}</td>
          <td>${u.cases}</td><td>${fmtMoney(u.paid)} ₸</td><td>${fmtDate(u.created_at)}</td>
          <td class="btn-row">
            <button class="btn btn-sm ${u.blocked ? 'btn-light' : 'btn-danger'}" data-block="${u.id}" data-val="${!u.blocked}">${u.blocked ? 'Бұғаттан шығару' : 'Бұғаттау'}</button>
            <button class="btn btn-sm btn-light" data-role="${u.id}" data-val="${u.role === 'admin' ? 'user' : 'admin'}">${u.role === 'admin' ? 'Әкімшіліктен алу' : 'Әкімші ету'}</button>
          </td></tr>`).join('')}
      </table></div>
    </div>`;
  const qi = view.querySelector('#uq');
  qi.addEventListener('change', () => users(qi.value));
  view.querySelectorAll('[data-block]').forEach((b) => b.addEventListener('click', async () => {
    await act(() => api('PATCH', `/api/admin/users/${b.dataset.block}`, { blocked: b.dataset.val === 'true' }));
    users(qi.value);
  }));
  view.querySelectorAll('[data-role]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Рөлді өзгертесіз бе?')) return;
    await act(() => api('PATCH', `/api/admin/users/${b.dataset.role}`, { role: b.dataset.val }));
    users(qi.value);
  }));
}

async function cases() {
  const list = await api('GET', '/api/admin/cases');
  view.innerHTML = `<div class="panel"><div class="tbl-wrap"><table class="tbl">
    <tr><th>#</th><th>Клиент</th><th>Түрі</th><th>Қаулы</th><th>Бап</th><th>Қорытынды</th><th>Мерзім</th><th>Төлем</th><th>Күні</th></tr>
    ${list.map((c) => `<tr>
      <td>${c.id}</td><td>+${esc(c.phone)}<br><small>${esc(c.full_name)}</small></td><td>${TYPE_KK[c.violation_type]}</td>
      <td>${esc(c.decree_number || '—')}</td><td>${esc(c.article || '—')}</td>
      <td><span class="badge ${esc(c.verdict || '')}">${VERDICT_KK[c.verdict || 'pending']}</span></td>
      <td>${fmtDate(c.deadline)}</td><td>${c.paid ? '<span class="badge ok">иә</span>' : '—'}</td><td>${fmtDate(c.created_at)}</td>
    </tr>`).join('')}
  </table></div></div>`;
}

async function tariffs() {
  const list = await api('GET', '/api/admin/tariffs');
  view.innerHTML = list.map((tr) => `
    <div class="panel" data-code="${esc(tr.code)}">
      <h2>${esc(tr.name_kk)} <small class="hint">(${esc(tr.code)})</small></h2>
      <div class="fields-grid">
        <label class="field"><span>Атауы (қаз.)</span><input class="input" name="name_kk" value="${esc(tr.name_kk)}"></label>
        <label class="field"><span>Атауы (орыс.)</span><input class="input" name="name_ru" value="${esc(tr.name_ru)}"></label>
        <label class="field"><span>Сипаттама (қаз.)</span><input class="input" name="desc_kk" value="${esc(tr.desc_kk)}"></label>
        <label class="field"><span>Сипаттама (орыс.)</span><input class="input" name="desc_ru" value="${esc(tr.desc_ru)}"></label>
        <label class="field"><span>Бағасы, ₸</span><input class="input" name="price" type="number" min="0" value="${tr.price}"></label>
        <label class="field"><span>Белсенді</span><select class="input" name="active"><option value="true" ${tr.active ? 'selected' : ''}>Иә</option><option value="false" ${tr.active ? '' : 'selected'}>Жоқ</option></select></label>
      </div>
      <button class="btn btn-dark btn-sm" data-save>Сақтау</button>
    </div>`).join('');
  view.querySelectorAll('[data-save]').forEach((b) => b.addEventListener('click', async () => {
    const p = b.closest('[data-code]');
    const body = {};
    p.querySelectorAll('[name]').forEach((i) => { body[i.name] = i.name === 'active' ? i.value === 'true' : i.value; });
    await act(() => api('PATCH', `/api/admin/tariffs/${p.dataset.code}`, body), 'Сақталды');
  }));
}

// ---------- Заңнама базасы ----------
const LAW_FORM = [
  ['ref_key', 'Кілт (латын, мыс. koap-592)'], ['source', 'Дереккөз', ['KoAP', 'PDD', 'NP_VS', 'OTHER']],
  ['article', 'Бап нөмірі'], ['part', 'Бөлігі'],
  ['title_kk', 'Атауы (қаз.)'], ['title_ru', 'Атауы (орыс.)'],
  ['summary_kk', 'Қысқаша мазмұны (қаз.)', 'textarea'], ['summary_ru', 'Қысқаша мазмұны (орыс.)', 'textarea'],
  ['source_url', 'Adilet сілтемесі (https://…)'], ['edition_date', 'Редакция күні', 'date'],
  ['effective_from', 'Күшіне енген күні', 'date'], ['effective_to', 'Күшін жойған күні', 'date'],
  ['tags', 'Тегтер (үтір арқылы)'], ['verified', 'Заңгер тексерді', 'checkbox'],
];

async function laws() {
  const list = await api('GET', '/api/admin/laws');
  view.innerHTML = `
    <div class="notice">ЖИ тек осы базадағы нормаларға сілтеме жасай алады. «Тексерілді» белгісін норманың мәтіні мен редакциясын adilet.zan.kz сайтында салыстырғаннан кейін ғана қойыңыз. Күшін жойған нормаға «Күшін жойған күні» көрсетіңіз — ол талдауға қосылмайды.</div>
    <div class="btn-row" style="margin-bottom:12px"><button class="btn btn-primary" id="add">+ Норма қосу</button><a class="btn btn-light" href="/api/admin/laws/checklist.docx">Заңгерге тексеру парағы (Word)</a></div>
    <div class="panel"><div class="tbl-wrap"><table class="tbl">
      <tr><th>Кілт</th><th>Дереккөз</th><th>Бап</th><th>Атауы</th><th>Редакция</th><th>Күйі</th><th></th></tr>
      ${list.map((l) => `<tr>
        <td><code>${esc(l.ref_key)}</code></td><td>${esc(l.source)}</td><td>${esc(l.article || '—')}</td>
        <td>${esc(l.title_kk)}${l.effective_to ? `<br><small class="hint">күшін жойған: ${fmtDate(l.effective_to)}</small>` : ''}</td>
        <td>${fmtDate(l.edition_date)}</td>
        <td>${l.verified ? '<span class="badge ok">тексерілген</span>' : '<span class="badge warn">тексерілмеген</span>'}</td>
        <td class="btn-row"><button class="btn btn-sm btn-light" data-edit="${l.id}">Өңдеу</button><button class="btn btn-sm btn-danger" data-del="${l.id}">Жою</button></td>
      </tr>`).join('')}
    </table></div></div>`;
  view.querySelector('#add').addEventListener('click', () => editDialog('Жаңа норма', LAW_FORM, { source: 'KoAP' }, (b) => api('POST', '/api/admin/laws', b), laws));
  view.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
    const l = list.find((x) => x.id === Number(b.dataset.edit));
    editDialog('Норманы өңдеу', LAW_FORM, { ...l, tags: (l.tags || []).join(', ') }, (body) => api('PUT', `/api/admin/laws/${l.id}`, body), laws);
  }));
  view.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Норманы жоясыз ба?')) return;
    await act(() => api('DELETE', `/api/admin/laws/${b.dataset.del}`));
    laws();
  }));
}

// ---------- Сот практикасы ----------
const COURT_FORM = [
  ['court', 'Сот атауы'], ['case_number', 'Іс нөмірі'], ['decision_date', 'Шешім күні', 'date'],
  ['article', 'КоАП бабы'], ['violation_type', 'Бұзушылық түрі', ['', 'camera', 'police', 'parking', 'other']],
  ['outcome', 'Нәтижесі', ['cancelled', 'upheld', 'changed']],
  ['summary_kk', 'Қысқаша мазмұны (қаз.)', 'textarea'], ['summary_ru', 'Қысқаша мазмұны (орыс.)', 'textarea'],
  ['source_url', 'Дереккөз сілтемесі (https://…, міндетті)'], ['verified', 'Тексерілді', 'checkbox'],
];

async function court() {
  const list = await api('GET', '/api/admin/court-cases');
  view.innerHTML = `
    <div class="notice">Тек нақты, жария дереккөзі бар сот шешімдерін енгізіңіз (мысалы, sud.gov.kz «Сот актілерінің банкі»). Ойдан құрастырылған немесе дереккөзсіз мысалдарды енгізуге болмайды.</div>
    <div class="btn-row" style="margin-bottom:12px"><button class="btn btn-primary" id="add">+ Сот шешімін қосу</button></div>
    <div class="panel">${list.length ? `<div class="tbl-wrap"><table class="tbl">
      <tr><th>Сот</th><th>Іс №</th><th>Күні</th><th>Бап</th><th>Нәтижесі</th><th>Күйі</th><th></th></tr>
      ${list.map((c) => `<tr>
        <td>${esc(c.court)}</td><td><a href="${esc(c.source_url)}" target="_blank" rel="noopener">${esc(c.case_number)}</a></td>
        <td>${fmtDate(c.decision_date)}</td><td>${esc(c.article || '—')}</td><td>${OUTCOME_KK[c.outcome]}</td>
        <td>${c.verified ? '<span class="badge ok">тексерілген</span>' : '<span class="badge warn">тексерілмеген</span>'}</td>
        <td class="btn-row"><button class="btn btn-sm btn-light" data-edit="${c.id}">Өңдеу</button><button class="btn btn-sm btn-danger" data-del="${c.id}">Жою</button></td>
      </tr>`).join('')}</table></div>` : '<p class="empty">Әзірге сот шешімдері енгізілмеген.</p>'}</div>`;
  view.querySelector('#add').addEventListener('click', () => editDialog('Жаңа сот шешімі', COURT_FORM, { outcome: 'cancelled' }, (b) => api('POST', '/api/admin/court-cases', b), court));
  view.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
    const c = list.find((x) => x.id === Number(b.dataset.edit));
    editDialog('Сот шешімін өңдеу', COURT_FORM, c, (body) => api('PUT', `/api/admin/court-cases/${c.id}`, body), court);
  }));
  view.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Жоясыз ба?')) return;
    await act(() => api('DELETE', `/api/admin/court-cases/${b.dataset.del}`));
    court();
  }));
}

// ---------- Көмекші ----------
function editDialog(title, fields, values, submit, after) {
  dlgForm.innerHTML = `<h2>${esc(title)}</h2>
    ${fields.map(([k, label, type]) => {
      const v = values[k] ?? '';
      if (Array.isArray(type)) return `<label class="field"><span>${label}</span><select class="input" name="${k}">${type.map((o) => `<option value="${o}" ${o === v ? 'selected' : ''}>${o || '—'}</option>`).join('')}</select></label>`;
      if (type === 'textarea') return `<label class="field"><span>${label}</span><textarea class="input" name="${k}">${esc(v)}</textarea></label>`;
      if (type === 'checkbox') return `<label class="field" style="display:flex;gap:10px;align-items:center"><input type="checkbox" name="${k}" ${v ? 'checked' : ''} style="width:20px;height:20px"> ${label}</label>`;
      return `<label class="field"><span>${label}</span><input class="input" type="${type || 'text'}" name="${k}" value="${esc(type === 'date' && v ? String(v).slice(0, 10) : v)}"></label>`;
    }).join('')}
    <div class="btn-row"><button class="btn btn-dark" value="save">Сақтау</button><button class="btn btn-light" value="cancel" formnovalidate>Бас тарту</button></div>`;
  dlgForm.onsubmit = async (e) => {
    if (e.submitter?.value !== 'save') return;
    e.preventDefault();
    const body = {};
    dlgForm.querySelectorAll('[name]').forEach((i) => { body[i.name] = i.type === 'checkbox' ? i.checked : i.value; });
    try {
      await submit(body);
      dlg.close();
      toast('Сақталды', 'ok');
      after();
    } catch (err) {
      toast('Қате: ' + (err.code || err.message), 'error');
    }
  };
  dlg.showModal();
}

async function act(fn, okMsg) {
  try {
    await fn();
    if (okMsg) toast(okMsg, 'ok');
  } catch (e) {
    toast('Қате: ' + (e.code || e.message), 'error');
  }
}

(async () => {
  await loadMe();
  renderHeader(document.getElementById('header'), {
    links: '<a href="/app">Кабинет</a><a href="/">Сайт</a>',
  });
  if (!Q.user) { location.href = '/app#/login'; return; }
  if (Q.user.role !== 'admin') { view.innerHTML = '<div class="notice bad">Бұл бетке тек әкімшілер кіре алады.</div>'; return; }
  render();
})();
