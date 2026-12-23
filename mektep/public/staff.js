// Мұғалім мен әкімші беттері
import { S, T, html, $, $$, show, api, toast, go, reload, on, onForm, main, ask, tell, TARGET, LANGS, target, gradeName, gradeOptions, options, date, toLocal, fromLocal, phoneFmt, pct, resultView, progressView, embed, LETTERS } from './core.js';

const TYPES = () => ({ single: T('Бір дұрыс жауап', 'Один верный ответ'), multi: T('Бірнеше дұрыс жауап', 'Несколько верных ответов'), number: T('Жауабы сан', 'Ответ — число'), text: T('Жауабы сөз', 'Ответ — слово') });
const LEVEL = () => ({ 1: T('Жеңіл', 'Лёгкий'), 2: T('Орташа', 'Средний'), 3: T('Қиын', 'Сложный') });
const SUBJECTS = ['Математика', 'Логика', 'Сандық сипаттамалар', 'Жаратылыстану', 'Қазақ тілі', 'Орыс тілі', 'Ағылшын тілі', 'Қазақстан тарихы'];
const langOptions = (cur) => options(Object.entries(LANGS), cur);
const err = html`<p class="err" role="alert"></p>`;
const back = (href, text) => html`<p><a href="${href}">${text}</a></p>`;
const checked = (v) => (v ? html`checked` : '');
const draft = (p) => (p ? '' : html`<span class="tag y">${T('Жарияланбаған', 'Не опубликован')}</span>`);
const upload = async (file) => (await api('POST', '/staff/upload', file, file.type || 'application/octet-stream')).url;
const pubBox = (v) => html`<label class="check"><input type="checkbox" name="published" ${checked(v)}>${T('Жариялау (оқушыларға көрінеді)', 'Опубликовать (видно ученикам)')}</label>`;

