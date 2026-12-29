// Small pictures for the top of a page: house, lanterns, train, garland, mountain and campfire. The pond of the routines is in stones.js.
import { esc } from './lib.js';

export const sky = (id) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--s-sky1)"/><stop offset=".45" stop-color="var(--s-sky2)"/><stop offset=".85" stop-color="var(--s-sky3)"/></linearGradient>
  <radialGradient id="${id}-glow"><stop offset="0" stop-color="var(--s-glow)" stop-opacity=".75"/><stop offset="1" stop-color="var(--s-glow)" stop-opacity="0"/></radialGradient></defs><rect width="1200" height="260" fill="url(#${id})"/>`;
const DUST = [[60, 40], [170, 92], [300, 30], [405, 118], [520, 52], [640, 26], [715, 96], [830, 40], [905, 74], [1010, 28], [1090, 88], [1165, 46]];
export const dust = DUST.map(([x, y], i) => `<circle class="dk-star" cx="${x}" cy="${y}" r="${i % 3 ? 1.3 : 2}" fill="var(--s-star)" style="--d:${(i * 0.7) % 4}s"/>`).join('');

// ---------- House ----------
// Six windows. `lit` of them are on. Windows from `litBefore` on have just been switched on.
const WINDOWS = [[912, 176], [956, 176], [1034, 176], [1078, 176], [934, 122], [1056, 122]];
export function houseScene(lit, litBefore = lit) {
  const win = ([x, y], i) => `<g class="hs-win ${i < lit ? 'on' : ''} ${i < lit && i >= litBefore ? 'just' : ''}">
    <circle class="hs-glow" cx="${x + 14}" cy="${y + 16}" r="40" fill="url(#hs-sky-glow)"/><rect class="hs-pane" x="${x}" y="${y}" width="28" height="32" rx="3"/><path d="M${x + 14} ${y}v32M${x} ${y + 16}h28" stroke="var(--s-wall2)" stroke-width="2.500"/></g>`;
  return `<svg class="dusk-svg" viewBox="0 0 1200 260" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">${sky('hs-sky')}${dust}
    <path d="M0 214C180 150 330 196 520 176S860 140 1200 188V260H0Z" fill="var(--s-far)"/>
    ${lit >= WINDOWS.length ? '<g class="hs-smoke" fill="var(--s-star)"><circle cx="1062" cy="66" r="7"/><circle cx="1062" cy="66" r="9"/><circle cx="1062" cy="66" r="8"/></g>' : ''}
    <rect x="1050" y="74" width="24" height="40" rx="2" fill="var(--s-door)"/>
    <path d="M876 118 1010 62l134 56z" fill="var(--s-wall)"/><rect x="896" y="112" width="228" height="124" rx="3" fill="var(--s-wall)"/><path d="M868 120 1010 58l142 62-8 6L1010 70 876 126z" fill="var(--s-roof)"/>
    ${WINDOWS.map(win).join('')}
    <path d="M994 236v-52a16 16 0 0 1 32 0v52z" fill="var(--s-door)"/><circle cx="1019" cy="208" r="2.200" fill="var(--s-lamp)"/>
    <path d="M0 236C260 222 520 238 760 230S1080 226 1200 234V260H0Z" fill="var(--s-ground)"/>
    <g fill="var(--s-plant)"><circle cx="858" cy="216" r="20"/><circle cx="836" cy="224" r="14"/><circle cx="1160" cy="218" r="18"/><circle cx="1182" cy="226" r="13"/></g>
    <g stroke="var(--s-plant)" stroke-width="2.500" stroke-linecap="round"><path d="M780 236v-14M790 236v-19M800 236v-12"/></g><g fill="var(--s-bloom)"><circle cx="780" cy="220" r="3.500"/><circle cx="790" cy="215" r="3.500"/></g><circle cx="800" cy="222" r="3.500" fill="var(--s-bloom)"/></svg>`;
}
export const WINDOW_COUNT = WINDOWS.length;

// ---------- Lanterns ----------
// First places are on the right, because a phone shows only that part of the picture.
const SPOTS = [[985, 120, 1.15], [860, 78, 0.95], [1100, 70, 0.9], [715, 128, 1.05], [1150, 168, 0.8], [600, 72, 0.85], [905, 176, 0.75], [790, 182, 0.7], [510, 150, 0.8], [1045, 190, 0.65], [655, 190, 0.65], [450, 60, 0.6]];
// Paper with a light in it is warm in every look.
const PAPER = [['#ffe2a0', '#f0b65c'], ['#fcca94', '#e58f54'], ['#f9bcae', '#dd7766'], ['#fdf0cd', '#e9c884']];
export function lanternScene(open, doneCount) {
  const stars = Array.from({ length: Math.min(doneCount, 14) }, (_, i) => [800 + i * 27, 20 + ((i * 37) % 44)]);
  return `<svg class="dusk-svg" viewBox="0 0 1200 260" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">${sky('ln-sky')}${dust}
    ${stars.length > 1 ? `<path d="M${stars.map((p) => p.join(' ')).join('L')}" fill="none" stroke="var(--s-gold)" stroke-opacity=".35"/>` : ''}
    ${stars.map(([x, y]) => `<path class="dk-star big" transform="translate(${x} ${y})" d="M0-7 1.800-1.800 7 0 1.800 1.800 0 7-1.800 1.800-7 0-1.800-1.800Z" fill="var(--s-gold)"/>`).join('')}
    <path d="M0 222C220 170 420 212 640 196S980 176 1200 206V260H0Z" fill="var(--s-hill)"/><path d="M0 242C300 226 620 246 900 234S1120 232 1200 238V260H0Z" fill="var(--s-ground)"/>
    ${open.slice(0, SPOTS.length).map((b, i) => {
      const [x, y, s] = SPOTS[i];
      const [top, low] = PAPER[b.id % PAPER.length];
      return `<g transform="translate(${x} ${y}) scale(${s})"><g class="ln" data-action="editBucket" data-id="${b.id}" style="--d:-${(i * 1.7) % 7}s"><title>${esc(b.title)}</title>
        <circle class="ln-glow" r="52" fill="url(#ln-sky-glow)"/><path d="M-19-25h38c7 16 6 32-4 48h-30c-10-16-11-32-4-48z" fill="${low}"/><path d="M-13-25h26c5 16 4 32-3 48h-20c-7-16-8-32-3-48z" fill="${top}"/>
        <rect x="-16" y="21" width="32" height="5" rx="2" fill="var(--s-wood)"/><path class="ln-flame" d="M0 18c-6-4-5-10 0-17 5 7 6 13 0 17z" fill="#fff8e4"/></g></g>`;
    }).join('')}</svg>`;
}

// ---------- Train ----------
// Nine windows. `lit` is the share of the suitcase that is packed.
export function trainScene(lit) {
  const on = lit >= 1 ? 9 : Math.min(8, Math.round(lit * 9));
  const car = (x, first) => `<g transform="translate(${x} 0)">
    <path d="${first ? 'M0 178v-36h86c22 0 40 16 46 36z' : 'M0 178v-36h122v36z'}" fill="var(--s-train)"/><path d="M0 166h${first ? 127 : 122}v6H0z" fill="var(--s-trim)" opacity=".8"/>
    ${first ? '<path d="M98 150h7c8 0 14 5 18 12h-25z" fill="var(--s-lamp)"/>' : ''}
    <g fill="var(--s-ink)"><circle cx="24" cy="180" r="5"/><circle cx="38" cy="180" r="5"/><circle cx="86" cy="180" r="5"/><circle cx="100" cy="180" r="5"/></g></g>`;
  const windows = [0, 1, 2].flatMap((c) => [0, 1, 2].map((k) => 796 + c * 126 + k * (c === 2 ? 29 : 37)))
    .map((x, i) => `<rect class="tr-win ${i < on ? 'on' : ''}" x="${x}" y="149" width="${i > 5 ? 20 : 25}" height="13" rx="2.500"/>`).join('');
  const arches = Array.from({ length: 21 }, (_, i) => `M${i * 60 - 20} 260v-34a22 22 0 0 1 44 0v34z`).join('');
  return `<svg class="dusk-svg" viewBox="0 0 1200 260" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">${sky('tr-sky')}${dust}
    <circle cx="1112" cy="52" r="46" fill="url(#tr-sky-glow)"/><circle cx="1112" cy="52" r="17" fill="var(--s-moon)"/>
    <path d="M0 196 130 128l90 44 120-86 140 98 110-54 130 66 140-92 120 70 90-46 130 70v66H0z" fill="var(--s-far)"/>
    <path d="M0 214C180 178 330 214 540 200S900 178 1200 208V260H0Z" fill="var(--s-hill)"/>
    <path d="M0 184h1200v76H0z ${arches}" fill="var(--s-stone2)" fill-rule="evenodd"/><path d="M0 184h1200v5H0z" fill="var(--s-stone)"/>
    <g class="tr-train">${car(788)}${car(914)}${car(1040, true)}${windows}</g>
    <g class="tr-plane"><path d="M-90 0H-14" stroke="var(--s-line)" stroke-opacity=".35" stroke-width="2" stroke-linecap="round"/><path d="M-10-2 6-3c5 0 8 1.500 8 3S11 3 6 3l-16-1zM-2 0l-7 9h4l9-9zM-9-1l-4-6h3l5 6z" fill="var(--s-line)" opacity=".85"/></g></svg>`;
}

// ---------- Birthday garland ----------
// The year as a string of lights. bulbs: [{id, name, on, color, next}]
export function garland(bulbs, todayFrac, firstMonth) {
  const at = (frac) => { const t = (frac * 12) % 1; return 8 + 2 * t * (1 - t) * 36; }; // height of the rope at this day
  const rope = `M0 8${Array.from({ length: 12 }, (_, i) => `Q${i * 50 + 25} 44 ${i * 50 + 50} 8`).join('')}`;
  return `<div class="gl"><svg viewBox="0 0 600 40" preserveAspectRatio="none" aria-hidden="true"><path d="${rope}" fill="none" stroke="var(--s-board)" stroke-width="1.500" vector-effect="non-scaling-stroke"/></svg>
    <span class="gl-today" style="left:${(todayFrac * 100).toFixed(2)}%"><small>Today</small></span>
    ${bulbs.map((b, i) => `<button class="gl-bulb c-${b.color} ${b.next ? 'is-next' : ''} ${b.low ? 'is-low' : ''}" style="left:${(b.frac * 100).toFixed(2)}%;top:${at(b.frac).toFixed(1)}px;--i:${i}" data-action="openHref" data-href="#/people/${b.id}" aria-label="${esc(b.name)}, ${esc(b.label)}" title="${esc(b.name)}, ${esc(b.label)}"><i></i><span>${esc(b.name)}</span></button>`).join('')}
    <div class="gl-months" aria-hidden="true">${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((_, i, all) => all[(i + firstMonth) % 12]).map((m) => `<span>${m[0]}<em>${m.slice(1)}</em></span>`).join('')}</div></div>`;
}

// ---------- Mountain ----------
// The light climbs the trail with every workout of the month.
const TRAIL = [[800, 238], [862, 216], [934, 208], [900, 184], [958, 162], [1022, 156], [984, 130], [1024, 106], [1062, 98], [1040, 74], [1056, 48]];
export function climbScene(done, total) {
  const share = total ? Math.min(1, done / total) : 0;
  const len = TRAIL.slice(1).map(([x, y], i) => Math.hypot(x - TRAIL[i][0], y - TRAIL[i][1]));
  let left = share * len.reduce((a, b) => a + b, 0);
  let k = 0;
  while (k < len.length - 1 && left > len[k]) { left -= len[k]; k++; }
  const f = Math.min(1, left / len[k]);
  const [x, y] = [0, 1].map((a) => TRAIL[k][a] + (TRAIL[k + 1][a] - TRAIL[k][a]) * f);
  const path = `M${TRAIL.map((p) => p.join(' ')).join('L')}`;
  return `<svg class="dusk-svg" viewBox="0 0 1200 260" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">${sky('cl-sky')}${dust}
    <path d="M0 210 120 150l110 46 150-92 130 84 120-52 170 80 160-60 240 70v24H0z" fill="var(--s-far)"/>
    <path d="M740 260 1056 46l170 214z" fill="var(--s-rock)"/><path d="M1056 46 1226 260H1090l-26-70 14-40-30-46z" fill="var(--s-rock2)"/>
    <path d="M1056 46 1012 76l20-4 10 14 12-12 12 14 10-10 14 6z" fill="var(--s-snow)" opacity=".9"/>
    <path d="${path}" fill="none" stroke="var(--s-snow)" stroke-opacity=".6" stroke-width="2.500" stroke-dasharray="2 7" stroke-linecap="round"/>
    ${share ? `<path class="cl-lit" d="${path}" pathLength="1" fill="none" stroke="var(--s-lamp)" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="${share.toFixed(3)} 2"/>` : ''}
    <g transform="translate(1056 46)"><path d="M0 0v-24" stroke="var(--s-line)" stroke-width="2"/><path class="cl-flag" d="M1-24h20l-5 6 5 6H1z" fill="var(--s-flag)" opacity="${share >= 1 ? 1 : 0.55}"/></g>
    <g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle class="cl-lamp" r="30" fill="url(#cl-sky-glow)"/><path d="M-3.500 0v-9a3.500 3.500 0 0 1 7 0v9z" fill="var(--s-line)"/><circle cy="-15" r="3.500" fill="var(--s-line)"/></g>
    <path d="M0 244C300 228 620 248 900 238S1120 236 1200 242V260H0Z" fill="var(--s-ground)"/>
    <g fill="var(--s-plant)"><path d="M770 246l12-34 12 34zM744 248l9-26 9 26zM1150 250l12-36 12 36z"/></g></svg>`;
}

// ---------- Campfire ----------
// The fire grows with the days in a row, from embers (0) to a big fire (1).
export function fireScene(level) {
  const s = (0.35 + level * 0.95).toFixed(2);
  return `<svg class="dusk-svg" viewBox="0 0 1200 260" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">${sky('fr-sky')}${dust}
    <path d="M0 204C220 160 420 200 640 180S980 158 1200 190V260H0Z" fill="var(--s-hill)"/>
    <g fill="var(--s-plant)"><path d="M812 214l26-84 26 84zM858 212l20-64 20 64zM1128 214l28-92 28 92zM1172 216l20-62 20 62z"/></g>
    <path d="M0 226C300 206 620 228 900 216S1120 212 1200 218V260H0Z" fill="var(--s-ground)"/>
    <ellipse cx="1000" cy="226" rx="${(70 + level * 120).toFixed(0)}" ry="${(16 + level * 16).toFixed(0)}" fill="var(--s-glow)" opacity=".3"/>
    <path d="M1068 226l36-54 40 54z" fill="var(--s-tent)"/><path d="M1096 226l8-54 12 54z" fill="var(--s-lamp)" opacity="${(0.35 + level * 0.6).toFixed(2)}"/>
    <g transform="translate(1000 226)"><circle class="ln-glow" cy="-20" r="${(46 + level * 60).toFixed(0)}" fill="url(#fr-sky-glow)"/>
      <g transform="scale(${s})"><path class="fr-a" d="M0 0c-26-4-28-28-12-46 2 10 8 10 8 2 0-14 4-24 14-34-2 16 20 26 18 50-1 16-12 27-28 28z" fill="var(--s-fire1)"/><path class="fr-b" d="M0 0c-16-3-18-18-7-30 2 7 6 6 7-1 1-8 4-13 8-18 0 12 12 18 10 32-1 10-8 16-18 17z" fill="var(--s-fire2)"/><path class="fr-a" d="M0 0c-9-2-9-11-1-19 6 6 10 17 1 19z" fill="var(--s-fire3)"/></g>
      <g stroke="var(--s-wood)" stroke-width="8" stroke-linecap="round"><path d="M-24 5 22-3M-22-3 24 5"/></g>
      ${level > 0.05 ? '<g class="fr-sparks" fill="var(--s-fire2)"><circle cx="-8" cy="-50" r="2"/><circle cx="6" cy="-56" r="1.600"/><circle cx="14" cy="-46" r="2"/><circle cx="-2" cy="-60" r="1.500"/></g>' : ''}</g>
    <g fill="var(--s-ink)"><path d="M902 228c-2-22 4-34 14-34s16 12 14 34z"/><circle cx="917" cy="184" r="9"/><path d="M934 228c-2-20 3-31 12-31s15 11 13 31z"/><circle cx="946" cy="188" r="8.500"/><path d="M890 230h76" stroke="var(--s-ink)" stroke-width="7" stroke-linecap="round"/></g></svg>`;
}

// ---------- Lighthouse ----------
// One lamp on the pier for each of the three things. When all are lit, the lighthouse turns on.
export function lighthouseScene(done, total) {
  const n = total || 3;
  const all = total > 0 && done >= total;
  const lamp = (i) => { const x = 902 - (n - 1 - i) * 74; const on = i < done; return `<g>${on ? `<circle class="ln-glow" cx="${x}" cy="176" r="38" fill="url(#lh-sky-glow)"/>` : ''}<path d="M${x} 218v-34" stroke="var(--s-ink)" stroke-width="3"/><rect x="${x - 7}" y="168" width="14" height="17" rx="4" fill="${on ? 'var(--s-lamp)' : 'var(--s-pane)'}"/><path d="M${x - 9} 168h18l-9-7z" fill="var(--s-ink)"/></g>`; };
  return `<svg class="dusk-svg" viewBox="0 0 1200 260" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">${sky('lh-sky')}${dust}
    <path d="M0 180C220 158 460 184 700 172S1040 166 1200 178V260H0Z" fill="var(--s-far)"/><path d="M0 196H1200V260H0Z" fill="var(--s-water)"/>
    <g stroke="var(--s-star)" stroke-opacity=".35" stroke-width="2" stroke-linecap="round"><path d="M560 210h54M700 240h70M640 226h34M820 246h52"/></g>
    ${all ? '<g class="lh-beam" fill="var(--s-lamp)" fill-opacity=".32"><path d="M1046 78 640 20v96zM1046 78l154-30v60z"/></g>' : ''}
    <path d="M960 260c4-34 26-50 62-52 50-4 130-2 178 6v46z" fill="var(--s-rock2)"/>
    <path d="M1026 210l9-108h22l9 108z" fill="var(--s-tower)"/><path d="M1031.500 146l1.700-20h25.600l1.700 20zM1028 188l1.800-21h32.400l1.800 21z" fill="var(--s-roof)"/>
    <rect x="1033" y="70" width="26" height="30" rx="3" fill="${all ? 'var(--s-lamp)' : 'var(--s-pane)'}"/><path d="M1028 72h36l-18-18z" fill="var(--s-roof)"/><path d="M1028 101h36" stroke="var(--s-ink)" stroke-width="5" stroke-linecap="round"/>${all ? '<circle class="ln-glow" cx="1046" cy="84" r="46" fill="url(#lh-sky-glow)"/>' : ''}
    <path d="M${840 - (n - 1) * 74} 219H1010" stroke="var(--s-wood)" stroke-width="7" stroke-linecap="round"/><g stroke="var(--s-wood)" stroke-width="5">${Array.from({ length: n + 1 }, (_, i) => `<path d="M${978 - i * 74} 220v26"/>`).join('')}</g>
    ${Array.from({ length: n }, (_, i) => lamp(i)).join('')}</svg>`;
}
