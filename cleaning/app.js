{
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => document.querySelectorAll(s);
  const S = CONFIG.services;
  const money = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0') + '\u00a0₸';
  const icon = (n) => `<svg><use href="#i-${n}"/></svg>`;
  const wa = (text) => `https://wa.me/${CONFIG.phone}?text=${encodeURIComponent(text)}`;
  const photo = (s) => `<img src="img/${s.img}.webp" alt="" style="object-position:${s.pos}">`;

  $('#cards').innerHTML = S.map((s) => `<article>${photo(s)}<div><h3>${s.name}</h3><a class="btn" href="#order" data-pick="${s.id}" aria-label="${s.name}: тапсырыс беру">Тапсырыс беру</a></div></article>`).join('');
  $('#mini').innerHTML = S.slice(0, 3).map((s) => `<span>${photo(s)}<i>${s.name}<b>Тапсырыс</b></i></span>`).join('');
  $('#inc').innerHTML = S.map((s) => `<article><h3>${s.name}</h3><p>${s.about}</p><ul>${s.list.map((x) => `<li>${icon('check')}${x}</li>`).join('')}</ul></article>`).join('');
  $('#rates').innerHTML = S.map((s) => `<a href="#order" data-pick="${s.id}"><span>${s.name}</span><b>${money(s.price)}<small> / ${s.unit}</small></b></a>`).join('');
  $('#opts').innerHTML = S.map((s) => `<label><input type="radio" name="svc" id="svc-${s.id}" value="${s.id}"><span>${s.name}</span></label>`).join('');

  // Байланыс
  const num = CONFIG.phone.replace(/^(\d)(\d{3})(\d{3})(\d\d)(\d\d)$/, '+$1 $2 $3 $4 $5');
  $$('[data-num]').forEach((e) => { e.textContent = num; });
  $$('[data-tel]').forEach((e) => { e.href = 'tel:+' + CONFIG.phone; });
  $$('[data-wa]').forEach((e) => { e.href = wa('Сәлеметсіз бе! Тазалауға тапсырыс бергім келеді.'); e.target = '_blank'; e.rel = 'noopener'; });
  $('#rev').href = wa('Сәлеметсіз бе! A-CLASS cleaning туралы пікірім: ');

  // Тапсырыс: сома мен хабарлама өріс өзгерген сайын жаңарады
  const KEY = 'aclass-order';
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  $('#day').min = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const current = () => S.find((s) => $('#svc-' + s.id).checked);

  function update() {
    const s = current();
    const qty = Math.min(2000, Math.max(0, Math.round(+$('#qty').value || 0)));
    $('#qlabel').textContent = s.unit === 'м²' ? 'Ауданы, м²' : 'Терезе саны';
    $('#total').textContent = qty ? money(qty * s.price) : 'Көлемін жазыңыз';
    const day = $('#day').value.split('-').reverse().join('.');
    $('#send').href = wa([
      'Сәлеметсіз бе! Тазалауға тапсырыс бергім келеді.',
      `Қызмет: ${s.name}`,
      qty && `Көлемі: ${qty} ${s.unit}`,
      qty && `Шамамен: ${money(qty * s.price)}`,
      day && `Күні: ${day}`,
      $('#addr').value.trim() && `Мекенжай: ${$('#addr').value.trim()}`,
      $('#who').value.trim() && `Аты: ${$('#who').value.trim()}`,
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
  const pages = [...$$('#more nav a[href^="#"]')].map((a) => ({ name: a.textContent, href: a.getAttribute('href'), text: a.textContent }));
  const all = [...S.map((s) => ({ name: s.name, href: '#order', id: s.id, text: [s.name, s.about, ...s.list].join(' ') })), ...pages];
  function hits() {
    const q = $('#q').value.trim().toLowerCase();
    const r = all.filter((x) => x.text.toLowerCase().includes(q));
    $('#hits').innerHTML = r.map((x) => `<a href="${x.href}"${x.id ? ` data-pick="${x.id}"` : ''}>${x.name}${icon('right')}</a>`).join('') || '<p>Ештеңе табылмады. Басқа сөзбен іздеп көріңіз.</p>';
  }
  $('#find').addEventListener('click', () => { $('#q').value = ''; hits(); $('#dlg').showModal(); $('#q').focus(); });
  $('#q').addEventListener('input', hits);
  $('#dlg').addEventListener('click', (e) => { if (e.target.id === 'dlg' || e.target.closest('a')) $('#dlg').close(); });
}