async function home() {
  const { courses } = await api('GET', '/staff/courses');
  show(html`<div class="row between"><h1>${T('Курстар', 'Курсы')}</h1><a class="btn" href="#/staff/course/new/edit">${T('Курс ашу', 'Создать курс')}</a></div>
    ${courses.length ? html`<ul class="list">${courses.map((c) => html`<li><div class="t"><b><a href="#/staff/course/${c.id}">${c.title}</a></b> <span class="tag">${target(c.target)}</span> <span class="tag">${gradeName(c.grade)}</span> ${draft(c.published)}
      <div class="mute small">${T(`${c.students} оқушы, ${c.lessons} сабақ, ${c.tests} тест`, `Учеников: ${c.students}, уроков: ${c.lessons}, тестов: ${c.tests}`)}</div></div>${c.pending ? html`<a class="tag y" href="#/staff/course/${c.id}">${T(`${c.pending} жаңа өтінім`, `Новых заявок: ${c.pending}`)}</a>` : ''}</li>`)}</ul>`
      : html`<div class="empty"><p>${T('Алдымен курс ашыңыз, содан кейін оған сабақ пен тест қосасыз. Сұрақтарды базаға қазірден жүктей беруге болады.', 'Сначала создайте курс, затем добавьте уроки и тесты. Вопросы можно загружать в базу уже сейчас.')}</p><a href="#/staff/import">${T('Excel-ден сұрақ жүктеу', 'Загрузить вопросы из Excel')}</a></div>`}`);
}
async function courseEdit(id) {
  const isNew = id === 'new', c = isNew ? { target: 'nis', lang: 'kk', grade: 6 } : (await api('GET', '/staff/courses/' + id)).course;
  show(html`${back(isNew ? '#/' : '#/staff/course/' + id, T('Артқа', 'Назад'))}<form style="max-width:44rem"><h1>${isNew ? T('Жаңа курс', 'Новый курс') : c.title}</h1>
    <label>${T('Атауы', 'Название')}<input name="title" required maxlength="200" value="${c.title}"></label>
    <div class="cols"><label>${T('Бағыты', 'Направление')}<select name="target">${options(Object.keys(TARGET).map((k) => [k, target(k)]), c.target)}</select></label><label>${T('Сынып', 'Класс')}<select name="grade">${gradeOptions(c.grade)}</select></label><label>${T('Оқыту тілі', 'Язык обучения')}<select name="lang">${langOptions(c.lang)}</select></label></div>
    <label>${T('Сипаттамасы', 'Описание')}<textarea name="description">${c.description}</textarea></label>
    <label>${T('Сабақ кестесі', 'Расписание')}<input name="schedule" value="${c.schedule}" placeholder="${T('Дс, Ср, Жм 17:00', 'Пн, Ср, Пт 17:00')}"></label>
    <div class="cols"><label>${T('Zoom немесе Meet сілтемесі', 'Ссылка Zoom или Meet')}<input name="live_url" type="url" value="${c.live_url}" placeholder="https://"></label><label>${T('Бағасы, ₸', 'Цена, ₸')}<input name="price" type="number" min="0" value="${c.price}"></label></div>
    ${pubBox(c.published)}${err}<button type="submit">${T('Сақтау', 'Сохранить')}</button></form>`);
  onForm('form', async (v) => { const r = await api(isNew ? 'POST' : 'PUT', '/staff/courses' + (isNew ? '' : '/' + id), v); toast(T('Сақталды', 'Сохранено')); go('#/staff/course/' + (isNew ? r.id : id)); });
}
async function course(id) {
  const d = await api('GET', '/staff/courses/' + id), c = d.course, pending = d.students.filter((s) => s.status === 'pending'), active = d.students.filter((s) => s.status === 'active');
  show(html`${back('#/', T('Курстар', 'Курсы'))}<div class="row between"><h1>${c.title} ${draft(c.published)}</h1><a class="btn ghost" href="#/staff/course/${id}/edit">${T('Курсты баптау', 'Настроить курс')}</a></div>
    ${pending.length ? html`<section><h2>${T('Жаңа өтінімдер', 'Новые заявки')}</h2><ul class="list">${pending.map((s) => html`<li><div class="t"><b>${s.name}</b> <span class="mute small">${phoneFmt(s.phone)}, ${gradeName(s.grade)}</span></div><button class="sm" data-add="${s.id}">${T('Қабылдау', 'Принять')}</button><button class="danger sm" data-del="${s.id}">${T('Бас тарту', 'Отклонить')}</button></li>`)}</ul></section>` : ''}
    <section><div class="row between"><h2>${T('Сабақтар', 'Уроки')}</h2><a class="btn ghost sm" href="#/staff/course/${id}/lesson/new">${T('Сабақ қосу', 'Добавить урок')}</a></div>
      <ul class="list">${d.lessons.map((l, i) => html`<li><span class="num mute">${i + 1}</span><div class="t"><a href="#/staff/course/${id}/lesson/${l.id}">${l.title}</a> ${draft(l.published)}</div>${i ? html`<button class="plain small" data-up="${i}">${T('Жоғары', 'Выше')}</button>` : ''}</li>`)}</ul>${d.lessons.length ? '' : html`<p class="mute">${T('Әзірге сабақ жоқ.', 'Уроков пока нет.')}</p>`}</section>
    <section><div class="row between"><h2>${T('Тесттер', 'Тесты')}</h2><a class="btn ghost sm" href="#/staff/course/${id}/test/new">${T('Тест құру', 'Создать тест')}</a></div>
      <ul class="list">${d.tests.map((t) => html`<li><div class="t"><a href="#/staff/course/${id}/test/${t.id}">${t.title}</a> ${draft(t.published)}<div class="mute small">${T(`${t.questions} сұрақ, ${t.duration_min} минут`, `Вопросов: ${t.questions}, минут: ${t.duration_min}`)}${t.closes_at ? T(`, ${date(t.closes_at)} дейін`, `, до ${date(t.closes_at)}`) : ''}</div></div><a href="#/staff/results/${t.id}">${T(`Нәтижелер (${t.takers})`, `Результаты (${t.takers})`)}</a></li>`)}</ul>${d.tests.length ? '' : html`<p class="mute">${T('Әзірге тест жоқ.', 'Тестов пока нет.')}</p>`}</section>
    <section><h2>${T('Оқушылар', 'Ученики')} <span class="mute">${active.length}</span></h2><label style="max-width:27rem">${T('Оқушы қосу', 'Добавить ученика')}<input id="find" type="search" placeholder="${T('Аты немесе телефоны', 'Имя или телефон')}" autocomplete="off"></label><ul class="list" id="found" style="margin-bottom:1.5rem"></ul>
      <ul class="list">${active.map((s) => html`<li><div class="t"><a href="#/staff/student/${s.id}">${s.name}</a> <span class="mute small">${phoneFmt(s.phone)}</span></div><button class="danger sm" data-del="${s.id}">${T('Курстан шығару', 'Убрать с курса')}</button></li>`)}</ul></section>`);
  const add = async (b) => { await api('PUT', `/staff/courses/${id}/students/${b.dataset.add}`); reload(); };
  on('[data-add]', add);
  on('[data-del]', async (b) => { if (await ask(T('Оқушыны курстан шығарасыз ба? Тест нәтижелері сақталады.', 'Убрать ученика с курса? Результаты тестов сохранятся.'))) { await api('DELETE', `/staff/courses/${id}/students/${b.dataset.del}`); reload(); } });
  on('[data-up]', async (b) => { const ids = d.lessons.map((l) => l.id), i = Number(b.dataset.up); [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]]; await api('PUT', `/staff/courses/${id}/order`, { ids }); reload(); });
  let t; $('#find').oninput = (e) => { clearTimeout(t); t = setTimeout(async () => {
    const v = e.target.value.trim(), box = $('#found'); if (v.length < 2) return void (box.innerHTML = '');
    const { students } = await api('GET', '/staff/students?q=' + encodeURIComponent(v)).catch((x) => { toast(x.message); return { students: [] }; });
    if (e.target.value.trim() !== v) return;
    const inC = new Set(active.map((s) => s.id));
    show(html`${students.map((s) => html`<li><div class="t">${s.name} <span class="mute small">${phoneFmt(s.phone)}, ${gradeName(s.grade)}</span></div>${inC.has(s.id) ? html`<span class="tag">${T('Курста бар', 'Уже на курсе')}</span>` : html`<button class="sm" data-add="${s.id}">${T('Қосу', 'Добавить')}</button>`}</li>`)}${students.length ? '' : html`<li class="mute">${T('Табылмады', 'Не найдено')}</li>`}`, box); on('[data-add]', add, box);
  }, 250); };
}
async function lessonEdit(cid, lid) {
  const isNew = lid === 'new', d = await api('GET', '/staff/courses/' + cid), l = isNew ? {} : d.lessons.find((x) => x.id === Number(lid));
  if (!l) return go('#/staff/course/' + cid);
  let file = l.file_url || '';
  show(html`${back('#/staff/course/' + cid, d.course.title)}<form style="max-width:44rem"><h1>${isNew ? T('Жаңа сабақ', 'Новый урок') : l.title}</h1>
    <label>${T('Тақырыбы', 'Тема')}<input name="title" required maxlength="200" value="${l.title}"></label>
    <label>${T('Видео сілтемесі', 'Ссылка на видео')}<input name="video_url" type="url" value="${l.video_url}" placeholder="https://youtu.be/…"><span class="hint" id="vh">${T('YouTube, Vimeo, Kinescope бет ішінде ашылады', 'YouTube, Vimeo, Kinescope откроются внутри страницы')}</span></label>
    <label>${T('Конспект', 'Конспект')}<textarea name="body" rows="10">${l.body}</textarea><span class="hint">${T('Формуланы $ белгісінің арасына жазыңыз', 'Формулы пишите между знаками $')}: $\\frac{1}{2}$</span></label>
    <label>${T('Қосымша материал (PDF немесе сурет)', 'Материал (PDF или картинка)')}<input type="file" id="file" accept=".pdf,image/png,image/jpeg,image/webp"></label><p id="fs" class="small"></p>
    ${pubBox(l.published)}${err}<div class="row"><button type="submit">${T('Сақтау', 'Сохранить')}</button>${isNew ? '' : html`<button class="danger" id="del">${T('Сабақты өшіру', 'Удалить урок')}</button>`}</div></form>`);
  const fs = () => { show(file ? html`<a target="_blank" href="${file}">${T('Жүктелген файл', 'Загруженный файл')}</a> <button class="danger sm" id="rm">${T('Алып тастау', 'Убрать')}</button>` : '', $('#fs')); on('#rm', async () => { file = ''; fs(); }, $('#fs')); };
  fs();
  $('#file').onchange = async (e) => { if (!e.target.files[0]) return; try { file = await upload(e.target.files[0]); fs(); } catch (x) { toast(x.message); } };
  $('[name=video_url]').onchange = (e) => { const v = e.target.value; $('#vh').textContent = !v || embed(v) ? T('YouTube, Vimeo, Kinescope бет ішінде ашылады', 'YouTube, Vimeo, Kinescope откроются внутри страницы') : T('Бұл видео бөлек бетте ашылады', 'Это видео откроется в отдельной вкладке'); };
  onForm('form', async (v) => { await api(isNew ? 'POST' : 'PUT', isNew ? `/staff/courses/${cid}/lessons` : `/staff/lessons/${lid}`, { ...v, file_url: file }); toast(T('Сақталды', 'Сохранено')); go('#/staff/course/' + cid); });
  on('#del', async () => { if (await ask(T('Сабақты өшіресіз бе?', 'Удалить урок?'))) { await api('DELETE', '/staff/lessons/' + lid); go('#/staff/course/' + cid); } });
}

