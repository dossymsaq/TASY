import { translate, accountName, operationTitle, dayMonth } from './i18n.mjs';

// ---------- язык ----------
let lang = localStorage.getItem('sandyq-lang') || (navigator.languages?.some((l) => l.startsWith('kk')) ? 'kk' : 'ru');
const t = (s, params) => translate(lang, s, params);
const accName = (a) => accountName(lang, a.kind, a.name);
function applyLang() { document.documentElement.lang = lang; document.title = t('Sandyq — учебный онлайн-банк'); }
applyLang();

const $ = (sel, root = document) => root.querySelector(sel);
const app = $('#app'); const dialog = $('#dialog');

// ---------- безопасные шаблоны: всё, что не помечено html``, экранируется ----------
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const part = (v) => (v instanceof Safe ? v.s : Array.isArray(v) ? v.map(part).join('') : v == null || v === false ? '' : esc(v));
const html = (s, ...vals) => new Safe(s.reduce((out, chunk, i) => out + part(vals[i - 1]) + chunk));
const render = (el, tpl) => { el.innerHTML = part(tpl); };

// ---------- утилиты ----------
const SIGN = { KZT: '₸', USD: '$', EUR: '€' };
const nf = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const nf2 = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (minor, cur = 'KZT') => `${(minor % 100 ? nf2 : nf).format(minor / 100).replace('-', '−')}\u00a0${SIGN[cur]}`;
const signed = (minor, cur) => (minor > 0 ? '+' : '') + money(minor, cur);
const toMinor = (s) => { const v = String(s).replace(/\s/g, '').replace(',', '.'); return /^\d{1,9}(\.\d{1,2})?$/.test(v) ? Math.round(Number(v) * 100) : 0; };
const phoneFmt = (p) => `+${p[0]} ${p.slice(1, 4)} ${p.slice(4, 7)} ${p.slice(7, 9)} ${p.slice(9)}`;
const cardFmt = (n) => n.replace(/(\d{4})(?=\d)/g, '$1 ');
const time = (iso) => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
function day(iso) {
  const d = new Date(iso); const ago = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 864e5);
  if (ago < 2) return [t('Сегодня'), t('Вчера')][Math.max(ago, 0)];
  return dayMonth(lang, d) + (d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : '');
}
let toastTimer;
function toast(msg) { clearTimeout(toastTimer); $('#toast').textContent = msg; toastTimer = setTimeout(() => { $('#toast').textContent = ''; }, 4000); }

async function api(method, url, body) {
  let res;
  try { res = await fetch('/api' + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); }
  catch { throw new Error(t('Нет связи с банком. Проверьте интернет и повторите')); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && me) { me = null; if (dialog.open) dialog.close(); gate(); toast('Сеанс закончился. Войдите снова'); }
    throw new Error(t(data.error || 'Банк не ответил. Попробуйте ещё раз'));
  }
  return data;
}

// Отправка формы: блокирует кнопку и показывает ошибку рядом с ней
function onSubmit(form, run) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button[type=submit]', form); const err = $('.error', form);
    if (btn.disabled) return;
    err.textContent = ''; btn.disabled = true;
    try { await run(Object.fromEntries(new FormData(form))); }
    catch (x) { err.textContent = x.message; }
    finally { btn.disabled = false; }
  });
}
function openDialog(tpl, wire) {
  render(dialog, tpl);
  $('[data-close]', dialog)?.addEventListener('click', () => dialog.close());
  wire?.();
  dialog.showModal();
}
// Подтверждение денег. Ключ создаётся один раз на окно: повтор после обрыва связи не спишет дважды
function confirmMoney({ title, facts, button, url, body, done }) {
  const key = crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  openDialog(html`<form><h2 id="dialog-title">${title}</h2>
    <dl class="facts">${facts.filter(([, v]) => v).map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>
    <p class="error" role="alert"></p>
    <div class="actions"><button class="btn" type="submit">${button}</button><button class="btn line" type="button" data-close>${t('Отмена')}</button></div></form>`,
  () => onSubmit($('form', dialog), async () => { await api('POST', url, { ...body, key }); dialog.close(); toast(done); location.hash === '#/' ? route() : (location.hash = '#/'); }));
}

