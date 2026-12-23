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

// Басты беттегі балалар. Қозғалысы styles.css ішінде: .wave, .blink, .breath, .nod, .float
const eye = (x, girl) => html`<g transform="translate(${x} 6) scale(1.14)"><g class="blink">
  <path d="M-20 3C-13-12 10-15 20 0 11 11-10 13-20 3z" fill="#fffdfb"/><circle cy="-1" r="10.500" fill="#4a2a1c"/><circle cy="-1" r="10.500" fill="url(#iris)"/><circle cy="-1" r="5" fill="#120a0c"/><circle cx="3.500" cy="-5" r="3.200" fill="#fff"/><circle cx="-4" cy="3" r="1.500" fill="#fff" opacity=".7"/>
  <path d="M-21 3C-14-13 10-17 21 0" fill="none" stroke="#1d1218" stroke-width="${girl ? 4.6 : 3.6}" stroke-linecap="round"/>${girl ? html`<path d="M${x < 0 ? -20 : 20} ${x < 0 ? 2 : -1}l${x < 0 ? -6 : 6}-5" stroke="#1d1218" stroke-width="3" stroke-linecap="round"/>` : ''}
  <path d="M-15 10C-6 14 8 13 16 6" fill="none" stroke="#b56f52" stroke-width="1.600" opacity=".6"/></g>
  <path d="M-18-13C-9-21 9-22 18-13" fill="none" stroke="#b56f52" stroke-width="1.600" opacity=".55"/></g>`;
const face = (girl) => html`<path d="M-88-10c-14-6-22 4-19 20 3 17 11 27 23 24zM88-10c14-6 22 4 19 20-3 17-11 27-23 24z" fill="#e9a582"/>
  <path d="M-89-30C-93 28-80 66-50 97-30 119 30 119 50 97 80 66 93 28 89-30 87-98 46-128 0-128S-87-98-89-30z" fill="url(#skin)"/>
  <ellipse cx="-56" cy="42" rx="24" ry="17" fill="url(#blush)"/><ellipse cx="56" cy="42" rx="24" ry="17" fill="url(#blush)"/>
  ${eye(-38, girl)}${eye(38, girl)}
  <path d="M-62-27c12-11 30-12 43-4-14-3-29-2-43 4zM62-27c-12-11-30-12-43-4 14-3 29-2 43 4z" fill="#2a1a20" stroke="#2a1a20" stroke-width="${girl ? 1.5 : 4}" stroke-linejoin="round"/>
  <path d="M-3 6c-2 12-5 20-9 26" fill="none" stroke="#d98f6c" stroke-width="2" opacity=".45" stroke-linecap="round"/><path d="M-13 33c3 8 9 6 13 9 4-3 10-1 13-9" fill="none" stroke="#c4744f" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="1" cy="27" rx="6" ry="4" fill="#fff" opacity=".28"/>
  <path d="M-31 57C-16 62 16 62 31 57 27 78 15 86 0 86S-27 78-31 57z" fill="#7d2430"/><path d="M-27 60C-13 64 13 64 27 60 24 71 15 75 0 75S-24 71-27 60z" fill="#fff"/><path d="M-15 81c7-6 23-6 30 0-8 6-22 6-30 0z" fill="#ec7f86"/>
  <path d="M-33 56C-22 58-9 56 0 58 9 56 22 58 33 56" fill="none" stroke="${girl ? '#d9626a' : '#c9735f'}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M-18 84C-9 91 9 91 18 84" fill="none" stroke="${girl ? '#dd6c74' : '#cf7a68'}" stroke-width="3" stroke-linecap="round"/>
  <path d="M-39 53c-2 3-2 6 0 8M39 53c2 3 2 6 0 8" fill="none" stroke="#d58f6b" stroke-width="2" stroke-linecap="round"/>`;
const strands = (d) => html`<path d="${d}" fill="none" stroke="#6b5060" stroke-width="2.500" stroke-linecap="round" opacity=".55"/>`;

