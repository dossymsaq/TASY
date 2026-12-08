// Shared helpers for the 15s vertical ads (1080x1920). Every frame is a pure function of t.
const W = 1080, H = 1920;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const prog = (t, a, b) => clamp((t - a) / (b - a));
const eo = x => 1 - Math.pow(1 - x, 3);
const ei = x => x * x * x;
const eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const back = x => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const elastic = x => x === 0 ? 0 : x === 1 ? 1 : Math.pow(2, -10 * x) * Math.sin((x * 10 - .75) * (2 * Math.PI) / 3) + 1;
const lerp = (a, b, x) => a + (b - a) * x;
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
function rng(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
// in/out visibility window with fade
function win(t, a, b, fi = .25, fo = .25) { return Math.min(prog(t, a, a + fi), 1 - prog(t, b - fo, b)); }

// cadastral parcels drawn into an <svg> element; returns parcel list
function buildParcels(svg, { w, h, cols, rows, seed, hi, labels = true, builtP = .72 }) {
  const r = rng(seed), j = w / cols * .2;
  const X = [], Y = [];
  for (let y = 0; y <= rows; y++) { X.push([]); Y.push([]);
    for (let x = 0; x <= cols; x++) {
      X[y].push(x * w / cols + (x > 0 && x < cols ? (r() * 2 - 1) * j : 0));
      Y[y].push(y * h / rows + (y > 0 && y < rows ? (r() * 2 - 1) * j : 0));
    } }
  const ns = 'http://www.w3.org/2000/svg';
  const g = document.createElementNS(ns, 'g'); svg.appendChild(g);
  const roads = document.createElementNS(ns, 'g'); roads.setAttribute('stroke', '#18261F'); roads.setAttribute('stroke-width', w / 70);
  roads.innerHTML = `<path d="M0 ${h * .42} L${w} ${h * .39}"/><path d="M${w * .36} 0 L${w * .4} ${h}"/><path d="M${w * .74} 0 L${w * .7} ${h}"/>`;
  g.appendChild(roads);
  const list = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const p = [[X[y][x], Y[y][x]], [X[y][x + 1], Y[y][x + 1]], [X[y + 1][x + 1], Y[y + 1][x + 1]], [X[y + 1][x], Y[y + 1][x]]];
    const cx = p.reduce((s, q) => s + q[0], 0) / 4, cy = p.reduce((s, q) => s + q[1], 0) / 4;
    const isHi = hi && hi[0] === x && hi[1] === y;
    const built = !isHi && r() < builtP;
    const poly = document.createElementNS(ns, 'polygon');
    poly.setAttribute('points', p.map(q => q.join(',')).join(' '));
    poly.setAttribute('fill', built ? '#15231D' : 'rgba(0,0,0,0)');
    poly.setAttribute('stroke', '#2E463D'); poly.setAttribute('stroke-width', w / 520);
    g.appendChild(poly);
    let house = null;
    if (built && r() < .6) {
      house = document.createElementNS(ns, 'rect');
      const s = w / cols * .22;
      house.setAttribute('x', cx - s / 2); house.setAttribute('y', cy - s / 2.6); house.setAttribute('width', s); house.setAttribute('height', s * .78);
      house.setAttribute('fill', '#223A31'); g.appendChild(house);
    }
    if (labels && r() < .35) {
      const tx = document.createElementNS(ns, 'text');
      tx.setAttribute('x', cx); tx.setAttribute('y', cy + w / cols * .32); tx.setAttribute('text-anchor', 'middle');
      tx.setAttribute('font-size', w / cols * .11); tx.setAttribute('fill', '#41604F'); tx.setAttribute('font-family', 'Onest');
      tx.textContent = '03-045-' + (100 + Math.floor(r() * 899)); g.appendChild(tx);
    }
    list.push({ x, y, p, cx, cy, poly, house, built, isHi });
  }
  return list;
}

// karaoke-style caption: words appear across the cue duration
function caption(el, t, cues, opts = {}) {
  let cur = null;
  for (const c of cues) if (t >= c.t - .05 && t < c.t + c.d + (opts.hold ?? .25)) cur = c;
  if (!cur) { el.style.opacity = 0; return; }
  if (el.dataset.cap !== cur.cap) {
    el.dataset.cap = cur.cap;
    el.innerHTML = cur.cap.split(' ').map(w => `<span>${w}</span>`).join(' ');
  }
  const words = [...el.children];
  const p = prog(t, cur.t, cur.t + cur.d * .9);
  words.forEach((s, i) => {
    const a = i / words.length;
    const k = clamp((p - a) * words.length * 1.4);
    s.style.opacity = .25 + .75 * k;
    s.style.color = k > .99 && i === Math.floor(p * words.length - .01) ? 'var(--lime)' : '';
  });
  const pin = back(prog(t, cur.t - .05, cur.t + .2));
  el.style.opacity = 1;
  el.style.transform = `translateX(-50%) scale(${.85 + .15 * pin})`;
}

window.__ready = document.fonts.ready;

const END_HTML = `<div class="end" id="end"><div class="bg"></div><div class="grid" id="endgrid"></div>
<div class="book"><div class="inner" id="bookin"><img src="cover.png"><div class="spine"></div><div class="glare" id="glare"></div></div></div>
<div class="t1" id="et1">Жеріңді <span class="lime">кезексіз</span><br>әрі <span class="lime">тегін</span> ал</div>
<div class="t2" id="et2">Жер экспертінің электронды кітабы</div>
<div class="cta" id="cta">Кітапты алу →</div>
<div class="bonus" id="ebonus">Бонус: 4 Word үлгісі + 2 сайтқа доступ</div>
<div class="who" id="ewho">ДОСЫМ ДАУЫСБЕК · KZ_JER</div></div>`;

function endCard(t, s) {
  const e = $('#end');
  const p = prog(t, s, s + .45);
  e.style.opacity = p > 0 ? 1 : 0;
  e.style.clipPath = `circle(${eo(p) * 160}% at 50% 40%)`;
  const b = eo(prog(t, s, s + .9));
  const fl = Math.sin((t - s) * 2.2) * 6;
  $('#bookin').style.transform = `translateY(${(1 - b) * 500 + fl}px) rotateY(${lerp(-70, -16, b) + Math.sin((t - s) * 1.3) * 4}deg) rotateX(${lerp(20, 4, b)}deg) scale(${lerp(.6, 1, b)})`;
  $('#glare').style.backgroundPosition = `${lerp(160, -60, prog(t, s + .8, s + 2))}% 0`;
  const up = (id, a) => { const k = back(prog(t, s + a, s + a + .45)); const el = $(id); el.style.opacity = clamp(k); el.style.transform = (id === '#cta' ? 'translateX(-50%) ' : '') + `translateY(${(1 - k) * 60}px)`; };
  up('#et1', .35); up('#et2', .5); up('#ebonus', .95); up('#ewho', 1.05);
  const c = back(prog(t, s + .65, s + 1.05));
  const pulse = 1 + .045 * Math.max(0, Math.sin((t - s - 1.1) * 5.5));
  const cta = $('#cta');
  cta.style.opacity = clamp(c * 2);
  cta.style.transform = `translateX(-50%) scale(${c * pulse})`;
  cta.style.boxShadow = `0 0 0 ${Math.max(0, ((t - s - 1.1) * 40) % 60)}px rgba(200,240,49,${.45 * (1 - (((t - s - 1.1) * 40) % 60) / 60) * (t > s + 1.1 ? 1 : 0)})`;
  $('#endgrid').style.transform = `translateY(${(t * 30) % 90}px)`;
}