// ---------- сұрақ базасы ----------
const F = { subject: '', topic: '', grade: '', lang: '', difficulty: '', q: '', page: 1 };
const loadQ = () => api('GET', '/staff/questions?' + new URLSearchParams(Object.entries(F).filter(([, v]) => v)));
const filters = (d) => { const subj = [...new Set(d.subjects.map((s) => s.subject))], any = T('Барлығы', 'Все');
  return html`<form class="cols" id="flt"><label>${T('Пән', 'Предмет')}<select name="subject">${options([['', any], ...subj.map((s) => [s, s])], F.subject)}</select></label><label>${T('Тақырып', 'Тема')}<select name="topic">${options([['', any], ...[...new Set(d.subjects.filter((s) => !F.subject || s.subject === F.subject).map((s) => s.topic))].map((s) => [s, s])], F.topic)}</select></label>
    <label>${T('Сынып', 'Класс')}<select name="grade">${gradeOptions(F.grade)}</select></label><label>${T('Тіл', 'Язык')}<select name="lang">${options([['', any], ...Object.entries(LANGS)], F.lang)}</select></label><label>${T('Қиындығы', 'Сложность')}<select name="difficulty">${options([['', any], ...Object.entries(LEVEL())], F.difficulty)}</select></label><label>${T('Мәтіннен іздеу', 'Поиск по тексту')}<input name="q" type="search" value="${F.q}"></label></form>`; };
function bindFilters(redraw, el) {
  const f = $('#flt', el); f.onsubmit = (e) => { e.preventDefault(); redraw(); };
  $$('select,input', f).forEach((i) => (i.onchange = () => { F[i.name] = i.value; if (i.name === 'subject') F.topic = ''; F.page = 1; redraw(); }));
  on('[data-page]', async (b) => { F.page = Number(b.dataset.page); await redraw(); }, el);
}
const pager = (d) => (d.pages > 1 ? html`<div class="row" style="margin-top:1rem">${d.page > 1 ? html`<button class="ghost sm" data-page="${d.page - 1}">${T('Алдыңғы', 'Назад')}</button>` : ''}<span class="num">${d.page} / ${d.pages}</span>${d.page < d.pages ? html`<button class="ghost sm" data-page="${d.page + 1}">${T('Келесі', 'Дальше')}</button>` : ''}</div>` : '');
const answerText = (x) => (x.options.length ? x.answer.map((a) => LETTERS[a]).join(', ') : x.answer.join(' / '));
const qInfo = (x) => html`<div class="pre">${x.body}</div><div class="mute small">${x.subject}, ${x.topic}${x.grade ? ', ' + gradeName(x.grade) : ''}, ${LEVEL()[x.difficulty].toLowerCase()}. ${T('Жауабы', 'Ответ')}: ${answerText(x)}</div>`;

