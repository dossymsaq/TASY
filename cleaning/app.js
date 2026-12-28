const SETTINGS = JSON.parse(document.querySelector('#settings').textContent);
CONFIG.phone = SETTINGS.phone;
for (const s of CONFIG.services) s.price = SETTINGS.prices[s.id];
let lang = 'kk';
const t = (kk) => (lang === 'ru' && RU[kk]) || kk;
let applySettings; // admin.js сақтаған соң шақырады

{
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => document.querySelectorAll(s);
  const S = CONFIG.services;
  const money = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0') + '\u00a0₸';
  const icon = (n) => `<svg><use href="#i-${n}"/></svg>`;
  const wa = (text) => `https://wa.me/${CONFIG.phone}?text=${encodeURIComponent(text)}`;
  const photo = (s) => `<img src="img/${s.img}.webp" alt="" style="object-position:${s.pos}">`;

  $('#cards').innerHTML = S.map((s) => `<article>${photo(s)}<div><h3>${s.name}</h3><a class="btn" data-ask="${s.id}" target="_blank" rel="noopener" aria-label="${s.name}: тапсырыс беру">Тапсырыс беру</a></div></article>`).join('');
  $('#mini').innerHTML = [...S, ...S].map((s) => `<span>${photo(s)}<i>${s.name}<b>Тапсырыс</b></i></span>`).join('');
  $('#inc').innerHTML = S.map((s) => `<article><h3>${s.name}</h3><p>${s.about}</p><ul>${s.list.map((x) => `<li>${icon('check')}${x}</li>`).join('')}</ul></article>`).join('');
  $('#rates').innerHTML = S.map((s) => `<a href="#order" data-pick="${s.id}"><span>${s.name}</span><b><span data-price="${s.id}"></span><small> / ${s.unit}</small></b></a>`).join('');
  $('#opts').innerHTML = S.map((s) => `<label><input type="radio" name="svc" id="svc-${s.id}" value="${s.id}"><span>${s.name}</span></label>`).join('');

  $('#a-rows').innerHTML = S.map((s) => `<label for="a-${s.id}"><span>${s.name}</span><input id="a-${s.id}" type="number" inputmode="numeric" min="1" max="1000000" step="1"><small>₸ / ${s.unit}</small></label>`).join('');

  // Байланыс
  function contacts() {
    const num = CONFIG.phone.replace(/^(\d)(\d{3})(\d{3})(\d\d)(\d\d)$/, '+$1 $2 $3 $4 $5');
    $$('[data-num]').forEach((e) => { e.textContent = num; });
    $$('[data-tel]').forEach((e) => { e.href = 'tel:+' + CONFIG.phone; });
    $$('[data-wa]').forEach((e) => { e.href = wa(t('Сәлеметсіз бе! Тазалауға тапсырыс бергім келеді.')); e.target = '_blank'; e.rel = 'noopener'; });
    S.forEach((s) => { $(`[data-ask=${s.id}]`).href = wa(`${t('Сәлеметсіз бе! Тазалауға тапсырыс бергім келеді.')}\n${t('Қызмет')}: ${t(s.name)}`); });
    $('#rev').href = wa(t('Сәлеметсіз бе! A-CLASS cleaning туралы пікірім:') + ' ');
    S.forEach((s) => { $(`[data-price=${s.id}]`).textContent = money(s.price); });
  }

  // Тапсырыс: сома мен хабарлама өріс өзгерген сайын жаңарады
  const KEY = 'aclass-order';
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  $('#day').min = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const current = () => S.find((s) => $('#svc-' + s.id).checked);

  const size = (s) => (s.unit === 'м²' ? 'Ауданы, м²' : 'Терезе саны');

  function update() {
    const s = current();
    const qty = Math.min(2000, Math.max(0, Math.round(+$('#qty').value || 0)));
    $('#qlabel').textContent = t(size(s));
    $('#total').textContent = qty ? money(qty * s.price) : t('Көлемін жазыңыз');
    const day = $('#day').value.split('-').reverse().join('.');
    $('#send').href = wa([
      t('Сәлеметсіз бе! Тазалауға тапсырыс бергім келеді.'),
      `${t('Қызмет')}: ${t(s.name)}`,
      qty && `${t(size(s))}: ${qty}`,
      qty && `${t('Шамамен')}: ${money(qty * s.price)}`,
      day && `${t('Күні')}: ${day}`,
      $('#addr').value.trim() && `${t('Мекенжай')}: ${$('#addr').value.trim()}`,
      $('#who').value.trim() && `${t('Аты')}: ${$('#who').value.trim()}`,
    ].filter(Boolean).join('\n'));
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ svc: s.id, qty: $('#qty').value, who: $('#who').value, day: $('#day').value, addr: $('#addr').value }));
    } catch { /* сақтау қолжетімсіз болса да форма жұмыс істейді */ }
  }
  function pick(id) {
    const s = S.find((x) => x.id === id) || S[0];
    const old = current();
    $('#svc-' + s.id).checked = true;
    if (!old || old.unit !== s.unit) $('#qty').value = s.start;
    update();
  }
  let draft = null;
  try { draft = JSON.parse(sessionStorage.getItem(KEY)); } catch { /* бос */ }
  pick(draft?.svc);
  if (draft) { for (const k of ['qty', 'who', 'day', 'addr']) $('#' + k).value = draft[k] ?? ''; update(); }

  let unit = current().unit;
  $('#order').addEventListener('input', (e) => {
    if (e.target.name === 'svc' && current().unit !== unit) $('#qty').value = current().start;
    unit = current().unit;
    update();
  });
  $('#order').addEventListener('submit', (e) => e.preventDefault());
  $$('[data-step]').forEach((b) => b.addEventListener('click', () => {
    const step = current().unit === 'м²' ? 5 : 1;
    $('#qty').value = Math.min(2000, Math.max(1, (+$('#qty').value || 0) + step * b.dataset.step));
    update();
  }));
  document.addEventListener('click', (e) => {
    const p = e.target.closest('[data-pick]');
    if (p) { pick(p.dataset.pick); unit = current().unit; }
    if (!e.target.closest('#more') || e.target.closest('#more nav')) $('#more').open = false;
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('#more').open = false; });

  // Дейін/кейін
  $('#cut').addEventListener('input', (e) => $('#slider').style.setProperty('--x', e.target.value + '%'));

  // Іздеу
  const pages = [...$$('#more nav a[href^="#"]')].map((a) => ({ name: a.textContent, href: a.getAttribute('href'), text: a.textContent, ru: RU[a.textContent] }));
  const all = [...S.map((s) => ({ name: s.name, href: '#order', id: s.id, text: [s.name, s.about, ...s.list].join(' '), ru: [s.name, s.about, ...s.list].map((x) => RU[x]).join(' ') })), ...pages];
  function hits() {
    const q = $('#q').value.trim().toLowerCase();
    const r = all.filter((x) => (x.text + ' ' + x.ru).toLowerCase().includes(q));
    $('#hits').innerHTML = r.map((x) => `<a href="${x.href}"${x.id ? ` data-pick="${x.id}"` : ''}>${t(x.name)}${icon('right')}</a>`).join('') || `<p>${t('Ештеңе табылмады. Басқа сөзбен іздеп көріңіз.')}</p>`;
  }
  $('#find').addEventListener('click', () => { $('#q').value = ''; hits(); $('#dlg').showModal(); $('#q').focus(); });
  $('#q').addEventListener('input', hits);
  $('#dlg').addEventListener('click', (e) => { if (e.target.id === 'dlg' || e.target.closest('a')) $('#dlg').close(); });

  // Тіл: қазақша түпнұсқаны есте сақтап, мәтінді орнында ауыстырады
  const source = new WeakMap();
  const ATTRS = ['alt', 'aria-label', 'placeholder'];
  function translate() {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.data.trim() || n.parentElement.closest('script,.lang')) continue;
      if (!source.has(n)) source.set(n, n.data);
      const kk = source.get(n);
      n.data = kk.replace(kk.trim(), () => t(kk.trim()));
    }
    for (const k of ATTRS) $$(`[${k}]`).forEach((e) => {
      const key = 'kk' + k;
      e[key] ??= e.getAttribute(k);
      e.setAttribute(k, t(e[key]));
    });
    $$('[data-ask]').forEach((e) => { e.setAttribute('aria-label', `${t(S.find((s) => s.id === e.dataset.ask).name)}: ${t('Тапсырыс беру')}`); });
  }
  function setLang(l) {
    lang = l;
    document.documentElement.lang = l;
    translate();
    contacts();
    update();
    $$('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.lang === l));
    dispatchEvent(new Event('resize')); // мәтін ұзындығы өзгерді: қозғалыс орындарын қайта есептеу
  }
  $$('[data-lang]').forEach((b) => b.addEventListener('click', () => {
    setLang(b.dataset.lang);
    try { localStorage.setItem('aclass-lang', lang); } catch { /* қолжетімсіз */ }
  }));
  let saved = null;
  try { saved = localStorage.getItem('aclass-lang'); } catch { /* қолжетімсіз */ }
  setLang(saved === 'ru' ? 'ru' : 'kk');

  applySettings = (d) => {
    CONFIG.phone = d.phone;
    S.forEach((s) => { s.price = d.prices[s.id]; });
    contacts();
    update();
  };
}
