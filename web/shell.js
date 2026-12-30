// Каркас личных кабинетов: боковое меню, верхняя панель, тема, подсказки графиков
const ICONS = {
  dash: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.500 2.400 6.500 6M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500c2.200.8 3.500 2.900 3.500 5.500"/>',
  user: '<circle cx="12" cy="8" r="3.800"/><path d="M4.500 20.500c0-4 3.300-6.500 7.500-6.500s7.500 2.500 7.500 6.500"/>',
  userPlus: '<circle cx="9.500" cy="8" r="3.500"/><path d="M3 20c0-3.600 2.900-6 6.500-6s6.500 2.400 6.500 6M19 6v6M16 9h6"/>',
  orders: '<path d="M5 8h14l1 12.500H4zM8.500 10.500V7a3.500 3.500 0 0 1 7 0v3.500"/>',
  couriers: '<circle cx="6" cy="17.500" r="2.500"/><circle cx="18" cy="17.500" r="2.500"/><path d="M8.500 17.500h7l-2-9H10M15 5h2.500l1.500 9.500M3 11h5.500"/>',
  shield: '<path d="M12 3l7.500 3v5.500c0 4.500-3 8-7.500 9.500-4.500-1.500-7.500-5-7.500-9.500V6z"/>',
  chat: '<path d="M4 5h16v11.500H11L6.500 20v-3.500H4zM8.500 11h.01M12 11h.01M15.500 11h.01"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.200 2.200M16.200 16.200l2.200 2.200M5.600 18.400l2.200-2.200M16.200 7.800l2.200-2.200"/>',
  moon: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z"/>',
  exit: '<path d="M14 4H5v16h9M10 12h11M17.500 8.500L21 12l-3.500 3.500"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>',
  bell: '<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4"/>',
  menu: '<path d="M4 7h16M4 12h16M9 17h11"/>',
  arrow: '<path d="M7 17L17 7M8.500 7H17v8.500"/>',
  upload: '<path d="M12 15.500V4M7.500 8L12 3.500 16.500 8M4 14.500V20h16v-5.500"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.500-3.500L4 9M4 4.500V9h4.500M4 13a8 8 0 0 0 14.500 3.500L20 15M20 19.500V15h-4.500"/>',
  plus: '<circle cx="12" cy="12" r="8.500"/><path d="M12 8.500v7M8.500 12h7"/>',
  box: '<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>',
  store: '<path d="M4 10v10h16V10M3 10l2-6h14l2 6zM9.500 20v-5.500h5V20"/>',
  pin: '<path d="M12 21c4.500-4.500 7-8 7-11a7 7 0 0 0-14 0c0 3 2.500 6.500 7 11z"/><circle cx="12" cy="10" r="2.500"/>',
  layers: '<path d="M12 3.500l8.500 4.500L12 12.500 3.500 8zM3.500 12l8.500 4.500 8.500-4.500M3.500 16l8.500 4.500 8.500-4.500"/>',
};
const icon = (k) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;
const TAB_ICONS = { dash: 'dash', crm: 'users', orders: 'orders', couriers: 'couriers', users: 'shield', tickets: 'chat', support: 'chat', new: 'plus', available: 'box', mine: 'couriers', done: 'clock', profile: 'gear' };
const avatar = (name) => `<span class="ava" aria-hidden="true">${esc(String(name || '?').replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/).slice(0, 2).map((w) => [...w][0] || '').join('').toUpperCase() || '?')}</span>`;