let me = null;
const convert = (amount, from, to) => (from === to ? amount : Math.floor(amount * me.rates[from].buy / me.rates[to].sell));

// ---------- переключатель языка ----------
const langSwitch = () => html`<div class="lang" role="group" aria-label="${t('Язык')}">${[['kk', 'Қаз', 'Қазақша'], ['ru', 'Рус', 'Русский']].map(([id, short, full]) => html`<button type="button" lang="${id}" data-lang="${id}" title="${full}" aria-label="${full}" aria-pressed="${id === lang}">${short}</button>`)}</div>`;
function wireLang(redraw) {
  app.querySelectorAll('[data-lang]').forEach((b) => { b.onclick = async () => {
    if (b.dataset.lang === lang) return;
    lang = b.dataset.lang; localStorage.setItem('sandyq-lang', lang); applyLang(); toast('');
    await redraw(); $(`[data-lang=${lang}]`)?.focus();
  }; });
}

// ---------- вход ----------
let inviteOnly = true;
const inviteFromLink = () => location.hash.match(/^#\/invite\/([\w-]+)$/)?.[1] || '';
const codeFmt = (c) => `${c.slice(0, 5)}-${c.slice(5)}`;
function gate(mode = inviteFromLink() ? 'register' : 'login') {
  const reg = mode === 'register';
  render(app, html`<div class="gate">
    <section class="front"><span class="brand"><img src="/icon.svg" alt="">Sandyq</span>
      <div><h1>${t('Ваши деньги в своём сундуке')}</h1><p>${t('Sandyq — учебный банк. Счета, переводы, обмен и копилки работают по-настоящему, а деньги в нём виртуальные.')}</p></div>
      <div class="band"></div></section>
    <section class="form"><div class="stack">${langSwitch()}<h2>${reg ? t('Открыть счёт') : t('Вход в банк')}</h2>
      <form>${reg && inviteOnly && html`<label>${t('Код приглашения')}<input name="invite" required maxlength="20" autocomplete="off" autocapitalize="characters" value="${inviteFromLink()}"><span class="hint">${t('Его выдаёт администратор банка. Код одноразовый')}</span></label>`}
        ${reg && html`<label>${t('Имя')}<input name="first_name" autocomplete="given-name" required maxlength="50"></label>
        <label>${t('Фамилия')}<input name="last_name" autocomplete="family-name" required maxlength="50"></label>`}
        <label>${t('Телефон')}<input name="phone" type="tel" autocomplete="username" placeholder="+7 701 000 00 00" required></label>
        <label>${t('Пароль')}<input name="password" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" required minlength="${reg ? 8 : 1}">
          ${reg && html`<span class="hint">${t('От 8 символов. Не используйте пароль от настоящего банка')}</span>`}</label>
        <p class="error" role="alert"></p><button class="btn" type="submit">${reg ? t('Открыть счёт') : t('Войти')}</button></form>
      <button class="link" id="swap">${reg ? t('У меня уже есть счёт') : t('Открыть новый счёт')}</button></div></section></div>`);
  wireLang(() => gate(mode));
  $('#swap').onclick = () => gate(reg ? 'login' : 'register');
  onSubmit($('form', app), async (d) => { await api('POST', reg ? '/auth/register' : '/auth/login', d); location.hash = '#/'; await route(); });
}

// ---------- каркас ----------
const PAGES = [['', 'Главная', home], ['transfer', 'Переводы', transfer], ['pay', 'Платежи', pay], ['history', 'История', history], ['card', 'Карта', card]];
function shell(current, body) {
  const isClient = me.user.role === 'client';
  render(app, html`<div class="${isClient ? 'client' : 'admin'}"><header class="top"><a class="brand" href="#/"><img src="/icon.svg" alt="">Sandyq</a>
    <nav class="nav" aria-label="${t('Разделы')}">${isClient && PAGES.map(([id, name]) => html`<a href="#/${id}" ${id === current ? html`aria-current="page"` : ''}>${t(name)}</a>`)}</nav>
    ${langSwitch()}<button class="link" id="logout">${t('Выйти')}</button></header>
    <p class="notice">${t('Учебный банк: деньги виртуальные, перевести их в настоящий банк нельзя.')}</p><main>${body}</main></div>`);
  wireLang(route);
  $('#logout').onclick = async () => { try { await api('POST', '/auth/logout', {}); me = null; toast(''); gate(); } catch (e) { toast(e.message); } };
}
let turn = 0;
async function route() {
  const mine = ++turn;
  try {
    const next = await api('GET', '/me');
    if (mine !== turn) return;
    me = next;
    if (me.user.role === 'admin') return await admin(() => mine === turn);
    const [id, query] = location.hash.replace(/^#\//, '').split('?');
    const page = PAGES.find(([p]) => p === id) || PAGES[0];
    await page[2](new URLSearchParams(query), () => mine === turn);
  } catch (e) {
    if (mine !== turn) return;
    if (!me) return gate();
    toast(e.message);
  }
}

// ---------- операции ----------
function opsList(items) {
  const days = [];
  for (const o of items) { const d = day(o.created_at); if (days.at(-1)?.d !== d) days.push({ d, list: [] }); days.at(-1).list.push(o); }
  return days.map(({ d, list }) => html`<h3 class="day">${d}</h3><ul class="ops">${list.map((o) => html`<li><b>${operationTitle(lang, o.type, o.title)}</b>
    <span class="sum ${o.amount > 0 ? 'gain' : ''}">${signed(o.amount, o.currency)}</span>
    <span class="soft">${o.note || accountName(lang, o.account_kind, o.account_name)}</span><span class="soft sum">${time(o.created_at)}</span></li>`)}</ul>`);
}

// ---------- главная ----------
const shut = () => localStorage.getItem('sandyq-shut') === '1';
async function home(_, alive) {
  const { items } = await api('GET', '/history');
  if (!alive()) return;
  const hidden = shut();
  shell('', html`<div class="two"><section class="chest ${hidden ? 'shut' : ''}" aria-label="${t('Мои счета')}">
    <div class="lid"><p>${t('{name}, в сундуке', { name: me.user.first_name })}</p><strong class="total">${hidden ? t('Закрыто') : money(me.total_kzt)}</strong><div class="band"></div>
      <button class="clasp" aria-label="${hidden ? t('Открыть сундук и показать суммы') : t('Закрыть сундук и скрыть суммы')}" title="${hidden ? t('Показать суммы') : t('Скрыть суммы')}">
        <svg viewBox="0 0 88 88" aria-hidden="true"><circle cx="44" cy="44" r="42" fill="#17194a"/><circle cx="44" cy="44" r="36" fill="#f5b325"/><path d="M44 14l24 30-24 30-24-30z" fill="#c21e4e"/><g class="key"><circle cx="44" cy="44" r="13" fill="#fff"/><path d="M41 34h6v20h-6z" fill="#17194a"/></g></svg></button></div>
    <div class="drawers">${me.accounts.map((a) => html`<details class="drawer" name="drawer"><summary><span class="name">${accName(a)}</span><span class="bal">${money(a.balance, a.currency)}</span>
      ${a.kind === 'goal' && html`<progress max="${a.target}" value="${a.balance}" aria-label="${t('Накоплено')}"></progress><span class="goal">${a.balance >= a.target ? t('Цель собрана') : t('Осталось {a} из {b}', { a: money(a.target - a.balance), b: money(a.target) })}</span>`}</summary>
      <div class="inside">${a.kind === 'goal'
        ? html`<a class="btn tight" href="#/transfer?mode=own&to=${a.id}">${t('Отложить')}</a><a class="btn tight line" href="#/transfer?mode=own&from=${a.id}">${t('Забрать')}</a>`
        : html`<a class="btn tight" href="#/transfer?from=${a.id}">${t('Перевести')}</a><a class="btn tight line" href="#/transfer?mode=own&from=${a.id}">${t('Между своими')}</a>`}
        <a class="btn tight line" href="#/history?account=${a.id}">${t('Операции')}</a></div></details>`)}
      <button class="add">${t('Добавить счёт или копилку')}</button></div></section>
    <section><div class="head"><h2>${t('Последние операции')}</h2><a class="link" href="#/history">${t('Вся история')}</a></div>${hidden ? html`<p class="soft">${t('Скрыты, пока сундук закрыт.')}</p>` : opsList(items.slice(0, 6))}</section></div>`);
  $('.clasp').onclick = () => { localStorage.setItem('sandyq-shut', shut() ? '0' : '1'); home(_, alive).then(() => $('.clasp')?.focus()).catch((e) => toast(e.message)); };
  $('.add').onclick = addAccount;
}
function addAccount() {
  const free = ['USD', 'EUR'].filter((c) => !me.accounts.some((a) => a.kind === 'main' && a.currency === c));
  openDialog(html`<form><h2 id="dialog-title">${t('Что открыть?')}</h2>
    <label>${t('Вид счёта')}<select name="what"><option value="goal">${t('Копилка на цель')}</option>${free.map((c) => html`<option value="${c}">${c === 'USD' ? t('Счёт в долларах') : t('Счёт в евро')}</option>`)}</select></label>
    <label data-goal>${t('На что копите')}<input name="name" maxlength="40" placeholder="${t('Поездка на Алаколь')}"></label>
    <label data-goal>${t('Сколько нужно, ₸')}<input name="target" inputmode="decimal" placeholder="250 000"></label>
    <p class="error" role="alert"></p><div class="actions"><button class="btn" type="submit">${t('Открыть')}</button><button class="btn line" type="button" data-close>${t('Отмена')}</button></div></form>`, () => {
    const form = $('form', dialog);
    form.what.onchange = () => form.querySelectorAll('[data-goal]').forEach((el) => { el.hidden = form.what.value !== 'goal'; el.style.display = el.hidden ? 'none' : ''; });
    onSubmit(form, async (d) => { await api('POST', '/accounts', d.what === 'goal' ? { kind: 'goal', name: d.name, target: d.target } : { currency: d.what }); dialog.close(); toast(d.what === 'goal' ? t('Копилка открыта') : t('Счёт открыт')); await route(); });
  });
}

// ---------- переводы ----------
const options = (list, selected) => list.map((a) => html`<option value="${a.id}" ${a.id === Number(selected) ? 'selected' : ''}>${accName(a)}: ${money(a.balance, a.currency)}</option>`);
function transfer(q) {
  const own = q.get('mode') === 'own'; const mains = me.accounts.filter((a) => a.kind === 'main');
  const acc = (id) => me.accounts.find((a) => a.id === Number(id));
  const fromId = Number(q.get('from')) || mains.find((a) => a.id !== Number(q.get('to'))).id;
  const toId = Number(q.get('to')) || me.accounts.find((a) => a.id !== fromId)?.id;
  shell('transfer', html`<div class="two"><section class="stack"><h1>${t('Переводы')}</h1>
    <div class="seg"><button data-mode="" aria-pressed="${!own}">${t('Человеку')}</button><button data-mode="own" aria-pressed="${own}">${t('Между своими')}</button></div>
    ${own && me.accounts.length < 2 ? html`<p>${t('Пока у вас один счёт. Откройте счёт в валюте или копилку на главной, и здесь появится перевод между ними.')}</p><a class="btn" href="#/">${t('На главную')}</a>` : html`
    <form class="panel"><label>${t('Откуда')}<select name="from">${options(own ? me.accounts : mains, fromId)}</select></label>
      ${own ? html`<label>${t('Куда')}<select name="to">${options(me.accounts, toId)}</select></label>`
        : html`<label>${t('Кому')}<input name="to" inputmode="tel" required placeholder="${t('Телефон или номер карты Sandyq')}" autocomplete="off"></label>`}
      <label>${t('Сумма')}<input class="sum" name="amount" inputmode="decimal" required placeholder="0" autocomplete="off"><span class="hint" id="quote" aria-live="polite"></span></label>
      ${!own && html`<label>${t('Сообщение')}<input name="note" maxlength="100" placeholder="${t('Необязательно')}"></label>`}
      <p class="error" role="alert"></p><button class="btn" type="submit">${t('Продолжить')}</button></form>`}</section>
    <section class="stack"><h2>${t('Курс обмена')}</h2><dl class="facts">${['USD', 'EUR'].map((c) => html`<div><dt>${c === 'USD' ? t('Доллар') : t('Евро')}</dt><dd>${t('покупка {a}, продажа {b}', { a: nf.format(me.rates[c].buy / 100), b: nf.format(me.rates[c].sell / 100) })}</dd></div>`)}</dl>
      <p class="soft small">${t('Курс условный. Переводы людям и платежи: до {a} за 24 часа. Между своими счетами лимита нет.', { a: money(me.daily_limit) })}</p></section></div>`);
  app.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => { location.hash = b.dataset.mode ? '#/transfer?mode=own' : '#/transfer'; }; });
  const form = $('form', app); if (!form) return;
  const quote = () => {
    const from = acc(form.from.value); const sum = toMinor(form.amount.value); const to = own ? acc(form.to.value) : null;
    $('#quote').textContent = to && to.currency !== from.currency && sum ? t('Вы получите {a}', { a: money(convert(sum, from.currency, to.currency), to.currency) }) : t('Валюта: {a}', { a: SIGN[from.currency] });
  };
  form.addEventListener('input', quote); quote();
  onSubmit(form, async (d) => {
    const from = acc(d.from); const sum = toMinor(d.amount);
    if (!sum) throw new Error(t('Введите сумму числом, например 1500 или 1500,50'));
    if (sum > from.balance) throw new Error(t('На счёте только {a}', { a: money(from.balance, from.currency) }));
    if (own) {
      const to = acc(d.to);
      if (to === from) throw new Error(t('Выберите два разных счёта'));
      return confirmMoney({ title: t('Проверьте перевод'), url: '/transfer/own', body: d, button: t('Перевести {a}', { a: money(sum, from.currency) }), done: t('Перевод выполнен'),
        facts: [[t('Откуда'), accName(from)], [t('Куда'), accName(to)], [t('Спишем'), money(sum, from.currency)], [t('Зачислим'), money(convert(sum, from.currency, to.currency), to.currency)]] });
    }
    const { name } = await api('POST', '/recipient', { to: d.to });
    confirmMoney({ title: t('Проверьте перевод'), url: '/transfer', body: d, button: t('Перевести {a}', { a: money(sum, from.currency) }), done: t('Перевод отправлен: {name}', { name }),
      facts: [[t('Кому'), name], [t('Номер'), d.to], [t('Откуда'), accName(from)], [t('Сумма'), money(sum, from.currency)], [t('Комиссия'), t('нет')], [t('Сообщение'), d.note]] });
  });
}

