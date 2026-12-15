// ==UserScript==
// @name         Krisha — только хозяева
// @namespace    tasy-krisha-owners
// @version      1.0
// @description  Скрывает объявления риелторов и агентств на krisha.kz, собирает объявления хозяев со всех страниц поиска
// @match        https://krisha.kz/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  // ---------- настройки (хранятся в браузере) ----------
  const KEY = 'krishaOwners.v1';
  const DEFAULTS = {
    enabled: true,
    hideUnknown: false, // скрывать карточки, где не указано ни "хозяин", ни "специалист"
    stopWords: [
      'специалист', 'агентств', 'риелтор', 'риэлтор', 'риелтер', 'маклер',
      'комисси', 'агент', 'эксклюзив', 'застройщик', 'брокер',
      'realty', 'estate', 'консультац', 'сопровождение сделки'
    ],
    blacklist: [] // id объявлений, вручную отмеченных как риелторские
  };
  const load = () => Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(KEY) || '{}'));
  const save = (s) => localStorage.setItem(KEY, JSON.stringify(s));
  let S = load();

  // Параметры, переданные со страницы поиска через #hash (mkr, period)
  const hash = new URLSearchParams(location.hash.slice(1));
  const MKR = (hash.get('mkr') || '').trim();
  const MONTHLY = hash.get('period') === 'month';

  const norm = (t) => (t || '').toLowerCase().replace(/\s+/g, ' ').replace(/ё/g, 'е');
  const mkrVariants = (m) => {
    const n = norm(m);
    return [n, n.replace(/[-\s]/g, ''), n.replace(/-/g, ' ')];
  };

  // ---------- классификация карточки ----------
  // Возвращает {kind: 'owner'|'agent'|'unknown', reason}
  // Хозяева часто пишут «риелторам не беспокоить», «без комиссии», «без посредников» —
  // такие фразы вырезаем, чтобы они не делали объявление «риелторским».
  const NEG = /(без|нет)\s+[а-я]+\s*(и|или|,)\s*(комисси|посредник|риелтор|риэлтор|агент)[а-я]*|(без|не|нет)\s+(услуг\s+)?(риелтор|риэлтор|агент|посредник|комисси|маклер)[а-я]*|(риелтор|риэлтор|агент|посредник|маклер)[а-я]*\s*(,\s*)?(просьба\s+)?(не\s+(беспоко|звон|пиш)|просьба\s+не)[а-я]*/g;

  function classify(card) {
    const id = cardId(card);
    if (id && S.blacklist.includes(id)) return { kind: 'agent', reason: 'в вашем чёрном списке' };
    const text = norm(card.innerText).replace(/хозяин недвижимости/g, 'хозяин').replace(NEG, ' ');
    const hit = S.stopWords.find((w) => w && text.includes(norm(w)));
    if (/хозяин/.test(text)) {
      if (hit && hit !== 'специалист') return { kind: 'agent', reason: 'отмечен хозяином, но в тексте: «' + hit + '»' };
      return { kind: 'owner', reason: 'указан хозяин' };
    }
    if (hit) return { kind: 'agent', reason: 'в тексте: «' + hit + '»' };
    return { kind: 'unknown', reason: 'тип продавца не указан' };
  }

  function matchesExtra(card) {
    const text = norm(card.innerText);
    if (MKR && !mkrVariants(MKR).some((v) => text.replace(/[-\s]/g, '').includes(v.replace(/[-\s]/g, '')))) return false;
    if (MONTHLY && /(сутк|посуточ|почасов|час)/.test(text)) return false;
    return true;
  }

  const cardId = (c) => c.getAttribute('data-id') || ((c.querySelector('a[href*="/a/show/"]') || {}).href || '').match(/show\/(\d+)/)?.[1] || '';
  const cardsIn = (root) => Array.from(root.querySelectorAll('.a-card[data-id], .a-card'))
    .filter((c, i, a) => a.indexOf(c) === i && cardId(c));

  // ---------- фильтр текущей страницы ----------
  function apply() {
    let shown = 0, hidden = 0;
    for (const c of cardsIn(document)) {
      const r = classify(c);
      const ok = r.kind === 'owner' || (r.kind === 'unknown' && !S.hideUnknown);
      const keep = !S.enabled || (ok && matchesExtra(c));
      c.style.display = keep ? '' : 'none';
      keep ? shown++ : hidden++;
      badge(c, r);
    }
    stat.textContent = `Показано: ${shown} · скрыто: ${hidden}`;
  }

  function badge(c, r) {
    let b = c.querySelector('.ko-badge');
    if (!b) {
      b = document.createElement('div');
      b.className = 'ko-badge';
      b.style.cssText = 'margin:6px 0;font:12px/1.4 sans-serif;display:flex;gap:8px;align-items:center';
      c.prepend(b);
    }
    const key = r.kind + '|' + r.reason;
    if (b.dataset.k === key) return;
    b.dataset.k = key;
    const color = { owner: '#1a7f37', agent: '#c62828', unknown: '#8a6d00' }[r.kind];
    const label = { owner: 'ХОЗЯИН', agent: 'РИЕЛТОР', unknown: 'НЕ ЯСНО' }[r.kind];
    b.innerHTML = `<b style="color:#fff;background:${color};padding:1px 6px;border-radius:4px">${label}</b><span style="color:#555">${r.reason}</span>`;
    const btn = document.createElement('button');
    btn.textContent = 'Это риелтор';
    btn.style.cssText = 'margin-left:auto;font-size:11px;cursor:pointer';
    btn.onclick = (e) => {
      e.preventDefault(); e.stopPropagation();
      S.blacklist.push(cardId(c)); save(S); apply();
    };
    if (r.kind !== 'agent') b.appendChild(btn);
  }

  // ---------- сбор со всех страниц ----------
  async function collectAll() {
    const max = parseInt(prompt('Сколько страниц поиска просмотреть?', '10'), 10) || 10;
    const results = [];
    const seen = new Set();
    for (let page = 1; page <= max; page++) {
      const u = new URL(location.href);
      u.hash = '';
      u.searchParams.set('page', page);
      stat.textContent = `Читаю страницу ${page} из ${max}…`;
      let doc;
      try {
        const res = await fetch(u.href, { credentials: 'include' });
        if (!res.ok) break;
        doc = new DOMParser().parseFromString(await res.text(), 'text/html');
      } catch (e) { break; }
      const cards = cardsIn(doc);
      if (!cards.length) break;
      let fresh = 0;
      for (const c of cards) {
        const id = cardId(c);
        if (seen.has(id)) continue;
        seen.add(id); fresh++;
        // innerText не работает в непоказанном документе — используем textContent
        Object.defineProperty(c, 'innerText', { get: () => c.textContent });
        const r = classify(c);
        if (r.kind === 'agent' || (r.kind === 'unknown' && S.hideUnknown) || !matchesExtra(c)) continue;
        const q = (sel) => (c.querySelector(sel)?.textContent || '').replace(/\s+/g, ' ').trim();
        results.push({
          id, kind: r.kind,
          title: q('.a-card__title') || q('a[href*="/a/show/"]'),
          price: q('.a-card__price'),
          address: q('.a-card__subtitle'),
          text: q('.a-card__text-preview').slice(0, 200),
          url: 'https://krisha.kz/a/show/' + id
        });
      }
      if (!fresh) break;
      await new Promise((r) => setTimeout(r, 1500 + Math.random() * 1500)); // бережно к сайту
    }
    showResults(results);
  }

  function showResults(list) {
    stat.textContent = `Найдено объявлений хозяев: ${list.length}`;
    const w = document.createElement('div');
    w.style.cssText = 'position:fixed;inset:5% 5%;z-index:100000;background:#fff;border:1px solid #ccc;border-radius:10px;box-shadow:0 10px 40px rgba(0,0,0,.3);overflow:auto;padding:16px;font:14px sans-serif';
    const esc = (s) => String(s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
    w.innerHTML = `<div style="display:flex;gap:8px;align-items:center;margin-bottom:10px">
        <b style="font-size:16px">Объявления от хозяев: ${list.length}</b>
        <button id="ko-csv">Скачать CSV (Excel)</button>
        <button id="ko-close" style="margin-left:auto">Закрыть</button></div>
      <table style="border-collapse:collapse;width:100%">${list.map((r) => `<tr style="border-top:1px solid #eee">
        <td style="padding:6px"><b style="color:${r.kind === 'owner' ? '#1a7f37' : '#8a6d00'}">${r.kind === 'owner' ? 'Хозяин' : 'Не ясно'}</b></td>
        <td style="padding:6px"><a href="${r.url}" target="_blank">${esc(r.title)}</a><br><small>${esc(r.address)}</small></td>
        <td style="padding:6px;white-space:nowrap">${esc(r.price)}</td>
        <td style="padding:6px;color:#555"><small>${esc(r.text)}</small></td></tr>`).join('')}</table>`;
    document.body.appendChild(w);
    w.querySelector('#ko-close').onclick = () => w.remove();
    w.querySelector('#ko-csv').onclick = () => {
      const cols = ['kind', 'title', 'price', 'address', 'url', 'text'];
      const csv = '﻿' + [cols.join(';')].concat(list.map((r) => cols.map((k) => '"' + String(r[k]).replace(/"/g, '""') + '"').join(';'))).join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = 'krisha-hozyaeva.csv';
      a.click();
    };
  }

  // ---------- панель управления ----------
  const panel = document.createElement('div');
  panel.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:99999;background:#fff;border:2px solid #1a7f37;border-radius:10px;padding:10px 12px;font:13px/1.5 sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.2);max-width:260px';
  panel.innerHTML = `<b>🏠 Только хозяева</b>${MKR ? `<div>Микрорайон: <b>${MKR.replace(/</g, '')}</b></div>` : ''}
    <label style="display:block"><input type="checkbox" id="ko-en"> фильтр включён</label>
    <label style="display:block"><input type="checkbox" id="ko-unk"> скрывать «не ясно»</label>
    <div id="ko-stat" style="color:#555;margin:4px 0"></div>
    <button id="ko-all" style="width:100%;margin-bottom:4px">Собрать со всех страниц</button>
    <button id="ko-words" style="width:100%;margin-bottom:4px">Стоп-слова</button>
    <button id="ko-who" style="width:100%">Включить фильтр Krisha «от хозяев»</button>`;
  document.body.appendChild(panel);
  const stat = panel.querySelector('#ko-stat');
  const en = panel.querySelector('#ko-en');
  const unk = panel.querySelector('#ko-unk');
  en.checked = S.enabled; unk.checked = S.hideUnknown;
  en.onchange = () => { S.enabled = en.checked; save(S); apply(); };
  unk.onchange = () => { S.hideUnknown = unk.checked; save(S); apply(); };
  panel.querySelector('#ko-all').onclick = collectAll;
  panel.querySelector('#ko-words').onclick = () => {
    const v = prompt('Стоп-слова через запятую (если встречаются в объявлении — это риелтор):', S.stopWords.join(', '));
    if (v !== null) { S.stopWords = v.split(',').map((x) => x.trim()).filter(Boolean); save(S); apply(); }
  };
  const whoBtn = panel.querySelector('#ko-who');
  if (new URL(location.href).searchParams.get('das[who]') === '1') whoBtn.remove();
  else whoBtn.onclick = () => { const u = new URL(location.href); u.searchParams.set('das[who]', '1'); location.href = u.href; };

  apply();
  // карточки могут подгружаться динамически
  new MutationObserver((muts) => {
    const own = muts.every((m) => panel.contains(m.target) || m.target.closest?.('.ko-badge') ||
      Array.from(m.addedNodes).every((n) => n.classList?.contains('ko-badge')));
    if (own) return;
    clearTimeout(apply.t); apply.t = setTimeout(apply, 300);
  })
    .observe(document.body, { childList: true, subtree: true });
})();