async function questions() {
  const d = await loadQ();
  show(html`<div class="row between"><h1>${T('Сұрақ базасы', 'База вопросов')} <span class="mute">${d.total}</span></h1><div class="row"><a class="btn ghost" href="#/staff/import">${T('Excel-ден жүктеу', 'Загрузить из Excel')}</a><a class="btn" href="#/staff/question/new">${T('Сұрақ қосу', 'Добавить вопрос')}</a></div></div>
    ${filters(d)}${d.questions.length ? html`<ul class="list">${d.questions.map((x) => html`<li><div class="t">${qInfo(x)}</div>${x.image ? html`<img src="${x.image}" alt="" style="max-height:56px">` : ''}<a href="#/staff/question/${x.id}">${T('Өзгерту', 'Изменить')}</a></li>`)}</ul>${pager(d)}` : html`<p class="empty">${T('Сұрақ табылмады. Excel үлгісін толтырып жүктеңіз немесе бір-бірлеп қосыңыз.', 'Вопросов нет. Заполните шаблон Excel или добавляйте по одному.')}</p>`}`);
  bindFilters(questions, main());
}
async function questionEdit(id) {
  const isNew = id === 'new', [d, list] = await Promise.all([isNew ? { question: { subject: F.subject, topic: F.topic, grade: F.grade || 6, lang: 'kk', difficulty: 1, type: 'single', options: ['', '', '', ''], answer: [] } } : api('GET', '/staff/questions/' + id), loadQ()]);
  const x = d.question; let image = x.image || '', opts = [...x.options], right = new Set(x.options.length ? x.answer : []);
  show(html`${back('#/staff/questions', T('Сұрақ базасы', 'База вопросов'))}<div class="two"><form><h1>${isNew ? T('Жаңа сұрақ', 'Новый вопрос') : T('Сұрақты өзгерту', 'Изменить вопрос')}</h1>
    <div class="cols"><label>${T('Пән', 'Предмет')}<input name="subject" list="subj" required value="${x.subject}"></label><label>${T('Тақырып', 'Тема')}<input name="topic" list="topics" required value="${x.topic}"></label></div>
    <datalist id="subj">${[...new Set([...SUBJECTS, ...list.subjects.map((s) => s.subject)])].map((s) => html`<option value="${s}">`)}</datalist><datalist id="topics">${[...new Set(list.subjects.map((s) => s.topic))].map((s) => html`<option value="${s}">`)}</datalist>
    <div class="cols"><label>${T('Сынып', 'Класс')}<select name="grade">${gradeOptions(x.grade)}</select></label><label>${T('Тіл', 'Язык')}<select name="lang">${langOptions(x.lang)}</select></label><label>${T('Қиындығы', 'Сложность')}<select name="difficulty">${options(Object.entries(LEVEL()), x.difficulty)}</select></label></div>
    <label>${T('Сұрақ', 'Вопрос')}<textarea name="body" required>${x.body}</textarea><span class="hint">${T('Формуланы $ белгісінің арасына жазыңыз, мысалы', 'Формулы пишите между знаками $, например')} <code>\\frac{3}{4}</code></span></label>
    <label>${T('Сурет', 'Картинка')}<input type="file" id="img" accept="image/png,image/jpeg,image/webp"></label>
    <label>${T('Жауап түрі', 'Тип ответа')}<select name="type">${options(Object.entries(TYPES()), x.type)}</select></label><div id="ansbox"></div>
    <label>${T('Шешуі мен түсіндірмесі', 'Решение и пояснение')}<textarea name="explanation">${x.explanation}</textarea></label>${err}
    <div class="row"><button type="submit">${T('Сақтау', 'Сохранить')}</button>${isNew ? html`<label class="check" style="margin:0"><input type="checkbox" name="more" checked>${T('Сақтап, келесісін қосу', 'Сохранить и добавить следующий')}</label>` : html`<button class="danger" id="del">${T('Сұрақты өшіру', 'Удалить вопрос')}</button>`}</div></form>
    <aside><h2>${T('Оқушы осылай көреді', 'Так видит ученик')}</h2><div id="prev" class="try"></div></aside></div>`);
  const f = $('form'), type = () => f.elements.type.value, choice = () => ['single', 'multi'].includes(type());
  const preview = () => { show(html`<div class="pre">${f.elements.body.value}</div>${image ? html`<img src="${image}" alt=""><p><button class="danger sm" id="noimg">${T('Суретті алып тастау', 'Убрать картинку')}</button></p>` : ''}${choice() ? html`<div class="opts ${type()}">${opts.map((o, i) => html`<div class="opt"><span class="bub ${right.has(i) ? 'fill' : ''}">${LETTERS[i]}</span><span>${o}</span></div>`)}</div>` : ''}${f.elements.explanation.value ? html`<div class="item"><div class="exp pre">${f.elements.explanation.value}</div></div>` : ''}`, $('#prev')); on('#noimg', async () => { image = ''; preview(); }, $('#prev')); };
  const draw = () => {
    if (choice() && opts.length < 2) opts = ['', '', '', ''];
    if (type() === 'single' && right.size > 1) right = new Set([Math.min(...right)]);
    const box = $('#ansbox');
    box.innerHTML = String(choice() ? html`<fieldset><legend>${T('Нұсқалар. Дұрысын белгілеңіз', 'Варианты. Отметьте верный')}</legend>${opts.map((o, i) => html`<div class="row" style="flex-wrap:nowrap"><input type="${type() === 'single' ? 'radio' : 'checkbox'}" data-r="${i}" name="_r" ${checked(right.has(i))} aria-label="${LETTERS[i]} ${T('дұрыс', 'верно')}"><b>${LETTERS[i]}</b><input data-o="${i}" value="${o}" aria-label="${T('Нұсқа', 'Вариант')} ${LETTERS[i]}"></div>`)}
        <div class="row">${opts.length < 8 ? html`<button class="plain" id="more">${T('Нұсқа қосу', 'Добавить вариант')}</button>` : ''}${opts.length > 2 ? html`<button class="plain" id="less">${T('Соңғысын алып тастау', 'Убрать последний')}</button>` : ''}</div></fieldset>`
      : html`<label>${T('Дұрыс жауап', 'Правильный ответ')}<input id="ans" value="${x.options.length ? '' : x.answer.join(' | ')}"><span class="hint">${T('Бірнеше дұрыс жазылуы болса, | белгісімен бөліңіз', 'Если верных написаний несколько, разделите знаком |')}</span></label>`);
    $$('[data-o]', box).forEach((i) => (i.oninput = () => { opts[i.dataset.o] = i.value; preview(); }));
    $$('[data-r]', box).forEach((i) => (i.onchange = () => { const k = Number(i.dataset.r); if (type() === 'single') right = new Set([k]); else i.checked ? right.add(k) : right.delete(k); preview(); }));
    on('#more', async () => { opts.push(''); draw(); }, box); on('#less', async () => { opts.pop(); right.delete(opts.length); draw(); }, box);
    preview();
  };
  f.elements.type.onchange = draw; f.elements.body.oninput = f.elements.explanation.oninput = preview;
  $('#img').onchange = async (e) => { if (!e.target.files[0]) return; try { image = await upload(e.target.files[0]); preview(); } catch (z) { toast(z.message); } };
  draw();
  onForm('form', async (v) => {
    const body = { subject: v.subject, topic: v.topic, grade: v.grade, lang: v.lang, difficulty: Number(v.difficulty), type: v.type, body: v.body, explanation: v.explanation, image, options: choice() ? opts : [], answer: choice() ? [...right] : $('#ans').value.split('|').map((s) => s.trim()).filter(Boolean) };
    const r = await api(isNew ? 'POST' : 'PUT', '/staff/questions' + (isNew ? '' : '/' + id), body);
    toast(r.regraded ? T(`Сақталды. ${r.regraded} жұмыс қайта есептелді`, `Сохранено. Пересчитано работ: ${r.regraded}`) : T('Сақталды', 'Сохранено'));
    if (isNew && v.more) { Object.assign(F, { subject: v.subject, topic: v.topic, grade: v.grade, q: '', page: 1, lang: '', difficulty: '' }); reload(); } else go('#/staff/questions');
  });
  on('#del', async () => { if (await ask(T('Сұрақты базадан өшіресіз бе?', 'Удалить вопрос из базы?'))) { await api('DELETE', '/staff/questions/' + id); go('#/staff/questions'); } });
}
async function importPage() {
  const XL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  show(html`${back('#/staff/questions', T('Сұрақ базасы', 'База вопросов'))}<h1>${T('Excel-ден сұрақ жүктеу', 'Загрузка вопросов из Excel')}</h1>
    <ul style="max-width:68ch;padding-left:1.2rem"><li><a href="/api/staff/import/template">${T('Үлгі файлды жүктеп алыңыз', 'Скачайте шаблон')}</a>${T(', ішіндегі төрт мысалды өз сұрағыңызбен ауыстырыңыз.', ' и замените четыре примера своими вопросами.')}</li>
      <li>${T('Нұсқасы бар сұраққа A–E бағандарын толтырып, дұрыс жауапқа әрпін жазыңыз: C немесе A, C.', 'Для вопроса с вариантами заполните столбцы A–E, в ответе укажите букву: C или A, C.')}</li>
      <li>${T('РФММ сияқты ашық сұрақта A–E бос қалады, дұрыс жауапқа санның немесе сөздің өзін жазыңыз.', 'Для открытых вопросов, как в РФМШ, оставьте A–E пустыми и впишите сам ответ: число или слово.')}</li>
      <li>${T('Суретті жүктеген соң сұрақтың өзінен қосасыз.', 'Картинку добавите после загрузки, открыв вопрос.')}</li></ul>
    <label style="max-width:27rem">${T('Толтырылған файл (.xlsx)', 'Заполненный файл (.xlsx)')}<input type="file" id="x" accept=".xlsx"></label><div id="out" aria-live="polite"></div>`);
  $('#x').onchange = async (e) => {
    const file = e.target.files[0], out = $('#out'); if (!file) return;
    try {
      const buf = await file.arrayBuffer(), d = await api('POST', '/staff/import', buf, XL);
      show(html`${d.errors.length ? html`<section><h2 class="red">${T(`${d.errors.length} жолда қате бар`, `Ошибок: ${d.errors.length}`)}</h2><ul class="list">${d.errors.map((r) => html`<li><span class="tag r">${T(`${r.row}-жол`, `строка ${r.row}`)}</span><div class="t">${T(r.kk, r.ru)}</div></li>`)}</ul><p style="margin-top:1rem">${T('Файлды түзетіп, қайта таңдаңыз.', 'Исправьте файл и выберите его снова.')}</p></section>` : ''}
        ${d.questions.length ? html`<section><div class="row between"><h2>${T(`${d.questions.length} сұрақ дұрыс оқылды`, `Прочитано вопросов: ${d.questions.length}`)}</h2>${d.errors.length ? '' : html`<button id="save">${T('Базаға қосу', 'Добавить в базу')}</button>`}</div><ul class="list">${d.questions.map((q) => html`<li><div class="t">${qInfo(q)}</div></li>`)}</ul></section>` : d.errors.length ? '' : html`<p class="empty">${T('Файлда сұрақ жоқ.', 'В файле нет вопросов.')}</p>`}`, out);
      on('#save', async () => { const r = await api('POST', '/staff/import?save=1', buf, XL); toast(T(`${r.ids.length} сұрақ қосылды`, `Добавлено вопросов: ${r.ids.length}`) + (r.skipped ? T(`, ${r.skipped} сұрақ базада бұрыннан бар`, `, уже были в базе: ${r.skipped}`) : '')); go('#/staff/questions'); }, out);
    } catch (z) { show(html`<p class="err">${z.message}</p>`, out); }
    e.target.value = '';
  };
}