// ---------- платежи ----------
function pay(q) {
  const service = me.services.find((s) => s.id === q.get('service')) || me.services[0];
  const kzt = me.accounts.find((a) => a.kind === 'main' && a.currency === 'KZT');
  shell('pay', html`<div class="stack"><h1>${t('Платежи')}</h1><div class="two">
    <div class="services">${me.services.map((s) => html`<button data-id="${s.id}" aria-pressed="${s === service}">${t(s.name)}</button>`)}</div>
    <form class="panel"><h2>${t(service.name)}</h2>
      ${me.card.frozen && html`<p class="error">${t('Карта заморожена.')} <a href="#/card">${t('Разморозьте её')}</a>${t(', чтобы платить.')}</p>`}
      <label>${t(service.field)}<input name="ref" inputmode="tel" required placeholder="${t(service.hint)}" autocomplete="off"></label>
      <label>${t('Сумма, ₸')}<input class="sum" name="amount" inputmode="decimal" required placeholder="0" autocomplete="off"><span class="hint">${t('Доступно {a}', { a: money(kzt.balance) })}</span></label>
      <p class="error" role="alert" id="pay-error"></p><button class="btn" type="submit">${t('Продолжить')}</button></form></div></div>`);
  app.querySelectorAll('[data-id]').forEach((b) => { b.onclick = () => { location.hash = `#/pay?service=${b.dataset.id}`; }; });
  onSubmit($('form', app), async (d) => {
    const sum = toMinor(d.amount);
    if (!new RegExp(service.pattern).test(d.ref.replace(/[\s()-]/g, ''))) throw new Error(t('Проверьте поле «{f1}»: {f2}', { f1: t(service.field), f2: t(service.hint) }));
    if (!sum) throw new Error(t('Введите сумму числом, например 1500 или 1500,50'));
    if (sum > kzt.balance) throw new Error(t('На счёте только {a}', { a: money(kzt.balance) }));
    confirmMoney({ title: t('Проверьте платёж'), url: '/pay', body: { ...d, service: service.id }, button: t('Оплатить {a}', { a: money(sum) }), done: t('Платёж выполнен'),
      facts: [[t('Услуга'), t(service.name)], [t(service.field), d.ref], [t('Сумма'), money(sum)], [t('Комиссия'), t('нет')]] });
  });
}

