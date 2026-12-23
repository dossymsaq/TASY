// Ортақ құралдар: тіл, қауіпсіз шаблон, API, пішін.
export const S = { user: null, school: '', contact: '', lang: 'kk', nav: 0 };
try { S.lang = localStorage.getItem('lang') === 'ru' ? 'ru' : 'kk'; } catch {}
export const T = (kk, ru) => (S.lang === 'ru' ? ru : kk);
export function setLang(l) { S.lang = l; try { localStorage.setItem('lang', l); } catch {} document.documentElement.lang = l; }

// html`...` барлық мәнді экрандайды; тек басқа html`...` бөлігі сол күйі қойылады
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const put = (v) => (v instanceof Safe ? v.s : Array.isArray(v) ? v.map(put).join('') : v === null || v === undefined || v === false ? '' : esc(v));
export const html = (p, ...v) => new Safe(p.reduce((s, x, i) => s + put(v[i - 1]) + x));

export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
export const main = () => $('#main');
export function math(el) {
  window.renderMathInElement?.(el, { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }], throwOnError: false, ignoredTags: ['script', 'style', 'textarea', 'input', 'select', 'option'] });
}
export function show(view, el = main()) { el.innerHTML = String(view); math(el); return el; }

export async function api(method, url, body, type) {
  let res;
  const nav = S.nav;
  try {
    res = await fetch('/api' + url, { method, headers: { 'X-Lang': S.lang, ...(body !== undefined ? { 'Content-Type': type || 'application/json' } : {}) }, body: body === undefined ? undefined : type ? body : JSON.stringify(body) });
  } catch { throw Object.assign(new Error(T('Интернет байланысы жоқ. Қосылған соң қайталаңыз', 'Нет интернета. Повторите, когда появится связь')), { offline: true }); }
  const data = await res.json().catch(() => ({}));
  // Беттен шығып кеткен соң келген жауап жаңа бетті баспауы керек
  if (method === 'GET' && nav !== S.nav) return new Promise(() => {});
  if (!res.ok) throw Object.assign(new Error(data.error || T('Серверде қате шықты', 'Ошибка на сервере')), { status: res.status });
  return data;
}
let timer;
export function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(timer); timer = setTimeout(() => t.classList.remove('on'), 3500); }
export const go = (h) => { if (location.hash === h) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = h; };
export const reload = () => dispatchEvent(new HashChangeEvent('hashchange'));

// Түймені басқанда: қайталап басудан қорғау және қатені көрсету
export function on(sel, fn, el = main()) {
  $$(sel, el).forEach((b) => b.addEventListener('click', async (e) => {
    if (b.tagName === 'BUTTON') { e.preventDefault(); b.disabled = true; }
    try { await fn(b, e); } catch (x) { toast(x.message); } finally { b.disabled = false; }
  }));
}
export function onForm(sel, fn, el = main()) {
  const f = $(sel, el); if (!f) return;
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('.err', f), btn = $('button[type=submit]', f), v = {};
    for (const i of f.elements) if (i.name) { if (i.type === 'checkbox') v[i.name] = i.checked; else if (i.type !== 'radio' || i.checked) v[i.name] = i.value; }
    if (err) err.textContent = '';
    btn.disabled = true;
    try { await fn(v, f); } catch (x) { if (err) { err.textContent = x.message; err.scrollIntoView({ block: 'nearest' }); } else toast(x.message); } finally { btn.disabled = false; }
  });
}
// Порталдың өз терезесі: ask — иә/жоқ, tell — хабарлама
function dialog(msg, cancel) {
  return new Promise((done) => {
    const d = document.createElement('dialog');
    d.innerHTML = String(html`<p class="pre">${msg}</p><div class="row"><button value="ok">${cancel ? T('Иә', 'Да') : T('Жақсы', 'Хорошо')}</button>${cancel ? html`<button class="ghost" value="">${T('Жоқ', 'Нет')}</button>` : ''}</div>`);
    $$('button', d).forEach((b) => (b.onclick = () => d.close(b.value)));
    d.onclose = () => { d.remove(); done(d.returnValue === 'ok'); };
    document.body.append(d); d.showModal();
  });
}
export const ask = (msg) => dialog(msg, true);
export const tell = (msg) => dialog(msg, false);

