// Блоктарды скроллда шығару, еңкейту және «Дейін/кейін» слайдерін көрсету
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
  const seen = new IntersectionObserver((list) => {
    for (const { target, isIntersecting } of list) {
      if (!isIntersecting) continue;
      seen.unobserve(target);
      target.classList.add('in');
      if (target.id === 'slider') sweep(target);
    }
  }, { threshold: 0.12 });
  for (const [sel, kind] of groups) {
    document.querySelectorAll(sel).forEach((el) => {
      const i = [...el.parentElement.children].indexOf(el);
      el.style.setProperty('--d', Math.min(i, 5) * 0.09 + 's');
      el.classList.add('rv');
      if (kind) el.classList.add(kind);
      seen.observe(el);
    });
  }

  // Слайдер бір рет өзі жүріп өтеді, адам ұстаған бойда тоқтайды
  function sweep(box) {
    const cut = document.querySelector('#cut');
    let stop = false;
    for (const e of ['pointerdown', 'keydown']) cut.addEventListener(e, () => { stop = true; }, { once: true });
    const t0 = performance.now() + 700;
    requestAnimationFrame(function step(t) {
      if (stop) return;
      const k = Math.min(1, Math.max(0, (t - t0) / 3600));
      cut.value = 50 + 38 * Math.sin(k * Math.PI * 2);
      box.style.setProperty('--x', cut.value + '%');
      if (k < 1) requestAnimationFrame(step);
    });
  }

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
