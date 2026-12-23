// Белгішелер мен иллюстрациялар (сыртқы суреттерсіз, SVG)
import { html } from './core.js';
const P = {
  user: html`<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.5 3.500-7 8-7s8 2.500 8 7"/>`,
  arrow: html`<path d="M4 12h16M14 6l6 6-6 6"/>`,
  calendar: html`<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M8 14h2M14 14h2M8 17.500h2"/>`,
  play: html`<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M10 9v6l5-3z"/>`,
  clock: html`<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>`,
  chart: html`<rect x="3" y="13" width="4" height="8" rx="1"/><rect x="10" y="8" width="4" height="13" rx="1"/><rect x="17" y="3" width="4" height="18" rx="1"/>`,
  users: html`<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-4 2.800-6 6.500-6s6.500 2 6.500 6"/><path d="M15.500 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2.300.8 3.500 2.600 3.500 5.500"/>`,
  target: html`<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>`,
  layers: html`<path d="M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>`,
  heart: html`<path d="M12 20S3.500 15 3.500 9A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8.500 2C20.500 15 12 20 12 20z"/>`,
};
export const icon = (n) => html`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

// Басты беттің суреті: фон – SVG, балалар – kids.webp, қозғалысы kids.js ішінде
export const heroArt = html`<div class="art" aria-hidden="true"><svg viewBox="0 0 950 760" preserveAspectRatio="xMidYMax meet">
<g class="wide"><path d="M80 760V180A500 500 0 0 1 580-320v1080z" fill="#c3b1fb"/><path d="M580-320h740v740H980A400 740 0 0 1 580-320z" fill="#fdc500"/></g><g class="tall"><path d="M80 760V440A400 400 0 0 1 480 40h100v720z" fill="#c3b1fb"/><path d="M580 40h380v380A380 380 0 0 1 580 40z" fill="#fdc500"/></g><path d="M580 760V420h700v340z" fill="#9169f5"/><path d="M-60 760a140 140 0 0 1 140-140v140z" fill="#fdc500"/>
<g class="float"><g transform="translate(-10 -110)"><rect x="60" y="150" width="112" height="112" rx="30" fill="#fdc500"/><g transform="translate(8 7) scale(.87)" fill="none" stroke="#1b1446" stroke-width="5.500" stroke-linecap="round" stroke-linejoin="round"><path d="M124 180l46 21-46 21-46-21zM97 212v22c15 12 39 12 54 0v-22M170 201v28"/></g></g></g>
<g class="float late"><g transform="translate(215 -10)"><rect x="455" y="20" width="104" height="104" rx="30" fill="#fff"/><path d="M496 86c0-9-13-13-13-28a24 24 0 0 1 48 0c0 15-13 19-13 28zM498 98h18" fill="none" stroke="#5638c9" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g></g></svg>
<div class="kids"><img src="/kids.webp" alt="" width="1536" height="1024"><canvas></canvas></div></div>`;

const art = (x) => html`<svg viewBox="0 0 130 114" aria-hidden="true">${x}</svg>`;
const cube = (x, y, a, b, c) => html`<path d="M${x} ${y}l20-10 20 10-20 10z" fill="${a}"/><path d="M${x} ${y}v22l20 10V${y + 10}z" fill="${b}"/><path d="M${x + 40} ${y}v22l-20 10V${y + 10}z" fill="${c}"/>`;
export const dirArt = {
  nis: art(html`${cube(25, 72, '#c9b8fb', '#9169f5', '#5638c9')}${cube(67, 72, '#ffe27a', '#fdc500', '#d9a600')}${cube(46, 39, '#8b73e0', '#5638c9', '#33246f')}`),
  rfmsh: art(html`<path d="M14 106V26l84 80z" fill="#fdc500"/><path d="M32 90V66l25 24z" fill="#fff3c4"/><g stroke="#33246f" stroke-width="7" stroke-linecap="round"><path d="M88 22L68 100M88 22l24 78"/></g><path d="M76 72h30" stroke="#9169f5" stroke-width="6"/><circle cx="88" cy="20" r="10" fill="#5638c9"/>`),
  bil: art(html`<rect x="16" y="86" width="98" height="20" rx="5" fill="#33246f"/><rect x="26" y="91" width="88" height="10" fill="#fff"/><rect x="26" y="64" width="86" height="20" rx="5" fill="#fdc500"/><rect x="26" y="69" width="76" height="10" fill="#fff"/><rect x="18" y="42" width="84" height="20" rx="5" fill="#9169f5"/><rect x="28" y="47" width="74" height="10" fill="#fff"/><circle cx="62" cy="24" r="13" fill="#fdc500"/><path d="M62 13c0-6 4-9 9-9 0 6-4 9-9 9z" fill="#5638c9"/>`),
  english: art(html`<path d="M64 100v8M42 110h44" stroke="#33246f" stroke-width="6" stroke-linecap="round"/><path d="M92 12a50 50 0 0 1-56 82" fill="none" stroke="#33246f" stroke-width="5" stroke-linecap="round"/><circle cx="64" cy="50" r="38" fill="#fff"/><path d="M40 24c12-8 24-6 26 2s-12 8-10 18-14 10-20 4-6-16 4-24zM72 48c10-6 22-2 26 8-4 14-12 22-20 26-8-4-4-12-10-18s-2-12 4-16zM80 18c6 2 12 8 15 14-8 4-18-4-15-14z" fill="#9169f5"/>`),
  ielts: art(html`<rect x="30" y="8" width="72" height="98" rx="10" fill="#fff"/><path d="M44 28h44M44 42h30" stroke="#c9b8fb" stroke-width="6" stroke-linecap="round"/><rect x="44" y="76" width="10" height="16" rx="3" fill="#c9b8fb"/><rect x="59" y="66" width="10" height="26" rx="3" fill="#9169f5"/><rect x="74" y="54" width="10" height="38" rx="3" fill="#5638c9"/><circle cx="100" cy="86" r="20" fill="#fdc500"/><path d="M91 86l6 7 12-14" fill="none" stroke="#1b1446" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`),
};