const $rail = document.getElementById('rail');
const $top = document.getElementById('staffTop');
const railBtn = (k, i, t) => `<button data-act="tab" data-k="${k}" title="${t}" aria-label="${t}">${icon(i)}<span>${t}</span></button>`;
function renderShell() {
  const u = S.user;
  if (!document.body.classList.contains('shell') || $rail.dataset.user !== String(u.id)) {
    const team = isStaff();
    document.body.classList.add('shell');
    document.body.classList.toggle('team', team);
    $rail.dataset.user = u.id;
    const tabs = TABS[u.role].filter(([k]) => k !== 'profile');
    $rail.innerHTML = `<a class="mark" href="/" aria-label="TASY, басты бет">TASY</a>
      <div class="group">${tabs.map(([k, t]) => railBtn(k, TAB_ICONS[k], t)).join('')}</div>
      <div class="group">${railBtn('profile', 'gear', 'Профиль')}</div><div class="grow"></div>
      <div class="group"><button data-act="theme" title="Түсті ауыстыру" aria-label="Түсті ауыстыру">${icon('moon')}<span>Түсті ауыстыру</span></button>
      <button class="exit" data-act="logout" title="Шығу" aria-label="Шығу">${icon('exit')}<span>Шығу</span></button></div>`;
    $top.innerHTML = `<span class="mark-m">TASY</span>
      ${team ? `<form class="find" data-form="staffSearch" role="search">${icon('search')}<input name="q" aria-label="Клиент іздеу" placeholder="Клиент іздеу"></form>
      <button class="ib only-m" data-act="findToggle" aria-label="Іздеу">${icon('search')}</button>
      <button class="ib" data-act="tab" data-k="tickets" title="Сұрақтар" aria-label="Жауап күтіп тұрған сұрақтар">${icon('chat')}<span class="n" id="nTickets"></span></button>
      <button class="ib" data-act="bell" title="Қазіргі тапсырмалар" aria-label="Қазіргі тапсырмалар">${icon('bell')}<span class="n" id="nTasks"></span></button>` : '<span class="grow"></span>'}
      <div class="me">${avatar(u.name)}<div><b style="font-weight:500">${esc(u.name)}</b><div class="small muted">${ROLE_NAMES[u.role]}</div></div></div>
      <button class="ib only-m" data-act="menu" aria-label="Мәзір">${icon('menu')}</button>`;
  }
  $rail.querySelectorAll('[data-k]').forEach((b) => { const on = b.dataset.k === S.tab; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  document.body.classList.remove('menu');
}
const shellTitle = (tab) => `<div class="pagehead"><h1>${TABS[S.user.role].find(([k]) => k === tab)[1]}</h1></div>`;
const staffSearchValue = (v) => { $top.querySelector('.find input').value = v; };

async function staffCounts() {
  try {
    const [t, k] = await Promise.all([api('GET', '/crm/tasks'), api('GET', '/tickets?status=open')]);
    S.crmDue = t.due;
    document.getElementById('nTasks').textContent = t.due || '';
    document.getElementById('nTickets').textContent = k.tickets.length || '';
  } catch {}
}
actions.theme = () => { theme.dark = !theme.dark; };
actions.menu = () => { document.body.classList.toggle('menu'); };
actions.findToggle = () => { if ($top.classList.toggle('finding')) $top.querySelector('.find input').focus(); };
actions.bell = () => { crm.mode = 'tasks'; go('crm'); };
forms.staffSearch = async (f) => { Object.assign(crm, { q: f.q.trim(), stage: '', source: '', sleeping: '', mode: crm.mode === 'board' ? 'board' : 'list' }); go('crm'); };

// Подсказки на графиках
let $tip = null;
function tipHide() { $tip?.remove(); $tip = null; }
document.addEventListener('pointerover', (e) => {
  const el = e.target.closest?.('[data-tip]');
  tipHide();
  if (!el) return;
  $tip = Object.assign(document.createElement('div'), { id: 'tip', textContent: el.dataset.tip });
  document.body.append($tip);
  const r = el.getBoundingClientRect(), half = $tip.offsetWidth / 2 + 8;
  $tip.style.left = Math.min(innerWidth - half, Math.max(half, r.left + r.width / 2)) + 'px';
  $tip.style.top = Math.max(44, r.top) + 'px';
});
document.addEventListener('scroll', tipHide, true);
