/* ============ ОСЫ ЖЕРДІ ӨЗГЕРТІҢІЗ / EDIT HERE ============ */
const CONFIG = {
  // WhatsApp нөмірі: тек цифрлар, 7-ден басталады (мысалы 77011234567)
  WA_NUMBER: "70000000000",
  // Kaspi төлем сілтемесі (Kaspi Pay / Kaspi QR сілтемесі)
  KASPI_LINK: "https://pay.kaspi.kz/pay/i4loqjrw",
  // Пакеттер мен бағалар (₸)
  PLANS: {
    base:   { name: "КІТАП",             price: "7 990 ₸"  },
    pro:    { name: "КІТАП + КЕҢЕС",     price: "19 990 ₸" },
    expert: { name: "ТОЛЫҚ СҮЙЕМЕЛДЕУ",  price: "Келісім бойынша" }
  }
};
/* ========================================================== */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- prices from config ---------- */
$$("[data-price]").forEach(el => { const p = CONFIG.PLANS[el.dataset.price]; if (p) el.textContent = p.price; });

/* ---------- cadastral map SVG ---------- */
function rng(seed){ let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function cadastre(svg, { w = 800, h = 800, cols = 7, rows = 7, seed = 7, hi = [] } = {}) {
  const R = rng(seed), NS = "http://www.w3.org/2000/svg";
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.setAttribute("preserveAspectRatio", "xMidYMid slice");
  const cw = w / cols, ch = h / rows, pts = [];
  for (let y = 0; y <= rows; y++) { pts[y] = []; for (let x = 0; x <= cols; x++) {
    const edge = x === 0 || y === 0 || x === cols || y === rows;
    pts[y][x] = [x * cw + (edge ? 0 : (R() - .5) * cw * .45), y * ch + (edge ? 0 : (R() - .5) * ch * .45)];
  } }
  const g = document.createElementNS(NS, "g");
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const p = [pts[y][x], pts[y][x + 1], pts[y + 1][x + 1], pts[y + 1][x]];
    const poly = document.createElementNS(NS, "polygon");
    poly.setAttribute("points", p.map(q => q.join(",")).join(" "));
    const isHi = hi.some(([a, b]) => a === x && b === y);
    const built = !isHi && R() < .42;
    poly.setAttribute("fill", isHi ? "rgba(200,240,49,.18)" : built ? "rgba(255,255,255,.035)" : "transparent");
    poly.setAttribute("stroke", isHi ? "#C8F031" : "#2C4038");
    poly.setAttribute("stroke-width", isHi ? 3 : 1.2);
    if (isHi) { poly.setAttribute("stroke-dasharray", "10 7"); poly.classList.add("hi"); }
    g.appendChild(poly);
    if (built) {
      const cx = (p[0][0] + p[2][0]) / 2, cy = (p[0][1] + p[2][1]) / 2, s = Math.min(cw, ch) * .22;
      const r = document.createElementNS(NS, "rect");
      r.setAttribute("x", cx - s / 2); r.setAttribute("y", cy - s / 2); r.setAttribute("width", s); r.setAttribute("height", s * .8);
      r.setAttribute("fill", "none"); r.setAttribute("stroke", "#3A5048"); r.setAttribute("stroke-width", 1.2);
      g.appendChild(r);
    }
    if (isHi) {
      const cx = (p[0][0] + p[2][0]) / 2, cy = (p[0][1] + p[2][1]) / 2;
      const t = document.createElementNS(NS, "text");
      t.setAttribute("x", cx); t.setAttribute("y", cy + 6); t.setAttribute("text-anchor", "middle");
      t.setAttribute("fill", "#C8F031"); t.setAttribute("font-family", "Onest"); t.setAttribute("font-weight", "900"); t.setAttribute("font-size", "20");
      t.textContent = "БОС"; g.appendChild(t);
    }
  }
  svg.appendChild(g);
}
$$("svg[data-map]").forEach((s, i) => {
  const o = JSON.parse(s.dataset.map || "{}");
  cadastre(s, o);
});

/* ---------- split headings into words ---------- */
$$(".split").forEach(el => {
  const walk = node => {
    [...node.childNodes].forEach(n => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
          const w = document.createElement("span"); w.className = "w";
          const inner = document.createElement("span"); inner.textContent = part; w.appendChild(inner); frag.appendChild(w);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1 && !n.classList.contains("w")) walk(n);
    });
  };
  walk(el);
  $$(".w>span", el).forEach((s, i) => s.style.setProperty("--i", i));
});

/* ---------- reveal on scroll, BOTH directions ---------- */
const io = new IntersectionObserver(entries => {
  entries.forEach(e => {
    const el = e.target;
    if (e.isIntersecting) { el.classList.add("in"); el.classList.remove("above"); if (el.dataset.count != null) count(el); }
    else {
      el.classList.remove("in");
      // left the viewport through the top → mirror the exit
      el.classList.toggle("above", e.boundingClientRect.top < 0);
    }
  });
}, { threshold: 0.18, rootMargin: "0px 0px -6% 0px" });
$$("[data-r], .split, .step, [data-count]").forEach(el => io.observe(el));

