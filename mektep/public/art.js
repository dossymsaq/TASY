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

export const heroArt = html`<svg class="art" viewBox="0 0 640 460" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs><clipPath id="t1"><path d="M130 341V90a90 90 0 0 1 90-90h111v341z"/></clipPath><clipPath id="t2"><path d="M330 460V230a80 80 0 0 1 80-80h171v230a80 80 0 0 1-80 80z"/></clipPath></defs>
<path d="M131 200a110 110 0 0 0-110 110h110z" fill="#9169f5"/><path d="M60 340h180a120 120 0 0 1-120 120H60z" fill="#fdc500"/>
<path d="M479 0h162v151H479z" fill="#f5f4fb"/><path d="M640 20v130H510A130 130 0 0 1 640 20z" fill="#fdc500"/><path d="M580 460h60V300a60 60 0 0 0-60 60z" fill="#9169f5"/><path d="M579 149h62v151a60 60 0 0 0-62 62z" fill="#f5f4fb"/>
<g clip-path="url(#t1)"><path d="M129 0h203v342H129z" fill="#d8cdfb"/>
 <path d="M140 350c0-68 34-100 90-100s90 32 90 100z" fill="#1b1446"/><path d="M208 215h44v42a22 22 0 0 1-44 0z" fill="#e0a27e"/>
 <path d="M178 150c0-44 20-66 52-66s52 22 52 66c0 46-22 76-52 76s-52-30-52-76z" fill="#f0b793"/>
 <path d="M170 160c-10-62 16-96 62-96 44 0 68 34 58 96-6-6-8-20-10-34-26 4-56-2-74-18-4 24-18 32-24 34-4 6-6 12-12 18z" fill="#241a3f"/>
 <path d="M176 152a54 54 0 0 1 108 0" fill="none" stroke="#fff" stroke-width="9"/><rect x="164" y="146" width="20" height="38" rx="10" fill="#fdc500"/><rect x="276" y="146" width="20" height="38" rx="10" fill="#fdc500"/>
 <circle cx="211" cy="160" r="4.500" fill="#241a3f"/><circle cx="249" cy="160" r="4.500" fill="#241a3f"/><path d="M216 190q14 12 28 0" fill="none" stroke="#9c4f3c" stroke-width="4" stroke-linecap="round"/></g>
<rect x="330" y="0" width="150" height="150" rx="34" fill="#5638c9"/><g fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><path d="M405 42l52 24-52 24-52-24z"/><path d="M374 78v24c18 14 44 14 62 0V78M457 66v32"/></g>
<rect x="230" y="340" width="100" height="120" rx="28" fill="#fdc500"/><g fill="none" stroke="#1b1446" stroke-width="4.500" stroke-linecap="round" stroke-linejoin="round"><path d="M268 414c0-10-14-14-14-31a26 26 0 0 1 52 0c0 17-14 21-14 31zM270 426h20M280 414v-22l-7-7M280 392l7-7"/></g>
<g clip-path="url(#t2)"><path d="M329 149h254v312H329z" fill="#ece6ff"/>
 <path d="M386 290c0-70 28-104 70-104s70 34 70 104v82a26 26 0 0 1-26 26h-88a26 26 0 0 1-26-26z" fill="#2d1f4d"/>
 <path d="M360 470c0-62 36-92 96-92s96 30 96 92z" fill="#fdc500"/><path d="M436 344h40v38a20 20 0 0 1-40 0z" fill="#e6ab88"/>
 <path d="M408 286c0-40 18-60 48-60s48 20 48 60c0 44-20 72-48 72s-48-28-48-72z" fill="#f6c3a2"/><path d="M402 292c-4-54 18-84 54-84s58 30 54 84c-10-10-16-26-18-42-22 8-48 6-66-4-4 18-12 36-24 46z" fill="#2d1f4d"/>
 <circle cx="438" cy="296" r="4.500" fill="#2d1f4d"/><circle cx="474" cy="296" r="4.500" fill="#2d1f4d"/><path d="M442 324q14 13 28 0" fill="none" stroke="#a8503f" stroke-width="4" stroke-linecap="round"/>
 <rect x="350" y="424" width="212" height="18" rx="5" fill="#5638c9"/><rect x="338" y="442" width="230" height="20" rx="5" fill="#fff"/></g></svg>`;

const art = (x) => html`<svg viewBox="0 0 130 114" aria-hidden="true">${x}</svg>`;
const cube = (x, y, a, b, c) => html`<path d="M${x} ${y}l20-10 20 10-20 10z" fill="${a}"/><path d="M${x} ${y}v22l20 10V${y + 10}z" fill="${b}"/><path d="M${x + 40} ${y}v22l-20 10V${y + 10}z" fill="${c}"/>`;
export const dirArt = {
  nis: art(html`${cube(25, 72, '#c9b8fb', '#9169f5', '#5638c9')}${cube(67, 72, '#ffe27a', '#fdc500', '#d9a600')}${cube(46, 39, '#8b73e0', '#5638c9', '#33246f')}`),
  rfmsh: art(html`<path d="M14 106V26l84 80z" fill="#fdc500"/><path d="M32 90V66l25 24z" fill="#fff3c4"/><g stroke="#33246f" stroke-width="7" stroke-linecap="round"><path d="M88 22L68 100M88 22l24 78"/></g><path d="M76 72h30" stroke="#9169f5" stroke-width="6"/><circle cx="88" cy="20" r="10" fill="#5638c9"/>`),
  bil: art(html`<rect x="16" y="86" width="98" height="20" rx="5" fill="#33246f"/><rect x="26" y="91" width="88" height="10" fill="#fff"/><rect x="26" y="64" width="86" height="20" rx="5" fill="#fdc500"/><rect x="26" y="69" width="76" height="10" fill="#fff"/><rect x="18" y="42" width="84" height="20" rx="5" fill="#9169f5"/><rect x="28" y="47" width="74" height="10" fill="#fff"/><circle cx="62" cy="24" r="13" fill="#fdc500"/><path d="M62 13c0-6 4-9 9-9 0 6-4 9-9 9z" fill="#5638c9"/>`),
  english: art(html`<path d="M64 100v8M42 110h44" stroke="#33246f" stroke-width="6" stroke-linecap="round"/><path d="M92 12a50 50 0 0 1-56 82" fill="none" stroke="#33246f" stroke-width="5" stroke-linecap="round"/><circle cx="64" cy="50" r="38" fill="#fff"/><path d="M40 24c12-8 24-6 26 2s-12 8-10 18-14 10-20 4-6-16 4-24zM72 48c10-6 22-2 26 8-4 14-12 22-20 26-8-4-4-12-10-18s-2-12 4-16zM80 18c6 2 12 8 15 14-8 4-18-4-15-14z" fill="#9169f5"/>`),
  ielts: art(html`<rect x="30" y="8" width="72" height="98" rx="10" fill="#fff"/><path d="M44 28h44M44 42h30" stroke="#c9b8fb" stroke-width="6" stroke-linecap="round"/><rect x="44" y="76" width="10" height="16" rx="3" fill="#c9b8fb"/><rect x="59" y="66" width="10" height="26" rx="3" fill="#9169f5"/><rect x="74" y="54" width="10" height="38" rx="3" fill="#5638c9"/><circle cx="100" cy="86" r="20" fill="#fdc500"/><path d="M91 86l6 7 12-14" fill="none" stroke="#1b1446" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`),
};