export const TARGET = { nis: ['НЗМ (НИШ)', 'НИШ'], rfmsh: ['РФММ (РФМШ)', 'РФМШ'], bil: ['БИЛ', 'БИЛ'], english: ['Ағылшын тілі', 'Английский язык'], ielts: ['IELTS', 'IELTS'], other: ['Басқа', 'Другое'] };
export const LANGS = { kk: 'Қазақша', ru: 'Русский', en: 'English' };
export const target = (t) => T(...(TARGET[t] || [t, t]));
export const gradeName = (g) => (g ? T(`${g}-сынып`, `${g} класс`) : T('Барлық сынып', 'Все классы'));
export const money = (n) => new Intl.NumberFormat('ru-RU').format(n) + ' ₸';
export const date = (ms) => {
  const d = new Date(ms), p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const toLocal = (ms) => { if (!ms) return ''; const d = new Date(ms); return new Date(ms - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 16); };
export const fromLocal = (s) => (s ? new Date(s).getTime() : null);
export const phoneFmt = (p) => p.replace(/^7(\d{3})(\d{3})(\d{2})(\d{2})$/, '+7 $1 $2 $3 $4');
export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
export const options = (list, cur) => list.map(([v, t]) => html`<option value="${v}" ${String(v) === String(cur ?? '') ? html`selected` : ''}>${t}</option>`);
export const gradeOptions = (cur) => options([['', T('Барлығы', 'Все')], ...Array.from({ length: 11 }, (_, i) => [i + 1, gradeName(i + 1)])], cur);
export const weak = (topics) => topics.filter((t) => t.correct / t.total < 0.8);
export const topicBars = (topics) => topics.map((t) => html`<div class="bar ${t.correct / t.total < 0.6 ? 'low' : ''}"><span>${t.topic} <span class="mute small">${t.subject}</span></span><i style="--p:${pct(t.correct, t.total)}%"></i><span class="num small">${t.correct} / ${t.total}</span></div>`);
export function embed(url) {
  let m;
  if ((m = url.match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/))) return `https://www.youtube-nocookie.com/embed/${m[1]}`;
  if ((m = url.match(/^https:\/\/(?:www\.)?vimeo\.com\/(\d+)(?:\/(\w+))?/))) return `https://player.vimeo.com/video/${m[1]}` + (m[2] ? `?h=${m[2]}` : '');
  if ((m = url.match(/^https:\/\/kinescope\.io\/(?:embed\/)?([\w-]+)/))) return `https://kinescope.io/embed/${m[1]}`;
  return null;
}
export const LETTERS = 'ABCDEFGH';
export function resultView(r) {
  const p = pct(r.score, r.max_score);
  return html`<section class="two"><div><h2>${T('Тақырып бойынша', 'По темам')}</h2>${topicBars(r.topics)}</div>
    <div><p class="score">${r.score}<span class="mute" style="font-size:1.4rem;font-weight:500"> / ${r.max_score}</span></p><p>${p}%, ${date(r.submitted_at)}</p></div></section>
    ${r.items ? html`<section><h2>${T('Қатемен жұмыс', 'Работа над ошибками')}</h2>${r.items.map(reviewItem)}</section>`
      : html`<p class="empty">${r.test.review === 'after_close' ? T(`Дұрыс жауаптар ${date(r.test.closes_at)} кейін ашылады.`, `Правильные ответы откроются после ${date(r.test.closes_at)}.`) : T('Бұл тесттің жауаптарын мұғалім сабақта талдайды.', 'Ответы этого теста учитель разберёт на уроке.')}</p>`}`;
}
function reviewItem(i, n) {
  const has = (k) => (i.type === 'multi' ? (i.given || []).includes(k) : i.given === k);
  return html`<div class="item"><p><b>${n + 1}.</b> <span class="${i.correct ? 'green' : 'red'}">${i.correct ? T('Дұрыс', 'Верно') : i.given === null || i.given === '' ? T('Жауап берілмеген', 'Без ответа') : T('Қате', 'Неверно')}</span> <span class="mute small">${i.topic}</span></p>
    <div class="pre">${i.body}</div>${i.image ? html`<img src="${i.image}" alt="">` : ''}
    ${i.options.length ? html`<div class="opts ${i.type}">${i.options.map((o, k) => html`<div class="opt" style="cursor:default"><span class="bub ${i.answer.includes(k) ? 'ok' : has(k) ? 'no' : ''}">${LETTERS[k]}</span><span>${o}${has(k) ? html` <span class="mute small">${T('оқушының жауабы', 'ответ ученика')}</span>` : ''}</span></div>`)}</div>`
      : html`<p style="margin-top:.75rem">${T('Берілген жауап', 'Ответ')}: <b>${i.given || '—'}</b>. ${T('Дұрысы', 'Верно')}: <b class="green">${i.answer.join(' / ')}</b></p>`}
    ${i.explanation ? html`<div class="exp pre">${i.explanation}</div>` : ''}</div>`;
}
export function lessonBody(l) {
  const e = l.video_url && embed(l.video_url);
  return html`${e ? html`<iframe class="video" src="${e}" title="${l.title}" allow="fullscreen; encrypted-media; picture-in-picture" allowfullscreen></iframe>` : l.video_url ? html`<p><a class="btn" target="_blank" rel="noopener" href="${l.video_url}">${T('Видеоны ашу', 'Открыть видео')}</a></p>` : ''}
    ${l.body ? html`<section class="pre" style="max-width:70ch">${l.body}</section>` : ''}${l.file_url ? html`<p><a target="_blank" href="${l.file_url}">${T('Қосымша материалды ашу', 'Открыть материалы')}</a></p>` : ''}`;
}