export const heroArt = html`<svg class="art" viewBox="0 0 950 760" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
<defs><radialGradient id="skin" cx=".45" cy=".4" r=".68"><stop offset="0" stop-color="#ffdcc0"/><stop offset=".65" stop-color="#f8c4a0"/><stop offset="1" stop-color="#e9a27c"/></radialGradient>
 <radialGradient id="blush"><stop offset="0" stop-color="#f27d70" stop-opacity=".5"/><stop offset="1" stop-color="#f27d70" stop-opacity="0"/></radialGradient>
 <radialGradient id="iris" cy=".75"><stop offset="0" stop-color="#9a6038"/><stop offset="1" stop-color="#3a1f16" stop-opacity=".4"/></radialGradient>
 <linearGradient id="hair" x2=".6" y2="1"><stop offset="0" stop-color="#46323f"/><stop offset=".5" stop-color="#281a24"/><stop offset="1" stop-color="#170e16"/></linearGradient>
 <linearGradient id="neck" y2="1"><stop offset="0" stop-color="#cf845f"/><stop offset=".7" stop-color="#f0b48f"/></linearGradient>
 <linearGradient id="arm" x2="1"><stop offset="0" stop-color="#f9c9a7"/><stop offset="1" stop-color="#eba986"/></linearGradient>
 <linearGradient id="hood" x2=".8" y2="1"><stop offset="0" stop-color="#8f6bf2"/><stop offset="1" stop-color="#5636c4"/></linearGradient>
 <linearGradient id="knit" x2=".8" y2="1"><stop offset="0" stop-color="#ffd84a"/><stop offset="1" stop-color="#f0ae00"/></linearGradient></defs>
<g><path d="M80 760V280A400 400 0 0 1 480-120h100v880z" fill="#4a33a0"/><path d="M580-120h740v540H980A400 540 0 0 1 580-120z" fill="#fdc500"/><path d="M580 760V420h700v340z" fill="#9169f5"/><path d="M-60 760a140 140 0 0 1 140-140v140z" fill="#fdc500"/></g>
<g class="float"><g transform="translate(-62 -40)"><rect x="60" y="150" width="128" height="128" rx="34" fill="#fdc500"/><g fill="none" stroke="#1b1446" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M124 180l46 21-46 21-46-21zM97 212v22c15 12 39 12 54 0v-22M170 201v28"/></g></g></g>
<g class="float late"><g transform="translate(0 30)"><rect x="455" y="20" width="104" height="104" rx="30" fill="#fff"/><path d="M496 86c0-9-13-13-13-28a24 24 0 0 1 48 0c0 15-13 19-13 28zM498 98h18" fill="none" stroke="#5638c9" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g></g>

<g class="kid"><g class="breath">
 <path d="M60 790c4-130 30-196 110-222l84-28h92l84 28c80 26 106 92 110 222z" fill="url(#hood)"/><path d="M236 548c-22 6-34 26-28 44 22 38 62 58 92 58s70-20 92-58c6-18-6-38-28-44z" fill="#4a2eae"/>
 <path d="M258 470h84v84c0 34-84 34-84 0z" fill="url(#neck)"/><path d="M248 556c10 34 34 48 52 48s42-14 52-48l26 14c-6 44-44 72-78 72s-72-28-78-72z" fill="#7a56e2"/>
 <path d="M272 630v66M328 630v60" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M150 580c-14 60-20 130-20 210h52c0-84 6-150 18-226zM450 580c14 60 20 130 20 210h-52c0-84-6-150-18-226z" fill="#fdc500"/><path d="M150 580c-14 60-20 130-20 210M450 580c14 60 20 130 20 210" stroke="#d99f00" stroke-width="4" fill="none"/>
 <g class="nod"><g transform="translate(300 398) scale(1.17 1.12)">
  <path d="M-98 0C-118-96-76-166 2-168 82-168 118-98 98 0z" fill="url(#hair)"/>${face(false)}
  <path d="M-97 6C-120-92-84-166-6-172 78-178 122-104 97 6 92-14 88-36 82-54 66-58 54-68 46-82 40-68 26-60 10-60 18-68 22-76 22-86 4-66-26-54-58-56-48-62-42-70-40-80-58-70-76-56-82-40-90-26-94-12-97 6z" fill="url(#hair)"/>
  ${strands('M-70-104C-52-134-24-150 8-152M-58-82C-36-112-8-126 24-128M40-146C66-134 82-112 88-84M34-118C54-108 68-92 76-72')}
 </g></g></g></g>

<g class="kid second"><g class="breath late">
 <path d="M498 400c-14 90-34 190-14 250 44 34 208 34 252 0 20-60 0-160-14-250z" fill="url(#hair)"/>
 <path d="M404 790c0-124 20-178 92-200l74-26h80l74 26c60 20 92 70 96 200z" fill="url(#knit)"/>
 <path d="M570 498h80v76c0 38-80 38-80 0z" fill="url(#neck)"/><path d="M556 566c8 32 30 46 54 46s46-14 54-46l16 6c-6 40-36 62-70 62s-64-22-70-62z" fill="#ffe27a"/>
 <path d="M470 660c-6 40-8 84-8 130M560 660v130M610 664v126M660 660v130" stroke="#d99a00" stroke-width="3" opacity=".35" fill="none"/>
 <path d="M686 584c48 10 86 46 112 112 14 38-24 62-52 40-30-26-52-52-66-84z" fill="url(#knit)"/><path d="M698 650c14 32 36 58 66 84" fill="none" stroke="#d99a00" stroke-width="4" stroke-linecap="round" opacity=".45"/>
 <g class="nod late"><g transform="translate(610 432) scale(1.11 1.06)">
  <path d="M-104 20C-122-96-74-164 0-166 76-164 122-96 104 20 108 80 112 130 100 172 88 188 76 160 78 120L70-20H-70l-8 140c2 40-10 68-22 52-12-42-8-92-4-152z" fill="url(#hair)"/>${face(true)}
  <path d="M-92 40C-120-84-76-166 0-168 78-166 120-84 92 40 90-8 74-56 16-104-14-64-56-40-82-26-88-6-90 16-92 40z" fill="url(#hair)"/>
  ${strands('M14-146C-24-132-58-104-76-62M10-124C-14-94-46-70-74-52M34-140C66-122 88-88 94-48M34-114C58-92 76-64 86-30')}
  <g transform="translate(72 -92) rotate(28)"><path d="M0 0c-22-20-36-14-34 2s16 18 34-2zM0 0c22-20 36-14 34 2S18 20 0 0z" fill="#9169f5"/><circle r="7" fill="#fdc500"/></g>
 </g></g></g>
 <g class="wave">
  <path d="M770 700C764 610 766 540 778 478h50c10 66 10 150-4 226-12 32-50 28-54-4z" fill="url(#knit)"/>
  <path d="M784 486c2-24 0-38-4-52h46c-4 16-6 30-4 52z" fill="#eba986"/>
  <g stroke="#f7c29e" stroke-linecap="round" fill="none"><path d="M786 384l-13-66" stroke-width="20"/><path d="M801 376l-3-78" stroke-width="21"/><path d="M819 378l8-74" stroke-width="20"/><path d="M834 390l19-56" stroke-width="17"/><path d="M786 428l-36-38" stroke-width="20"/></g>
  <path d="M774 384c14-12 54-12 70 2 4 26-2 52-14 66-10 10-36 10-46-2-12-16-14-44-10-66z" fill="url(#arm)"/>
  <path d="M783 424c14 2 24-6 28-20M792 392c12 8 30 8 42 2" stroke="#d58f6b" stroke-width="2.500" fill="none" stroke-linecap="round" opacity=".7"/>
  <path d="M769 482c14-9 54-9 68 0v28c-16-8-52-8-68 0z" fill="#ffe27a"/>
 </g></g></svg>`;

