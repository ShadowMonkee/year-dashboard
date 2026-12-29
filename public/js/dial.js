// The dial on Today: an annual watch. The hand shows the day of the year, each habit is a stone that lights up when it is done,
// and the small window shows the real moon.
import { gemShape } from './gem.js';

const reduce = () => typeof matchMedia === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches;
const at = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return [r * Math.cos(a), r * Math.sin(a)]; };
const p = ([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`;
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const dayOfYear = (d) => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 1)) / 86400000);
const daysIn = (y) => (new Date(y, 1, 29).getMonth() === 1 ? 366 : 365);

// 0 = new moon, 0.5 = full moon. Counted from a known new moon, right to within a day.
export const moonAge = (d) => { const n = ((d.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000 / 29.530588853) % 1; return n < 0 ? n + 1 : n; };
export function moonName(age) {
  return ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'][Math.round(age * 8) % 8];
}
function moon(age, r) {
  const k = Math.cos(age * Math.PI * 2); // 1 = dark, -1 = full
  const right = age < 0.5;
  const lit = `M0 ${-r}A${r} ${r} 0 0 ${right ? 1 : 0} 0 ${r}A${(Math.abs(k) * r).toFixed(2)} ${r} 0 0 ${(k > 0) === right ? 0 : 1} 0 ${-r}Z`;
  return `<circle r="${r}" class="dl-moon-dark"/><path d="${lit}" class="dl-moon"/>`;
}

// Engine turning: one wavy line, cut again and again around the centre.
function rays(from, to, n, id) {
  let d = `M0 ${-from}`;
  let y = from, side = 1;
  while (y < to) { const step = 9 + y * 0.055; d += `Q${(side * step * 0.42).toFixed(1)} ${-(y + step / 2).toFixed(1)} 0 ${-(y + step).toFixed(1)}`; y += step; side = -side; }
  return `<path id="${id}" d="${d}"/>${Array.from({ length: n - 1 }, (_, i) => `<use href="#${id}" transform="rotate(${((i + 1) * 360 / n).toFixed(2)})"/>`).join('')}`;
}
function rosette(r, wave, petals) {
  return `M${Array.from({ length: 180 }, (_, i) => p(at(i * 2, r + wave * Math.cos(i * 2 * petals * Math.PI / 180)))).join('L')}Z`;
}

let shown = null; // the hand travels once, when the app opens

// stones: [{ title, met, color, cut, isNew }]
export function yearDial(stones, date = new Date()) {
  const total = daysIn(date.getFullYear());
  const deg = (dayOfYear(date) + 0.5) / total * 360;
  const first = (m) => dayOfYear(new Date(date.getFullYear(), m, 1)) / total * 360;
  const age = moonAge(date);
  const ticks = Array.from({ length: Math.ceil(total / 7) }, (_, i) => { const a = i * 7 / total * 360; return `M${p(at(a, 178))}L${p(at(a, 183))}`; }).join('');
  const months = MONTH.map((name, m) => {
    const a = first(m), mid = (a + (m < 11 ? first(m + 1) : 360)) / 2, flip = mid > 90 && mid < 270;
    const [x, y] = at(mid, 166);
    return `<path d="M${p(at(a, 158))}L${p(at(a, 183))}" class="dl-index"/><text transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(mid + (flip ? 180 : 0)).toFixed(1)})" class="dl-month ${m === date.getMonth() ? 'on' : ''}" dy="4">${name}</text>`;
  }).join('');
  const n = stones.length;
  const scale = Math.min(1, 15 / Math.max(n, 1));
  const gems = stones.map((s, i) => {
    const a = (i + 0.5) / n * 360, [x, y] = at(a, 128);
    return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(1)}) scale(${scale.toFixed(2)})"><title>${s.title}: ${s.met ? 'done' : 'not yet'}</title><g class="dl-stone ${s.met ? 'on' : ''} ${s.isNew ? 'new' : ''}"><circle r="15" class="dl-hit"/>${gemShape(s.cut, s.color, s.met)}</g></g>`;
  }).join('');
  const travel = shown == null && !reduce();
  shown = deg;
  const done = stones.filter((s) => s.met).length;
  return `<svg class="dial" viewBox="-200 -200 400 400" role="img" aria-label="Day ${dayOfYear(date) + 1} of ${total}. ${n ? `${done} of ${n} habits done. ` : ''}${moonName(age)}.">
    <defs>
      <radialGradient id="dl-face" cx=".4" cy=".3" r=".85"><stop offset="0" stop-color="var(--deep-2)"/><stop offset="1" stop-color="var(--deep)"/></radialGradient>
      <linearGradient id="dl-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--metal-2)"/><stop offset=".45" stop-color="var(--metal)" stop-opacity=".55"/><stop offset="1" stop-color="var(--metal-2)"/></linearGradient>
    </defs>
    <g class="dl-rays">${rays(206, 1500, 90, 'dl-ray')}</g>
    <circle r="196" fill="url(#dl-face)" stroke="url(#dl-rim)" stroke-width="5"/>
    <g class="dl-rose">${[0, 1, 2, 3, 4, 5].map((k) => `<path d="${rosette(100 - k * 12, 5 - k * 0.5, 24)}" transform="rotate(${k * 7.5})"/>`).join('')}</g>
    <circle r="150" class="dl-ring"/><circle r="107" class="dl-ring"/>
    <path d="${ticks}" class="dl-tick"/>${months}${gems}
    <g transform="translate(0 -56)"><circle r="25" class="dl-well"/>${moon(age, 18)}<title>${moonName(age)}</title></g>
    <g transform="translate(0 60)"><rect x="-27" y="-20" width="54" height="40" rx="3" class="dl-well"/><text class="dl-date" text-anchor="middle" dy="11">${date.getDate()}</text></g>
    <g transform="rotate(${deg.toFixed(2)})"><g class="dl-hand ${travel ? 'travel' : ''}" style="--from:${(-deg).toFixed(1)}deg"><path d="M-3.400 30L0 -152L3.400 30Z"/><circle r="8.500"/><circle r="3" class="dl-pin"/></g></g>
  </svg>`;
}