/* stagger children */
$$("[data-stagger]").forEach(p => {
  const step = parseFloat(p.dataset.stagger) || 0.1;
  [...p.children].forEach((c, i) => { if (!c.dataset.r) c.dataset.r = p.dataset.kind || "up"; c.style.setProperty("--d", (i * step).toFixed(2) + "s"); io.observe(c); });
});

/* ---------- counters (re-run every time they enter) ---------- */
function count(el) {
  const to = parseFloat(el.dataset.count), dur = 1400, t0 = performance.now(), sfx = el.dataset.sfx || "";
  if (reduce) { el.firstChild.textContent = to; return; }
  cancelAnimationFrame(el._raf);
  const tick = t => {
    const k = Math.min(1, (t - t0) / dur), v = Math.round(to * (1 - Math.pow(1 - k, 3)));
    el.firstChild.textContent = v.toLocaleString("ru-RU") + sfx;
    if (k < 1) el._raf = requestAnimationFrame(tick);
  };
  el._raf = requestAnimationFrame(tick);
}

/* ---------- scroll-driven: progress, header, parallax, timeline ---------- */
const prog = $("#prog"), head = $("header.top"), mcta = $(".mcta");
const par = $$("[data-speed]"), rail = $(".steps .rail i"), steps = $(".steps");
let lastY = scrollY, ticking = false;
function onScroll() {
  const y = scrollY, H = document.documentElement.scrollHeight - innerHeight;
  if (prog) prog.style.width = (y / H * 100) + "%";
  if (head) {
    head.classList.toggle("solid", y > 30);
    head.classList.toggle("hide", y > 400 && y > lastY && !$(".nav ul.open"));
  }
  if (mcta) mcta.classList.toggle("show", y > innerHeight * .8 && y < H - 300);
  if (!reduce) par.forEach(el => {
    const r = el.getBoundingClientRect(), c = r.top + r.height / 2 - innerHeight / 2;
    el.style.transform = `translate3d(0,${(-c * parseFloat(el.dataset.speed)).toFixed(1)}px,0)` + (el.dataset.rot ? ` rotate(${el.dataset.rot}deg)` : "");
  });
  if (rail && steps) {
    const r = steps.getBoundingClientRect(), k = Math.min(1, Math.max(0, (innerHeight * .6 - r.top) / r.height));
    rail.style.height = (k * 100) + "%";
  }
  lastY = y; ticking = false;
}
addEventListener("scroll", () => { if (!ticking) { requestAnimationFrame(onScroll); ticking = true; } }, { passive: true });
addEventListener("resize", onScroll); onScroll();

/* ---------- burger ---------- */
const burger = $(".burger"), menu = $(".nav ul");
if (burger) {
  burger.onclick = () => { menu.classList.toggle("open"); burger.textContent = menu.classList.contains("open") ? "✕" : "☰"; };
  $$("a", menu).forEach(a => a.addEventListener("click", () => { menu.classList.remove("open"); burger.textContent = "☰"; }));
}

/* ---------- buy modal ---------- */
const modal = $("#buy");
function openBuy(plan) {
  const p = CONFIG.PLANS[plan] || CONFIG.PLANS.pro;
  $("#m-plan").textContent = p.name + " — " + p.price;
  $("#m-kaspi").href = CONFIG.KASPI_LINK;
  const txt = `Сәлеметсіз бе! «Жеріңді кезексіз әрі тегін ал» кітабын сатып алдым. Пакет: ${p.name} (${p.price}). Чекті жіберемін.`;
  $("#m-wa").href = `https://wa.me/${CONFIG.WA_NUMBER}?text=${encodeURIComponent(txt)}`;
  modal.classList.add("open"); document.body.style.overflow = "hidden";
}
function closeBuy() { modal.classList.remove("open"); document.body.style.overflow = ""; }
$$("[data-buy]").forEach(b => b.addEventListener("click", e => { e.preventDefault(); openBuy(b.dataset.buy); }));
if (modal) {
  modal.addEventListener("click", e => { if (e.target === modal || e.target.closest(".x")) closeBuy(); });
  addEventListener("keydown", e => { if (e.key === "Escape") closeBuy(); });
}
$$("[data-wa]").forEach(a => a.href = `https://wa.me/${CONFIG.WA_NUMBER}?text=${encodeURIComponent(a.dataset.wa)}`);

/* faq: only one open */
$$(".faq details").forEach(d => d.addEventListener("toggle", () => { if (d.open) $$(".faq details").forEach(o => o !== d && (o.open = false)); }));
document.querySelectorAll("#year").forEach(e => e.textContent = new Date().getFullYear());