const art = (x) => html`<svg viewBox="0 0 130 114" aria-hidden="true">${x}</svg>`;
const cube = (x, y, a, b, c) => html`<path d="M${x} ${y}l20-10 20 10-20 10z" fill="${a}"/><path d="M${x} ${y}v22l20 10V${y + 10}z" fill="${b}"/><path d="M${x + 40} ${y}v22l-20 10V${y + 10}z" fill="${c}"/>`;
export const dirArt = {
  nis: art(html`${cube(25, 72, '#c9b8fb', '#9169f5', '#5638c9')}${cube(67, 72, '#ffe27a', '#fdc500', '#d9a600')}${cube(46, 39, '#8b73e0', '#5638c9', '#33246f')}`),
  rfmsh: art(html`<path d="M14 106V26l84 80z" fill="#fdc500"/><path d="M32 90V66l25 24z" fill="#fff3c4"/><g stroke="#33246f" stroke-width="7" stroke-linecap="round"><path d="M88 22L68 100M88 22l24 78"/></g><path d="M76 72h30" stroke="#9169f5" stroke-width="6"/><circle cx="88" cy="20" r="10" fill="#5638c9"/>`),
  bil: art(html`<rect x="16" y="86" width="98" height="20" rx="5" fill="#33246f"/><rect x="26" y="91" width="88" height="10" fill="#fff"/><rect x="26" y="64" width="86" height="20" rx="5" fill="#fdc500"/><rect x="26" y="69" width="76" height="10" fill="#fff"/><rect x="18" y="42" width="84" height="20" rx="5" fill="#9169f5"/><rect x="28" y="47" width="74" height="10" fill="#fff"/><circle cx="62" cy="24" r="13" fill="#fdc500"/><path d="M62 13c0-6 4-9 9-9 0 6-4 9-9 9z" fill="#5638c9"/>`),
  english: art(html`<path d="M64 100v8M42 110h44" stroke="#33246f" stroke-width="6" stroke-linecap="round"/><path d="M92 12a50 50 0 0 1-56 82" fill="none" stroke="#33246f" stroke-width="5" stroke-linecap="round"/><circle cx="64" cy="50" r="38" fill="#fff"/><path d="M40 24c12-8 24-6 26 2s-12 8-10 18-14 10-20 4-6-16 4-24zM72 48c10-6 22-2 26 8-4 14-12 22-20 26-8-4-4-12-10-18s-2-12 4-16zM80 18c6 2 12 8 15 14-8 4-18-4-15-14z" fill="#9169f5"/>`),
  ielts: art(html`<rect x="30" y="8" width="72" height="98" rx="10" fill="#fff"/><path d="M44 28h44M44 42h30" stroke="#c9b8fb" stroke-width="6" stroke-linecap="round"/><rect x="44" y="76" width="10" height="16" rx="3" fill="#c9b8fb"/><rect x="59" y="66" width="10" height="26" rx="3" fill="#9169f5"/><rect x="74" y="54" width="10" height="38" rx="3" fill="#5638c9"/><circle cx="100" cy="86" r="20" fill="#fdc500"/><path d="M91 86l6 7 12-14" fill="none" stroke="#1b1446" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`),
};