// ---------- история ----------
async function history(q, alive) {
  const account = q.get('account') || '';
  const load = (before) => api('GET', `/history?${new URLSearchParams({ ...(account && { account }), ...(before && { before }) })}`);
  let [{ items, more }, { items: spend }] = await Promise.all([load(), api('GET', '/spending')]);
  if (!alive()) return;
  const max = Math.max(...spend.map((s) => s.total), 1);
  shell('history', html`<div class="stack"><div class="head"><h1>${t('История')}</h1><a class="btn line tight" href="/api/statement.csv?lang=${lang}" download>${t('Скачать выписку')}</a></div><div class="two">
    <section><label>${t('Счёт')}<select id="acc"><option value="">${t('Все счета')}</option>${me.accounts.map((a) => html`<option value="${a.id}" ${String(a.id) === account ? 'selected' : ''}>${accName(a)}</option>`)}</select></label>
      <div id="list"></div><button class="btn line" id="more">${t('Показать ещё')}</button></section>
    <section class="panel stack"><h2>${t('Расходы за 30 дней')}</h2>${spend.length ? html`<dl class="spend">${spend.map((s) => html`<div><dt>${t(s.name)}</dt><dd>${money(s.total)}</dd><progress max="${max}" value="${s.total}" aria-hidden="true"></progress></div>`)}</dl>`
      : html`<p class="soft">${t('Здесь появятся платежи и переводы людям.')}</p>`}</section></div></div>`);
  const draw = () => { render($('#list'), items.length ? opsList(items) : html`<p class="day">${t('По этому счёту ещё нет операций.')}</p>`); $('#more').style.display = more ? '' : 'none'; };
  draw();
  $('#acc').onchange = (e) => { location.hash = e.target.value ? `#/history?account=${e.target.value}` : '#/history'; };
  $('#more').onclick = async (e) => {
    e.target.disabled = true;
    try { const next = await load(items.at(-1).id); if (!alive()) return; items = items.concat(next.items); more = next.more; draw(); }
    catch (x) { toast(x.message); } finally { e.target.disabled = false; }
  };
}