// ---------- тест ----------
async function testEdit(cid, tid) {
  const isNew = tid === 'new', c = await api('GET', '/staff/courses/' + cid);
  const d = isNew ? { test: { duration_min: 120, max_attempts: 1, review: 'after_submit' }, questions: [], started: 0 } : await api('GET', '/staff/tests/' + tid), t = d.test, picked = d.questions;
  show(html`${back('#/staff/course/' + cid, c.course.title)}<form><h1>${isNew ? T('Жаңа тест', 'Новый тест') : t.title}</h1>${d.started ? html`<p class="empty">${T(`Тестті ${d.started} рет бастаған. Сұрақ тізімін өзгертсеңіз, ол тек жаңадан бастағандарға әсер етеді.`, `Тест уже начинали: ${d.started}. Изменения списка вопросов затронут только новые попытки.`)}</p>` : ''}
    <label>${T('Атауы', 'Название')}<input name="title" required value="${t.title}" placeholder="${T('Mock 1. Математика', 'Mock 1. Математика')}"></label>
    <div class="cols"><label>${T('Уақыты, минут', 'Время, минут')}<input name="duration_min" type="number" min="1" max="600" required value="${t.duration_min}"></label><label>${T('Неше рет тапсыруға болады', 'Сколько попыток')}<input name="max_attempts" type="number" min="1" max="100" required value="${t.max_attempts}"></label><label>${T('Ашылады', 'Открывается')}<input name="opens_at" type="datetime-local" value="${toLocal(t.opens_at)}"></label><label>${T('Жабылады', 'Закрывается')}<input name="closes_at" type="datetime-local" value="${toLocal(t.closes_at)}"></label></div>
    <div class="cols"><label>${T('Дұрыс жауаптар қашан көрінеді', 'Когда показать правильные ответы')}<select name="review">${options([['after_submit', T('Тапсырған соң бірден', 'Сразу после сдачи')], ['after_close', T('Тест жабылған соң', 'После закрытия теста')], ['never', T('Көрсетілмейді', 'Не показывать')]], t.review)}</select></label><label>${T('Қай сабақтың үй тапсырмасы', 'Домашнее задание к уроку')}<select name="lesson_id">${options([['', T('Жеке тест', 'Отдельный тест')], ...c.lessons.map((l) => [l.id, l.title])], t.lesson_id)}</select></label></div>
    <label>${T('Нұсқау', 'Инструкция')}<textarea name="description" style="min-height:4rem">${t.description}</textarea></label>
    <label class="check"><input type="checkbox" name="shuffle" ${checked(t.shuffle)}>${T('Сұрақтарды әр оқушыға араластыру', 'Перемешивать вопросы для каждого ученика')}</label>${pubBox(t.published)}
    <h2 id="cnt"></h2><ul class="list" id="picked"></ul>${err}<div class="row"><button type="submit">${T('Тестті сақтау', 'Сохранить тест')}</button>${isNew ? '' : html`<a href="#/staff/results/${tid}">${T('Нәтижелер', 'Результаты')}</a><button class="danger" id="del">${T('Тестті өшіру', 'Удалить тест')}</button>`}</div></form>
    <section style="margin-top:3rem"><h2>${T('Базадан сұрақ таңдау', 'Выбрать вопросы из базы')}</h2><div id="bank"></div></section>`);
  const drawPicked = () => {
    const box = $('#picked'); $('#cnt').textContent = T(`Тесттегі сұрақтар: ${picked.length}, барлығы ${picked.reduce((s, x) => s + x.points, 0)} ұпай`, `Вопросов в тесте: ${picked.length}, всего баллов: ${picked.reduce((s, x) => s + x.points, 0)}`);
    show(picked.length ? html`${picked.map((x, i) => html`<li><span class="num mute">${i + 1}</span><div class="t">${qInfo(x)}</div><label style="margin:0;width:6rem" class="small">${T('Ұпай', 'Баллы')}<input data-pt="${i}" type="number" min="0.5" step="0.5" value="${x.points}"></label>${i ? html`<button class="plain small" data-up="${i}">${T('Жоғары', 'Выше')}</button>` : ''}<button class="danger sm" data-rm="${i}">${T('Алып тастау', 'Убрать')}</button></li>`)}` : html`<li class="mute">${T('Төмендегі базадан сұрақ қосыңыз.', 'Добавьте вопросы из базы ниже.')}</li>`, box);
    $$('[data-pt]', box).forEach((i) => (i.onchange = () => { picked[i.dataset.pt].points = Number(i.value) || 1; drawPicked(); }));
    on('[data-rm]', async (b) => { picked.splice(b.dataset.rm, 1); drawPicked(); await bank(); }, box);
    on('[data-up]', async (b) => { const i = Number(b.dataset.up); [picked[i - 1], picked[i]] = [picked[i], picked[i - 1]]; drawPicked(); }, box);
  };
  const bank = async () => {
    const b = await loadQ(), have = new Set(picked.map((x) => x.id)), free = b.questions.filter((x) => !have.has(x.id)), el = $('#bank');
    show(html`${filters(b)}${free.length ? html`<button class="ghost sm" id="all" style="margin-bottom:1rem">${T(`Осы беттегі ${free.length} сұрақты қосу`, `Добавить все на странице: ${free.length}`)}</button>` : ''}<ul class="list">${b.questions.map((x) => html`<li><div class="t">${qInfo(x)}</div>${have.has(x.id) ? html`<span class="tag">${T('Тестте бар', 'В тесте')}</span>` : html`<button class="sm ghost" data-pick="${x.id}">${T('Қосу', 'Добавить')}</button>`}</li>`)}</ul>${b.questions.length ? pager(b) : html`<p class="empty">${T('Сұрақ табылмады.', 'Вопросов не найдено.')} <a href="#/staff/import">${T('Excel-ден жүктеу', 'Загрузить из Excel')}</a></p>`}`, el);
    bindFilters(bank, el);
    const add = async (list) => { const pts = picked.at(-1)?.points || 1; picked.push(...list.map((x) => ({ ...x, points: pts }))); drawPicked(); await bank(); };
    on('[data-pick]', (x) => add(b.questions.filter((z) => z.id === Number(x.dataset.pick))), el); on('#all', () => add([...free].reverse()), el);
  };
  drawPicked(); await bank();
  onForm('main > form', async (v) => {
    const body = { ...v, duration_min: Number(v.duration_min), max_attempts: Number(v.max_attempts), opens_at: fromLocal(v.opens_at), closes_at: fromLocal(v.closes_at), questions: picked.map((x) => ({ id: x.id, points: x.points })) };
    await api(isNew ? 'POST' : 'PUT', isNew ? `/staff/courses/${cid}/tests` : `/staff/tests/${tid}`, body); toast(T('Тест сақталды', 'Тест сохранён')); go('#/staff/course/' + cid);
  }, document);
  on('#del', async () => { if (await ask(T('Тестті өшіресіз бе?', 'Удалить тест?'))) { await api('DELETE', '/staff/tests/' + tid); go('#/staff/course/' + cid); } });
}
async function results(id) {
  const d = await api('GET', `/staff/tests/${id}/results`);
  show(html`${back('#/staff/course/' + d.test.course_id, T('Курсқа оралу', 'Вернуться к курсу'))}<h1>${d.test.title}</h1>
    ${d.attempts.length ? html`<section class="wrap"><table><tr><th>${T('Оқушы', 'Ученик')}</th><th>${T('Балл', 'Балл')}</th><th>%</th><th>${T('Уақыты', 'Время')}</th><th>${T('Тапсырған күні', 'Дата сдачи')}</th><th></th></tr>${d.attempts.map((a) => html`<tr><td><a href="#/staff/student/${a.user_id}">${a.name}</a></td><td class="num">${a.score} / ${a.max_score}</td><td class="num">${pct(a.score, a.max_score)}</td><td class="num">${a.minutes} ${T('мин', 'мин')}</td><td class="num">${date(a.submitted_at)}</td><td><a href="#/staff/attempt/${a.id}">${T('Жұмысын көру', 'Открыть работу')}</a></td></tr>`)}</table></section>
      <section><h2>${T('Ең көп қателескен сұрақтар', 'Вопросы с наибольшим числом ошибок')}</h2><ul class="list">${d.questions.slice(0, 10).map((q) => html`<li><div class="t"><div class="pre">${q.body}</div><span class="mute small">${q.topic}</span></div><span class="num">${T(`${q.total} жұмыстың ${q.correct}-і дұрыс`, `Верно: ${q.correct} из ${q.total}`)}</span><a href="#/staff/question/${q.id}">${T('Сұрақты ашу', 'Открыть вопрос')}</a></li>`)}</ul></section>` : html`<p class="empty">${T('Әлі ешкім тапсырмаған.', 'Пока никто не сдал.')}</p>`}
    ${d.absent.length ? html`<section><h2>${T('Тапсырмағандар', 'Не сдавали')}</h2><p>${d.absent.map((u, i) => html`${i ? ', ' : ''}<a href="#/staff/student/${u.id}">${u.name}</a>`)}</p></section>` : ''}`);
}
async function attempt(id) { const { result: r } = await api('GET', '/staff/attempts/' + id); show(html`${back('#/staff/results/' + r.test.id, r.test.title)}<h1>${r.student}</h1>${resultView(r)}`); }
async function student(id) { const d = await api('GET', '/staff/students/' + id); show(html`<h1>${d.student.name}</h1><p>${phoneFmt(d.student.phone)}, ${gradeName(d.student.grade)}</p>${progressView(d)}`); }

