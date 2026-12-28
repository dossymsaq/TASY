// Блоктарды скроллмен екі бағытта да қозғалту және тінтуірге қарай еңкейту
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const groups = [
    ['.brand .logo', 'pop'], ['.brand > p', 'right'], ['.perks li', ''],
    ['.name', 'left'], ['.acts > *', 'right'],
    ['.tiles a', 'pop'], ['#services', ''], ['.cards article', ''], ['.phone', 'right'],
    ['.about > div', 'left'], ['.about li', ''],
    ['#includes h2', 'left'], ['.inc article', ''], ['.inc li', 'left'],
    ['.rates h2, .rates .note', 'left'], ['#rates a', 'left'], ['#order', 'right'],
    ['#ba .phead', 'left'], ['#slider', ''],
    ['.reviews > svg', 'pop'], ['.reviews > div', 'left'], ['#rev', 'right'], ['.pill', 'pop'],
  ];
  const slider = document.querySelector('#slider');
  const cut = document.querySelector('#cut');
  const hero = document.querySelector('.cover-img');
  const items = [];
  for (const [sel, kind] of groups) {
    document.querySelectorAll(sel).forEach((el) => {
      const i = Math.min([...el.parentElement.children].indexOf(el), 5);
      el.style.setProperty('--d', i * 0.09 + 's');
      el.classList.add('rv');
      if (kind) el.classList.add(kind);
      items.push({ el, kind, i });
    });
  }

  const clamp = (n) => Math.min(1, Math.max(0, n));
  let vh, max;
  // Блоктың беттегі тұрақты орны: анимациядағы ығысу есепке кірмейді
  function measure() {
    vh = innerHeight;
    max = document.documentElement.scrollHeight - vh;
    for (const it of items) {
      const box = it.el.offsetParent === undefined ? it.el.parentElement : it.el; // svg-де offsetTop жоқ
      let top = 0;
      for (let n = box; n; n = n.offsetParent) top += n.offsetTop;
      it.top = top;
      it.bottom = top + box.offsetHeight;
    }
    draw();
  }

  // Төменгі жиектен кіреді, жоғарғы жиектен шығады. Кері скроллда дәл сол жол кері жүреді.
  function draw() {
    const y = scrollY;
    for (const { el, kind, i, top, bottom } of items) {
      const from = top - vh + i * 28;
      const to = Math.min(from + vh * 0.32, max);
      const enter = top < vh || to <= from ? 1 : clamp((y - from) / (to - from));
      const zone = Math.max(1, Math.min(vh * 0.22, bottom));
      const leave = clamp((bottom - y) / zone);
      const a = 1 - (1 - enter) ** 2; // басында жылдам, соңында жұмсақ
      const e = 1 - a;
      const l = 1 - leave;
      const dx = kind === 'left' ? -90 * e : kind === 'right' ? 110 * e : 0;
      const dy = (kind ? 0 : 80 * e) - 50 * l;
      el.style.translate = `${dx.toFixed(1)}px ${dy.toFixed(1)}px`;
      el.style.opacity = Math.min(a, 1 - 0.85 * l).toFixed(3);
      if (kind === 'pop') el.style.scale = e || l ? (1 - 0.4 * e - 0.15 * l).toFixed(3) : '';
      if (el === slider && !held) {
        cut.value = 85 - 70 * clamp((y + vh - top) / (vh + bottom - top));
        el.style.setProperty('--x', cut.value + '%');
      }
    }
    hero.style.translate = `0 ${(Math.min(y, vh) * 0.22).toFixed(1)}px`;
  }

  // «Дейін/кейін» тұтқасы скроллмен жүреді, адам ұстаған соң өз еркінде қалады
  let held = false;
  for (const e of ['pointerdown', 'keydown']) cut.addEventListener(e, () => { held = true; }, { once: true });

  let queued = false;
  addEventListener('scroll', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; draw(); });
  }, { passive: true });
  addEventListener('resize', measure);
  new ResizeObserver(measure).observe(document.body);
  measure();
  for (const it of items) if (it.top < scrollY + vh && it.bottom > scrollY) it.el.classList.add('in');

  document.querySelectorAll('.tiles a, .cards article').forEach((el) => {
    el.classList.add('tilt');
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--ry', ((e.clientX - r.left) / r.width - 0.5) * 14 + 'deg');
      el.style.setProperty('--rx', (0.5 - (e.clientY - r.top) / r.height) * 10 + 'deg');
    });
    el.addEventListener('pointerleave', () => { el.style.removeProperty('--rx'); el.style.removeProperty('--ry'); });
  });

  // Сома өзгергенде секіріп қояды
  const total = document.querySelector('#total');
  new MutationObserver(() => { total.classList.remove('bump'); void total.offsetWidth; total.classList.add('bump'); }).observe(total, { childList: true });
}