export const progressView = (k) => html`<section class="two"><div>
    ${k.missed.length ? html`<h3 class="red">${T('Өткізіп алған тесттер', 'Пропущенные тесты')}</h3><ul class="list" style="margin-bottom:1.5rem">${k.missed.map((m) => html`<li><div class="t">${m.title} <span class="mute small">${m.course}</span></div><span class="small">${date(m.closes_at)}</span></li>`)}</ul>` : ''}
    <h3>${T('Тест нәтижелері', 'Результаты тестов')}</h3>${k.results.length ? html`<div class="wrap"><table><tr><th>${T('Тест', 'Тест')}</th><th>${T('Күні', 'Дата')}</th><th>${T('Балл', 'Балл')}</th><th>%</th></tr>${k.results.map((r) => html`<tr><td>${S.user.role === 'parent' ? r.title : html`<a href="#/staff/attempt/${r.id}">${r.title}</a>`}<div class="mute small">${r.course}</div></td><td class="num">${date(r.submitted_at)}</td><td class="num">${r.score} / ${r.max_score}</td><td class="num">${pct(r.score, r.max_score)}</td></tr>`)}</table></div>` : html`<p class="mute">${T('Әлі тест тапсырмаған.', 'Тестов ещё не сдавал(а).')}</p>`}</div>
  <div><h3>${T('Курстары', 'Курсы')}</h3>${k.courses.map((c) => html`<p>${c.title}<br><span class="mute small">${c.status === 'active' ? T(`${c.lessons} сабақтың ${c.done}-і өтілді`, `Пройдено уроков: ${c.done} из ${c.lessons}`) : T('Растауды күтуде', 'Ждёт подтверждения')}</span></p>`)}
    ${weak(k.topics).length ? html`<h3>${T('Әлсіз тақырыптар', 'Слабые темы')}</h3>${topicBars(weak(k.topics).slice(0, 6))}` : ''}</div></section>`;