// ---------- карта ----------
function card() {
  const c = me.card; let open = false;
  shell('card', html`<div class="stack"><h1>${t('Карта')}</h1><div class="two"><div class="plastic ${c.frozen ? 'frozen' : ''}"><div class="bank">Sandyq <span>${c.frozen ? t('Заморожена') : t('Учебная карта')}</span></div>
      <div class="num"></div><div class="foot"><span>${me.user.first_name} ${me.user.last_name}</span><span>${c.expires}</span></div><div class="band"></div></div>
    <section class="stack"><p>${t('По номеру карты вам могут перевести деньги другие клиенты Sandyq. С неё же оплачиваются услуги.')}</p>
      <div class="actions"><button class="btn line" id="show">${t('Показать номер')}</button><button class="btn line" id="copy">${t('Скопировать номер')}</button></div>
      <h2>${c.frozen ? t('Карта заморожена') : t('Заморозка')}</h2><p class="soft">${t('Пока карта заморожена, с неё нельзя платить и на неё нельзя перевести по номеру. Переводы по телефону работают.')}</p>
      <div><button class="btn" id="freeze">${c.frozen ? t('Разморозить карту') : t('Заморозить карту')}</button></div>
      <p class="soft small">${t('Телефон для переводов:')} <span class="nowrap">${phoneFmt(me.user.phone)}</span></p></section></div></div>`);
  const draw = () => { $('.num').textContent = open ? cardFmt(c.number) : `•••• •••• •••• ${c.number.slice(-4)}`; $('#show').textContent = open ? t('Скрыть номер') : t('Показать номер'); };
  draw();
  $('#show').onclick = () => { open = !open; draw(); };
  $('#copy').onclick = async () => { try { await navigator.clipboard.writeText(c.number); toast('Номер скопирован'); } catch { open = true; draw(); toast('Скопируйте номер с карты вручную'); } };
  $('#freeze').onclick = async (e) => {
    e.target.disabled = true;
    try { await api('POST', '/card/freeze', { frozen: !c.frozen }); toast(c.frozen ? t('Карта разморожена') : t('Карта заморожена')); await route(); }
    catch (x) { e.target.disabled = false; toast(x.message); }
  };
}