// ---------- әкімші ----------
const ROLE = () => ({ student: T('Оқушы', 'Ученик'), parent: T('Ата-ана', 'Родитель'), teacher: T('Мұғалім', 'Учитель'), admin: T('Әкімші', 'Администратор') });
const U = { role: '', q: '' };
const newPassword = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
async function users() {
  const d = await api('GET', '/admin/users?' + new URLSearchParams(U)), R = ROLE();
  show(html`<h1>${T('Адамдар', 'Люди')} <span class="mute">${d.total}</span></h1>
    <details style="margin-bottom:2rem"><summary><b>${T('Адам қосу', 'Добавить человека')}</b></summary><form id="add" style="max-width:44rem;margin-top:1rem"><div class="cols"><label>${T('Рөлі', 'Роль')}<select name="role">${options(Object.entries(R), 'teacher')}</select></label><label>${T('Аты-жөні', 'Имя и фамилия')}<input name="name" required></label><label>${T('Телефон', 'Телефон')}<input name="phone" type="tel" required></label></div><div class="cols"><label>${T('Сынып (оқушыға)', 'Класс (для ученика)')}<select name="grade">${gradeOptions()}</select></label><label>${T('Құпиясөз', 'Пароль')}<input name="password" required minlength="8" autocomplete="off" value="${newPassword()}"></label></div><p class="hint">${T('Телефон мен құпиясөзді адамның өзіне жіберіңіз. Ол кіргесін құпиясөзін ауыстыра алады.', 'Отправьте человеку телефон и пароль. После входа он сможет сменить пароль.')}</p>${err}<button type="submit">${T('Қосу', 'Добавить')}</button></form></details>
    <form id="s" class="cols"><label>${T('Рөлі', 'Роль')}<select name="role">${options([['', T('Барлығы', 'Все')], ...Object.entries(R)], U.role)}</select></label><label>${T('Аты немесе телефоны', 'Имя или телефон')}<input name="q" type="search" value="${U.q}"></label></form>
    <ul class="list">${d.users.map((u) => html`<li><div class="t"><b>${u.role === 'student' ? html`<a href="#/staff/student/${u.id}">${u.name}</a>` : u.name}</b> <span class="tag">${R[u.role]}</span> ${u.active ? '' : html`<span class="tag r">${T('Бұғатталған', 'Заблокирован')}</span>`}<div class="mute small">${phoneFmt(u.phone)}${u.grade ? ', ' + gradeName(u.grade) : ''}</div></div><button class="ghost sm" data-pw="${u.id}">${T('Жаңа құпиясөз', 'Новый пароль')}</button>${u.id === S.user.id ? '' : html`<button class="danger sm" data-act="${u.id}" data-to="${u.active ? '' : 1}">${u.active ? T('Бұғаттау', 'Заблокировать') : T('Ашу', 'Разблокировать')}</button>`}</li>`)}</ul>${d.total > d.users.length ? html`<p class="mute">${T('Алғашқы 200 адам көрсетілді. Іздеуді қолданыңыз.', 'Показаны первые 200. Воспользуйтесь поиском.')}</p>` : ''}`);
  $('#s').onsubmit = (e) => { e.preventDefault(); }; $$('#s select,#s input').forEach((i) => (i.onchange = () => { U[i.name] = i.value; reload(); }));
  onForm('#add', async (v) => { await api('POST', '/admin/users', v); await tell(T(`Аккаунт ашылды.\nТелефон: ${v.phone}\nҚұпиясөз: ${v.password}`, `Аккаунт создан.\nТелефон: ${v.phone}\nПароль: ${v.password}`)); reload(); });
  on('[data-pw]', async (b) => { if (!await ask(T('Ескі құпиясөз жұмыс істемей қалады. Жаңасын қоясыз ба?', 'Старый пароль перестанет работать. Задать новый?'))) return; const password = newPassword(); await api('PATCH', '/admin/users/' + b.dataset.pw, { password }); await tell(T('Жаңа құпиясөз', 'Новый пароль') + ': ' + password); if (Number(b.dataset.pw) === S.user.id) location.reload(); });
  on('[data-act]', async (b) => { await api('PATCH', '/admin/users/' + b.dataset.act, { active: !!b.dataset.to }); reload(); });
}
export const staffRoutes = { home, course, courseEdit, lessonEdit, testEdit, results, attempt, student, questions, questionEdit, importPage, users };
