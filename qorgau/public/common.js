// Ортақ көмекші функциялар: тіл, API, тақырып (header), хабарламалар.
const Q = {
  lang: localStorage.getItem('qorgau_lang') === 'ru' ? 'ru' : 'kk',
  user: null,
  config: null,
};

function t(key) {
  return I18N[Q.lang][key] ?? I18N.kk[key] ?? key;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function applyI18n(root = document) {
  document.documentElement.lang = Q.lang === 'ru' ? 'ru' : 'kk';
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll('.lang-switch button').forEach((b) => b.classList.toggle('active', b.dataset.lang === Q.lang));
}

function setLang(lang, rerender) {
  Q.lang = lang === 'ru' ? 'ru' : 'kk';
  localStorage.setItem('qorgau_lang', Q.lang);
  applyI18n();
  if (Q.user) api('PATCH', '/api/me', { lang: Q.lang }).catch(() => {});
  if (rerender) rerender();
}

class ApiError extends Error {
  constructor(code, status) { super(code); this.code = code; this.status = status; }
}

async function api(method, url, body, { form } = {}) {
  const opts = { method, headers: {}, credentials: 'same-origin' };
  if (form) opts.body = form;
  else if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  const res = await fetch(url, opts);
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (!res.ok) throw new ApiError(data?.error || 'generic', res.status);
  return data;
}

function errText(e) {
  const k = 'err_' + (e?.code || 'generic');
  return I18N[Q.lang][k] ? t(k) : t('err_generic');
}

function toast(msg, kind = 'info') {
  let box = document.getElementById('toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

const SHIELD = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8.3-7 9.5C8 19.3 5 15.5 5 11V6l7-3z"/><path d="M9 12l2 2 4-4"/></svg>';

function renderHeader(el, { onLang, links = '' } = {}) {
  el.innerHTML = `
    <a class="brand" href="/">
      <span class="brand-logo">${SHIELD}</span>
      <span><b>QORGAU AI</b><small data-i18n="brand_sub"></small></span>
    </a>
    <nav class="nav">${links}</nav>
    <div class="lang-switch" role="group" aria-label="Language">
      <button type="button" data-lang="kk">KZ</button><button type="button" data-lang="ru">RU</button>
    </div>`;
  el.querySelectorAll('.lang-switch button').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang, onLang)));
  applyI18n(el);
}

async function loadMe() {
  try { Q.user = (await api('GET', '/api/me')).user; } catch { Q.user = null; }
  return Q.user;
}

function fmtDate(iso) {
  if (!iso) return '—';
  const s = String(iso).slice(0, 10).split('-');
  return s.length === 3 ? `${s[2]}.${s[1]}.${s[0]}` : iso;
}

function fmtMoney(n) {
  return Number(n || 0).toLocaleString('ru-RU').replace(/,/g, ' ');
}
