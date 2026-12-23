import { S, T, setLang, html, $, $$, show, api, toast, go, reload, on, onForm, ask, main, target, gradeName, gradeOptions, money, date, phoneFmt, topicBars, resultView, lessonBody, progressView, weak, LETTERS } from './core.js';
import { staffRoutes } from './staff.js';
import { icon, heroArt, dirArt } from './art.js';
import { animateKids } from './kids.js';

const wait = () => T('Жүктеліп жатыр…', 'Загрузка…');
let leave = null; // беттен шыққанда таймерді тоқтату

function header() {
  const r = S.user?.role, h = location.hash || '#/';
  const link = (href, text) => html`<a href="${href}" class="${h === href ? 'on' : ''}">${text}</a>`;
  show(html`<nav><a class="brand" href="#/"><img src="/icon.svg" alt="">${S.school}</a>
    ${r === 'teacher' || r === 'admin' ? html`${link('#/', T('Курстар', 'Курсы'))}${link('#/staff/questions', T('Сұрақ базасы', 'База вопросов'))}` : ''}
    ${r === 'admin' ? link('#/admin/users', T('Адамдар', 'Люди')) : ''}
    ${r === 'student' ? html`${link('#/', T('Менің оқуым', 'Моя учёба'))}${link('#/catalog', T('Курстар', 'Курсы'))}` : ''}
    ${!S.user && h === '#/' ? html`<button class="nav" data-to="dirs">${T('Бағыттар', 'Направления')}</button><button class="nav" data-to="courses">${T('Курстар', 'Курсы')}</button><button class="nav" data-to="services">${T('Мүмкіндіктер', 'Возможности')}</button>` : ''}
    <a class="cab" href="${S.user ? '#/account' : '#/login'}">${icon('user')}${S.user ? S.user.name : html`<span class="full">${T('Жеке кабинет', 'Личный кабинет')}</span><span class="short">${T('Кіру', 'Войти')}</span>`}</a>
    <span class="langs" role="group" aria-label="${T('Сайт тілі', 'Язык сайта')}">${[['kk', 'Қаз', 'ақша'], ['ru', 'Рус', 'ский']].map(([l, n, end]) => html`<button type="button" data-lang="${l}" lang="${l}" aria-label="${n + end}" aria-pressed="${String(S.lang === l)}">${n}<span>${end}</span></button>`)}</span></nav>`, $('#top'));
  $$('[data-to]').forEach((b) => (b.onclick = () => document.getElementById(b.dataset.to)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })));
  $$('.langs button').forEach((b) => (b.onclick = () => { if (b.dataset.lang === S.lang) return; if (leave) return toast(T('Тілді тест біткен соң ауыстырыңыз', 'Смените язык после теста')); setLang(b.dataset.lang); reload(); }));
}

// ---------- ашық беттер ----------
const courseList = (courses, btn) => (courses.length ? html`<ul class="list">${courses.map((c) => html`<li><div class="t"><b>${c.title}</b> <span class="tag">${target(c.target)}</span> <span class="tag">${gradeName(c.grade)}</span>
  ${c.description ? html`<div class="pre small">${c.description}</div>` : ''}${c.schedule ? html`<div class="mute small">${c.schedule}</div>` : ''}</div>
  ${c.price ? html`<span class="num">${money(c.price)}</span>` : ''}${btn(c)}</li>`)}</ul>`
  : html`<div class="empty"><p>${T('Курстар дайындалып жатыр. Тіркеліп қойсаңыз, ашылған кезде кабинетіңізден көресіз.', 'Курсы готовятся. Зарегистрируйтесь, и они появятся в вашем кабинете.')}</p></div>`);