// ---------- администратор ----------
async function admin(alive) {
  const d = await api('GET', '/admin');
  if (!alive()) return;
  shell('admin', html`<div class="stack"><h1>${t('Управление банком')}</h1>
    <section class="panel stack"><h2>${t('Деньги клиентов')}</h2>${d.held.length ? html`<div class="held">${d.held.map((h) => html`<div><strong>${money(h.total, h.currency)}</strong></div>`)}</div>` : html`<p class="soft">${t('Клиентов ещё нет.')}</p>`}
      <p class="${d.reconcile.ok ? 'gain' : 'error'}">${d.reconcile.ok ? t('Книга сходится: остатки совпадают с проводками.') : t('Книга не сходится. Проверьте счета: {f}', { f: d.reconcile.drift.join(', ') || t('сумма проводок не равна нулю') })}</p></section>
    <section class="panel"><h2>${t('Клиенты')}</h2><div class="scroll"><table><thead><tr><th>${t('Имя')}</th><th>${t('Телефон')}</th><th class="r">${t('Счёт в тенге')}</th><th></th></tr></thead><tbody>${d.clients.map((c) => html`<tr>
      <td>${c.first_name} ${c.last_name}${!c.active && html`<br><span class="error small">${t('Заблокирован')}</span>`}</td><td class="nowrap">${phoneFmt(c.phone)}</td><td class="r nowrap">${money(c.balance)}</td>
      <td class="r nowrap"><button class="btn tight" data-topup="${c.id}">${t('Пополнить')}</button> <button class="btn tight line" data-active="${c.id}">${c.active ? t('Заблокировать') : t('Разблокировать')}</button></td></tr>`)}</tbody></table></div></section>
    <section class="panel stack"><div class="head"><h2>${t('Приглашения')}</h2><button class="btn tight" id="invite">${t('Пригласить')}</button></div>
      ${!inviteOnly && html`<p class="soft">${t('Сейчас регистрация открыта для всех, код не нужен.')}</p>`}
      ${d.invites.length ? html`<ul class="ops">${d.invites.map((i) => html`<li><b>${i.note || t('Без имени')}</b><span class="sum">${codeFmt(i.code)}</span>
        <span class="soft">${t('Действует до: {a}', { a: dayMonth(lang, new Date(i.expires_at)) })}</span><span class="actions"><button class="link small" data-share="${i.code}">${t('Ссылка')}</button><button class="link small" data-revoke="${i.id}">${t('Отозвать')}</button></span></li>`)}</ul>` : html`<p class="soft">${t('Действующих приглашений нет.')}</p>`}</section>
    <section class="panel"><h2>${t('Журнал действий')}</h2>${d.log.length ? html`<ul class="ops">${d.log.map((l) => html`<li><b>${t(l.action)}${l.first_name && `: ${l.first_name} ${l.last_name}`}</b><span class="sum">${l.detail}</span><span class="soft">${day(l.created_at)}, ${time(l.created_at)}</span></li>`)}</ul>` : html`<p class="soft">${t('Пополнения и блокировки появятся здесь.')}</p>`}</section></div>`);
  const share = (code) => openDialog(html`<form><h2 id="dialog-title">${t('Приглашение готово')}</h2><p>${t('Отправьте эту ссылку человеку лично. По ней можно открыть один счёт.')}</p>
    <label>${t('Ссылка')}<input name="link" readonly value="${`${location.origin}/#/invite/${codeFmt(code)}`}"></label><p>${t('Код: {a}', { a: codeFmt(code) })}</p>
    <p class="error" role="alert"></p><div class="actions"><button class="btn" type="submit">${t('Скопировать ссылку')}</button><button class="btn line" type="button" data-close>${t('Закрыть')}</button></div></form>`, () => {
    const form = $('form', dialog);
    onSubmit(form, async ({ link }) => {
      try { await navigator.clipboard.writeText(link); } catch { form.link.select(); throw new Error(t('Скопируйте выделенную ссылку вручную')); }
      dialog.close(); toast(t('Ссылка скопирована'));
    });
  });
  $('#invite').onclick = () => openDialog(html`<form><h2 id="dialog-title">${t('Новое приглашение')}</h2><label>${t('Для кого')}<input name="note" maxlength="60" placeholder="${t('Необязательно')}"><span class="hint">${t('Видите только вы. Приглашение действует 7 дней')}</span></label>
    <p class="error" role="alert"></p><div class="actions"><button class="btn" type="submit">${t('Создать приглашение')}</button><button class="btn line" type="button" data-close>${t('Отмена')}</button></div></form>`, () => onSubmit($('form', dialog), async (body) => {
    const { code } = await api('POST', '/admin/invites', body); dialog.close(); await route(); share(code);
  }));
  app.querySelectorAll('[data-share]').forEach((b) => { b.onclick = () => share(b.dataset.share); });
  app.querySelectorAll('[data-revoke]').forEach((b) => { b.onclick = async () => {
    b.disabled = true;
    try { await api('POST', `/admin/invites/${b.dataset.revoke}/revoke`, {}); toast(t('Приглашение отозвано')); await route(); }
    catch (x) { b.disabled = false; toast(x.message); }
  }; });
  const find = (id) => d.clients.find((c) => c.id === Number(id));
  app.querySelectorAll('[data-topup]').forEach((b) => { b.onclick = () => {
    const c = find(b.dataset.topup);
    openDialog(html`<form><h2 id="dialog-title">${t('Пополнить счёт: {name}', { name: `${c.first_name} ${c.last_name}` })}</h2><label>${t('Сумма, ₸')}<input class="sum" name="amount" inputmode="decimal" required></label>
      <p class="error" role="alert"></p><div class="actions"><button class="btn" type="submit">${t('Продолжить')}</button><button class="btn line" type="button" data-close>${t('Отмена')}</button></div></form>`, () => onSubmit($('form', dialog), async ({ amount }) => {
      const sum = toMinor(amount); if (!sum) throw new Error(t('Введите сумму числом, например 1500'));
      dialog.close();
      confirmMoney({ title: t('Проверьте пополнение'), url: `/admin/clients/${c.id}/topup`, body: { amount }, button: t('Пополнить на {a}', { a: money(sum) }), done: t('Счёт пополнен'), facts: [[t('Клиент'), `${c.first_name} ${c.last_name}`], [t('Сумма'), money(sum)]] });
    }));
  }; });
  app.querySelectorAll('[data-active]').forEach((b) => { b.onclick = async () => {
    const c = find(b.dataset.active); b.disabled = true;
    try { await api('POST', `/admin/clients/${c.id}/active`, { active: !c.active }); toast(c.active ? t('Клиент заблокирован') : t('Клиент разблокирован')); await route(); }
    catch (x) { b.disabled = false; toast(x.message); }
  }; });
}

window.addEventListener('hashchange', () => { if (dialog.open) dialog.close(); if (me) route().then(() => window.scrollTo(0, 0)); else if (inviteFromLink()) gate(); });
api('GET', '/auth/options').then((o) => { inviteOnly = o.invite_required; }).catch(() => {}).then(route);