async function landing() {
  const { courses } = await api('GET', '/courses');
  document.body.classList.add('land');
  const dirs = [['nis', T('Назарбаев Зияткерлік мектебі', 'Назарбаев Интеллектуальная школа'), '#d9ccff'], ['rfmsh', T('Физика-математика мектебі', 'Физико-математическая школа'), '#ffe9a8'], ['bil', T('Білім-инновация лицейі', 'Лицей «Білім-инновация»'), '#e6d8fb'], ['english', T('Нөлден бастап', 'С нуля'), '#cfd6ff'], ['ielts', T('Жоғары сыныптарға', 'Для старшеклассников'), '#fbdcea']];
  const service = (i, text) => html`<li>${icon(i)}<span>${text}</span></li>`;
  show(html`<div class="hero"><div class="copy"><h1>${T(html`НЗМ, РФММ және <span class="nw">БИЛ-ге</span> дайындық`, 'Подготовка в НИШ, РФМШ и БИЛ')}</h1>
      <p>${T('4–6-сынып оқушылары емтиханды алдын ала үйде тапсырып көреді, әр қатесін талдайды.', 'Ученики 4–6 классов заранее сдают экзамен дома и разбирают каждую ошибку.')}</p>
      <a class="btn big" href="#/register">${T('Тіркелу', 'Зарегистрироваться')}${icon('arrow')}</a></div>${heroArt}</div>
    <section class="band" id="dirs"><h2>${T('Оқу бағыттары', 'Направления обучения')}</h2><div class="dirs">${dirs.map(([k, sub, c]) => html`<button class="dir" data-dir="${k}" aria-pressed="false" style="--c:${c}">${target(k)}<small>${sub}</small>${dirArt[k]}</button>`)}</div></section>
    <section class="band white" id="courses"><div class="row between"><h2>${T('Курстар', 'Курсы')}</h2><button class="ghost sm" id="allc" hidden>${T('Барлық курс', 'Все курсы')}</button></div><div id="clist"></div></section>
    <div class="duo" id="services"><div class="dark"><h2>${T('Ыңғайлы сервистер', 'Удобные сервисы')}</h2><ul class="serv">${[['calendar', T('Курсқа онлайн жазылу', 'Онлайн-запись на курсы')], ['play', T('Видеосабақ пен конспект', 'Видеоуроки и конспекты')], ['clock', T('Таймері бар сынақ тест', 'Пробные тесты на время')], ['chart', T('Әлсіз тақырыптарды көрсету', 'Анализ слабых тем')], ['users', T('Ата-анаға арналған кабинет', 'Кабинет для родителей')]].map((x) => service(...x))}</ul></div>
      <div class="try"><h2>${T('Өзіңді сынап көр', 'Проверь себя')}</h2><p class="q">${T('Тізбекті жалғастыр', 'Продолжи ряд')}: 2, 5, 11, 23, …</p>
        <div class="opts">${['35', '46', '47', '49'].map((o, i) => html`<button class="opt" data-i="${i}"><span class="bub">${LETTERS[i]}</span>${o}</button>`)}</div>
        <p class="verdict" aria-live="polite"><span class="mute">${T('Жауабыңды белгіле', 'Отметь свой ответ')}</span></p></div></div>
    <section class="band adv">${[['target', T('Емтихан форматы', 'Формат экзамена'), T('Нұсқалы да, ашық та сұрақтар, уақыт шегі және жауап парағы.', 'Тестовые и открытые вопросы, лимит времени и бланк ответов.')], ['layers', T('Қатемен жұмыс', 'Работа над ошибками'), T('Тест біткен соң әр сұрақтың шешуі ашылады.', 'После теста открывается решение каждого вопроса.')], ['heart', T('Ата-ана хабардар', 'Родители в курсе'), T('Бала кабинетіндегі код арқылы балы мен өткізіп алған тесттері көрінеді.', 'По коду из кабинета ребёнка видны баллы и пропущенные тесты.')]].map(([i, t, d]) => html`<div>${icon(i)}<h3>${t}</h3><p class="mute">${d}</p></div>`)}</section>
    ${S.contact ? html`<section class="band sun row between"><div><h2>${T('Сұрағыңыз бар ма?', 'Есть вопросы?')}</h2><p style="margin:0">WhatsApp: ${phoneFmt(S.contact)}</p></div><a class="btn" target="_blank" rel="noopener" href="https://wa.me/${S.contact}">${T('WhatsApp-қа жазу', 'Написать в WhatsApp')}</a></section>` : ''}
    <footer class="band foot row between"><b>${S.school}</b><a href="#/login">${T('Жеке кабинет', 'Личный кабинет')}</a></footer>`);
  animateKids($('.kids'));
  const drawCourses = (dir) => {
    const list = courses.filter((c) => !dir || c.target === dir);
    show(list.length || !courses.length || !dir ? courseList(list, () => html`<a class="btn sm" href="#/register">${T('Жазылу', 'Записаться')}</a>`) : html`<p class="empty">${T('Бұл бағытта курс әзірге ашылған жоқ.', 'По этому направлению курсов пока нет.')}</p>`, $('#clist'));
    $$('[data-dir]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.dir === dir)); $('#allc').hidden = !dir;
  };
  drawCourses(null);
  on('[data-dir]', async (b) => { drawCourses(b.dataset.dir); $('#courses').scrollIntoView({ block: 'nearest' }); });
  on('#allc', async () => drawCourses(null));
  on('.try .opt', (b) => {
    const ok = b.dataset.i === '2';
    $$('.try .bub').forEach((x) => (x.className = 'bub'));
    $('.bub', b).classList.add(ok ? 'ok' : 'no');
    $('.verdict').textContent = ok ? T('Дұрыс! Әр сан алдыңғысын екіге көбейтіп, бірді қосқанға тең: 23 · 2 + 1 = 47.', 'Верно! Каждое число — предыдущее, умноженное на два, плюс один: 23 · 2 + 1 = 47.')
      : T('Әзірге қате. 2-ден 5-ке, 5-тен 11-ге қалай жеткенін қара.', 'Пока неверно. Посмотри, как из 2 получилось 5, а из 5 — 11.');
  });
}
async function login() {
  show(html`<form class="narrow"><h1>${T('Кіру', 'Вход')}</h1>
    <label>${T('Телефон', 'Телефон')}<input name="phone" type="tel" autocomplete="username" placeholder="+7 7XX XXX XX XX" required></label>
    <label>${T('Құпиясөз', 'Пароль')}<input name="password" type="password" autocomplete="current-password" required></label>
    <p class="err" role="alert"></p><button type="submit">${T('Кіру', 'Войти')}</button>
    <p style="margin-top:1.5rem"><a href="#/register">${T('Тіркелу', 'Регистрация')}</a></p>
    <p class="hint">${T('Құпиясөзді ұмытсаңыз, мектепке хабарласыңыз: әкімші жаңасын қояды.', 'Забыли пароль? Обратитесь в школу: администратор задаст новый.')}${S.contact ? html` <a target="_blank" rel="noopener" href="https://wa.me/${S.contact}">WhatsApp ${phoneFmt(S.contact)}</a>` : ''}</p></form>`);
  onForm('form', async (v) => { S.user = (await api('POST', '/auth/login', v)).user; go('#/'); });
}
async function register() {
  show(html`<form class="narrow"><h1>${T('Тіркелу', 'Регистрация')}</h1>
    <fieldset><legend>${T('Сіз кімсіз?', 'Кто вы?')}</legend><div class="row" style="margin-top:.4rem"><label class="check"><input type="radio" name="role" value="student" checked>${T('Оқушы', 'Ученик')}</label><label class="check"><input type="radio" name="role" value="parent">${T('Ата-ана', 'Родитель')}</label></div></fieldset>
    <label>${T('Аты-жөні', 'Имя и фамилия')}<input name="name" autocomplete="name" required maxlength="100"></label>
    <label id="gr">${T('Сынып', 'Класс')}<select name="grade">${gradeOptions(6)}</select></label>
    <label>${T('Телефон', 'Телефон')}<input name="phone" type="tel" autocomplete="username" placeholder="+7 7XX XXX XX XX" required></label>
    <label>${T('Құпиясөз', 'Пароль')}<input name="password" type="password" autocomplete="new-password" minlength="8" required><span class="hint">${T('Кемінде 8 таңба', 'Не меньше 8 символов')}</span></label>
    <label class="check"><input type="checkbox" name="consent" required>${T('Дербес деректерді өңдеуге келісемін. Оқушы кәмелетке толмаса, келісімді ата-анасы береді.', 'Согласен на обработку персональных данных. За несовершеннолетнего ученика согласие даёт родитель.')}</label>
    <p class="err" role="alert"></p><button type="submit">${T('Тіркелу', 'Зарегистрироваться')}</button></form>`);
  $$('[name=role]').forEach((r) => (r.onchange = () => ($('#gr').hidden = r.value === 'parent')));
  onForm('form', async (v) => { S.user = (await api('POST', '/auth/register', v)).user; go('#/'); });
}
async function account() {
  const u = S.user;
  show(html`<div class="narrow"><h1>${u.name}</h1><p>${phoneFmt(u.phone)}${u.grade ? ', ' + gradeName(u.grade) : ''}</p>
    ${u.link_code ? html`<section><h2>${T('Ата-анаға арналған код', 'Код для родителя')}</h2><p class="code">${u.link_code}</p><p class="hint">${T('Ата-анаң осы кодты өз кабинетіне енгізсе, нәтижеңді көреді.', 'Родитель введёт этот код в своём кабинете и увидит твои результаты.')}</p></section>` : ''}
    <form><h2>${T('Құпиясөзді ауыстыру', 'Сменить пароль')}</h2>
      <label>${T('Қазіргі құпиясөз', 'Текущий пароль')}<input name="old" type="password" autocomplete="current-password" required></label>
      <label>${T('Жаңа құпиясөз', 'Новый пароль')}<input name="password" type="password" autocomplete="new-password" minlength="8" required></label>
      <p class="err" role="alert"></p><button type="submit">${T('Ауыстыру', 'Сменить')}</button></form>
    <p style="margin-top:2.5rem"><button class="ghost" id="out">${T('Шығу', 'Выйти')}</button></p></div>`);
  onForm('form', async (v, f) => { await api('POST', '/auth/password', v); f.reset(); toast(T('Құпиясөз ауысты', 'Пароль изменён')); });
  on('#out', async () => { await api('POST', '/auth/logout'); S.user = null; go('#/'); });
}

// ---------- оқушы ----------
function testAction(t) {
  const open = t.attempts.find((a) => !a.submitted_at), done = t.attempts.filter((a) => a.submitted_at), now = Date.now();
  const canStart = !open && t.attempts.length < t.max_attempts && (!t.opens_at || t.opens_at <= now) && (!t.closes_at || t.closes_at > now) && t.questions;
  return html`${done.map((a) => html`<a class="num" href="#/attempt/${a.id}">${a.score} / ${a.max_score}</a>`)}
    ${open ? html`<a class="btn sm" href="#/attempt/${open.id}">${T('Жалғастыру', 'Продолжить')}</a>` : ''}
    ${canStart ? html`<button class="sm ${done.length ? 'ghost' : ''}" data-start="${t.id}" data-min="${t.duration_min}">${done.length ? T('Қайта тапсыру', 'Пересдать') : T('Бастау', 'Начать')}</button>` : ''}
    ${t.opens_at > now ? html`<span class="tag">${T('Ашылады', 'Откроется')}: ${date(t.opens_at)}</span>` : ''}`;
}
const testItem = (t) => html`<li><div class="t"><b>${t.title}</b>${t.course ? html` <span class="mute small">${t.course}</span>` : ''}<div class="mute small">${T(`${t.questions} сұрақ, ${t.duration_min} минут`, `Вопросов: ${t.questions}, минут: ${t.duration_min}`)}${t.closes_at ? T(`, ${date(t.closes_at)} дейін`, `, до ${date(t.closes_at)}`) : ''}</div>${t.description ? html`<div class="small pre">${t.description}</div>` : ''}</div>${testAction(t)}</li>`;
function bindStart() {
  on('[data-start]', async (b) => {
    if (!await ask(T(`Таймер бірден қосылады: ${b.dataset.min} минут. Бастаймыз ба?`, `Таймер включится сразу: ${b.dataset.min} минут. Начинаем?`))) return;
    go('#/attempt/' + (await api('POST', `/my/tests/${b.dataset.start}/start`)).id);
  });
}
async function studentHome() {
  const d = await api('GET', '/my/courses');
  show(html`<h1>${T('Менің оқуым', 'Моя учёба')}</h1><div class="two"><div>
      ${d.tests.length ? html`<section><h2>${T('Тапсыратын тесттер', 'Тесты к сдаче')}</h2><ul class="list">${d.tests.map(testItem)}</ul></section>` : ''}
      <section><h2>${T('Курстарым', 'Мои курсы')}</h2>${d.courses.length ? html`<ul class="list">${d.courses.map((c) => html`<li><div class="t"><b>${c.status === 'active' ? html`<a href="#/course/${c.id}">${c.title}</a>` : c.title}</b><div class="mute small">${c.schedule}</div></div>
        ${c.status === 'active' ? html`<span class="small num">${T(`${c.done} / ${c.lessons} сабақ`, `Уроков: ${c.done} / ${c.lessons}`)}</span>${c.live_url ? html`<a class="btn ghost sm" target="_blank" rel="noopener" href="${c.live_url}">${T('Тікелей сабақ', 'Живой урок')}</a>` : ''}` : html`<span class="tag y">${T('Мектеп растауын күтуде', 'Ждёт подтверждения школы')}</span>`}</li>`)}</ul>`
        : html`<div class="empty"><p>${T('Әзірге курсқа жазылмағансың.', 'Ты пока не записан на курс.')}</p><a class="btn" href="#/catalog">${T('Курс таңдау', 'Выбрать курс')}</a></div>`}</section></div>
    <div>${weak(d.topics).length ? html`<section><h2>${T('Осы тақырыптарды қайтала', 'Повтори эти темы')}</h2>${topicBars(weak(d.topics).slice(0, 5))}</section>` : ''}
      <section><h2>${T('Ата-анаға арналған код', 'Код для родителя')}</h2><p class="code">${S.user.link_code}</p></section></div></div>`);
  bindStart();
}
async function catalog() {
  const [{ courses }, mine] = await Promise.all([api('GET', '/courses'), api('GET', '/my/courses')]);
  const st = new Map(mine.courses.map((c) => [c.id, c.status]));
  show(html`<h1>${T('Курстар', 'Курсы')}</h1>${courseList(courses, (c) => (st.get(c.id) === 'active' ? html`<a class="btn ghost sm" href="#/course/${c.id}">${T('Ашу', 'Открыть')}</a>` : st.has(c.id) ? html`<span class="tag y">${T('Өтінім жіберілді', 'Заявка отправлена')}</span>` : html`<button class="sm" data-join="${c.id}">${T('Жазылу', 'Записаться')}</button>`))}`);
  on('[data-join]', async (b) => { await api('POST', '/my/courses/' + b.dataset.join); toast(T('Өтінім жіберілді', 'Заявка отправлена')); reload(); });
}
async function course(id) {
  const d = await api('GET', '/my/courses/' + id), c = d.course;
  show(html`<div class="row between"><h1>${c.title}</h1>${c.live_url ? html`<a class="btn" target="_blank" rel="noopener" href="${c.live_url}">${T('Тікелей сабаққа кіру', 'Войти на живой урок')}</a>` : ''}</div>
    ${c.schedule ? html`<p>${c.schedule}</p>` : ''}<div class="two"><div>
    <section><h2>${T('Сабақтар', 'Уроки')}</h2>${d.lessons.length ? html`<ul class="list">${d.lessons.map((l) => html`<li><span class="bub ${l.done ? 'fill' : ''}" ${l.done ? html`title="${T('Өтілді', 'Пройден')}"` : ''}>${l.done ? '✓' : ''}</span><div class="t"><a href="#/course/${c.id}/lesson/${l.id}">${l.title}</a></div></li>`)}</ul>` : html`<p class="empty">${T('Сабақтар жақында ашылады.', 'Уроки скоро появятся.')}</p>`}</section>
    <section><h2>${T('Тесттер', 'Тесты')}</h2>${d.tests.length ? html`<ul class="list">${d.tests.map(testItem)}</ul>` : html`<p class="empty">${T('Әзірге тест жоқ.', 'Тестов пока нет.')}</p>`}</section></div>
    <div>${d.rating.length ? html`<section><h2>${T('Рейтинг', 'Рейтинг')}</h2><table>${d.rating.map((r) => html`<tr class="${r.me ? 'me' : ''}"><td class="num">${r.place}</td><td>${r.name}</td><td class="num">${r.percent}%</td></tr>`)}</table><p class="hint">${T('Барлық тест бойынша орташа нәтиже', 'Средний результат по всем тестам')}</p></section>` : ''}</div></div>`);
  bindStart();
}
async function lesson(cid, lid) {
  const d = await api('GET', '/my/courses/' + cid), i = d.lessons.findIndex((l) => l.id === Number(lid)), l = d.lessons[i];
  if (!l) return notFound();
  const tests = d.tests.filter((t) => t.lesson_id === l.id), next = d.lessons[i + 1];
  show(html`<p><a href="#/course/${cid}">${d.course.title}</a></p><h1>${l.title}</h1>${lessonBody(l)}
    ${tests.length ? html`<section><h2>${T('Үй тапсырмасы', 'Домашнее задание')}</h2><ul class="list">${tests.map(testItem)}</ul></section>` : ''}
    <div class="row"><button id="done" class="${l.done ? 'ghost' : ''}">${l.done ? T('Өтілмеген деп белгілеу', 'Отметить непройденным') : T('Сабақты өттім', 'Урок пройден')}</button>${next ? html`<a href="#/course/${cid}/lesson/${next.id}">${T('Келесі', 'Следующий')}: ${next.title}</a>` : ''}</div>`);
  bindStart();
  on('#done', async () => { await api('POST', `/my/lessons/${l.id}/done`, { done: !l.done }); reload(); });
}

async function attempt(id) {
  const d = await api('GET', '/my/attempts/' + id);
  if (d.result) { show(html`<p><a href="#/course/${d.result.test.course_id}">${T('Курсқа оралу', 'Вернуться к курсу')}</a></p><h1>${d.result.test.title}</h1>${resultView(d.result)}`); return; }
  const a = d.attempt, ans = a.answers, items = a.items, end = performance.now() + a.left_ms;
  // Интернет үзілсе немесе бет жаңартылса, жауап осы құрылғыда сақталады
  const key = 'attempt:' + id;
  try { Object.assign(ans, JSON.parse(localStorage.getItem(key) || '{}')); } catch {}
  const has = (v) => (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== '');
  let cur = 0, dirty = Object.keys(ans).length > 0, saving = null, finished = false, retryAt = 0;
  show(html`<h1>${a.title}</h1><div class="exam"><div id="q"></div><aside class="sheet" aria-label="${T('Жауап парағы', 'Бланк ответов')}"><div class="top"><div><div class="timer" role="timer"></div><div class="small mute" id="save"></div></div><button id="finish">${T('Тапсыру', 'Сдать')}</button></div><div class="dots"></div></aside></div>`);
  const dots = () => {
    show(items.map((i, n) => html`<button class="${has(ans[i.id]) ? 'fill' : ''} ${n === cur ? 'cur' : ''}" data-n="${n}" aria-label="${T(`${n + 1}-сұрақ`, `Вопрос ${n + 1}`)}${has(ans[i.id]) ? T(', жауап берілген', ', ответ дан') : ''}" ${n === cur ? html`aria-current="true"` : ''}>${n + 1}</button>`).reduce((x, y) => html`${x}${y}`, ''), $('.dots'));
    $$('.dots button').forEach((b) => (b.onclick = () => question(Number(b.dataset.n))));
  };
  const store = () => { dirty = true; try { localStorage.setItem(key, JSON.stringify(ans)); } catch {} dots(); };
  function question(n) {
    cur = n; const i = items[n];
    const box = show(html`<p class="mute">${T(`${n + 1}-сұрақ, барлығы ${items.length}`, `Вопрос ${n + 1} из ${items.length}`)}<span class="small">, ${i.points} ${T('ұпай', 'балл.')}</span></p><div class="body pre">${i.body}</div>${i.image ? html`<img src="${i.image}" alt="${T('Сұрақтың суреті', 'Рисунок к вопросу')}">` : ''}
      ${i.options.length ? html`${i.type === 'multi' ? html`<p class="hint">${T('Бірнеше жауап дұрыс болуы мүмкін', 'Верных ответов может быть несколько')}</p>` : ''}<fieldset class="opts ${i.type}"><legend class="hint">${T('Жауап', 'Ответ')}</legend>${i.options.map((o, k) => html`<label class="opt"><input type="${i.type === 'multi' ? 'checkbox' : 'radio'}" name="o" value="${k}" ${(i.type === 'multi' ? (ans[i.id] || []).includes(k) : ans[i.id] === k) ? html`checked` : ''}><span class="bub">${LETTERS[k]}</span><span>${o}</span></label>`)}</fieldset>`
        : html`<label style="max-width:18rem;margin-top:1.25rem">${T('Жауап', 'Ответ')}<input id="ans" autocomplete="off" maxlength="200" ${i.type === 'number' ? html`inputmode="text"` : ''} value="${ans[i.id] ?? ''}"></label>`}
      <div class="row" style="margin-top:1.5rem"><button class="ghost" id="prev" ${n ? '' : html`disabled`}>${T('Алдыңғы', 'Назад')}</button><button id="next" ${n < items.length - 1 ? '' : html`disabled`}>${T('Келесі', 'Дальше')}</button></div>`, $('#q'));
    $('#prev', box).onclick = () => question(n - 1); $('#next', box).onclick = () => question(n + 1);
    $$('[name=o]', box).forEach((x) => (x.onchange = () => { ans[i.id] = i.type === 'multi' ? $$('[name=o]:checked', box).map((y) => Number(y.value)) : Number(x.value); store(); }));
    const inp = $('#ans', box); if (inp) inp.oninput = () => { ans[i.id] = inp.value; store(); };
    dots();
  }
  const status = (t) => { const s = $('#save'); if (s) s.textContent = t; };
  async function save(submit) {
    if (saving) await saving.catch(() => {});
    if (finished) return;
    dirty = false;
    saving = api('PUT', '/my/attempts/' + id, { answers: ans, submit });
    try { await saving; status(T('Сақталды', 'Сохранено')); } catch (e) { if (e.status !== 409) { dirty = true; retryAt = Date.now() + 5000; status(T('Сақталмады, қайталап жатырмыз', 'Не сохранено, повторяем')); throw e; } finished = true; } finally { saving = null; }
    if (submit || finished) { finished = true; stop(); try { localStorage.removeItem(key); } catch {} reload(); }
  }
  const onTick = () => {
    const left = Math.max(0, Math.ceil((end - performance.now()) / 1000)), t = $('.timer');
    if (!t) return stop();
    t.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; t.classList.toggle('late', left < 300);
    if (saving || finished || Date.now() < retryAt) return;
    if (left === 0) save(true).catch(() => {}); else if (dirty && left % 3 === 0) save(false).catch(() => {});
  };
  const tick = setInterval(onTick, 500);
  const stop = () => { clearInterval(tick); leave = null; };
  leave = () => { if (dirty && !finished) api('PUT', '/my/attempts/' + id, { answers: ans }).catch(() => {}); stop(); };
  on('#finish', async () => {
    const empty = items.filter((i) => !has(ans[i.id])).length;
    if (await ask(empty ? T(`${empty} сұраққа жауап берілмеген. Сонда да тапсырасың ба?`, `Без ответа вопросов: ${empty}. Всё равно сдать?`) : T('Жұмысты тапсырасың ба?', 'Сдать работу?'))) await save(true);
  });
  question(0); onTick();
}

// ---------- ата-ана ----------
async function parentHome() {
  const { children } = await api('GET', '/parent/children');
  show(html`${children.map((k) => html`<h1>${k.name}${k.grade ? html` <span class="tag">${gradeName(k.grade)}</span>` : ''}</h1>${progressView(k)}`)}
    <form style="max-width:27rem"><h2>${children.length ? T('Тағы бір баланы қосу', 'Добавить ещё ребёнка') : T('Балаңызды қосыңыз', 'Добавьте ребёнка')}</h2><label>${T('Бала кабинетіндегі код', 'Код из кабинета ребёнка')}<input name="code" required maxlength="8" autocapitalize="characters" autocomplete="off"></label><p class="err" role="alert"></p><button type="submit">${T('Қосу', 'Добавить')}</button></form>`);
  onForm('form', async (v) => { await api('POST', '/parent/children', v); reload(); });
}

function notFound() { show(html`<h1>${T('Мұндай бет жоқ', 'Такой страницы нет')}</h1><a href="#/">${T('Басты бетке өту', 'На главную')}</a>`); }

const staffR = ['teacher', 'admin'];
const routes = [
  ['/', () => (!S.user ? landing() : S.user.role === 'student' ? studentHome() : S.user.role === 'parent' ? parentHome() : staffRoutes.home())],
  ['/login', login], ['/register', register], ['/account', account, ['student', 'parent', ...staffR]],
  ['/catalog', catalog, ['student']], ['/course/:', course, ['student']], ['/course/:/lesson/:', lesson, ['student']], ['/attempt/:', attempt, ['student']],
  ['/staff/course/:', staffRoutes.course, staffR], ['/staff/course/:/edit', staffRoutes.courseEdit, staffR], ['/staff/course/:/lesson/:', staffRoutes.lessonEdit, staffR],
  ['/staff/course/:/test/:', staffRoutes.testEdit, staffR], ['/staff/results/:', staffRoutes.results, staffR], ['/staff/attempt/:', staffRoutes.attempt, staffR], ['/staff/student/:', staffRoutes.student, staffR],
  ['/staff/questions', staffRoutes.questions, staffR], ['/staff/question/:', staffRoutes.questionEdit, staffR], ['/staff/import', staffRoutes.importPage, staffR], ['/admin/users', staffRoutes.users, ['admin']],
].map(([p, fn, roles]) => [new RegExp('^' + p.replace(/:/g, '([^/]+)') + '$'), fn, roles]);

async function route() {
  const my = ++S.nav, path = (location.hash || '#/').slice(1);
  leave?.(); header();
  document.body.classList.remove('land'); main().textContent = wait();
  for (const [re, fn, roles] of routes) {
    const m = path.match(re);
    if (!m) continue;
    if (roles && !S.user) return go('#/login');
    if (roles && !roles.includes(S.user.role)) return notFound();
    try { await fn(...m.slice(1)); if (my === S.nav) scrollTo(0, 0); } catch (e) {
      if (my !== S.nav) return;
      if (e.status === 401) { S.user = null; return go('#/login'); }
      show(html`<h1>${T('Бет ашылмады', 'Страница не открылась')}</h1><p>${e.message}</p><button id="again">${T('Қайталау', 'Повторить')}</button>`); on('#again', reload);
    }
    return;
  }
  notFound();
}
$('.skip').onclick = (e) => { e.preventDefault(); main().focus(); };
setLang(S.lang);
api('GET', '/me').then((d) => { Object.assign(S, d); document.title = d.school; addEventListener('hashchange', route); return route(); }).catch((e) => show(html`<h1>${T('Байланыс жоқ', 'Нет связи')}</h1><p>${e.message}</p>`));
