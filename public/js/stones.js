// The pond on the Routines page: one stone for each step. The cat hops one stone further for each step you finish.
// The scene is built after the page is drawn, because the space for the stones depends on the screen.
import { sky, dust } from './dusk.js';

const SHORE = 1146; // the far side
const states = new Map(); // key -> { pos, target, views }. Lives longer than the page, so a hop goes on when the page is drawn again.
let count = 0;

// Places: 0 = this side, 1..n = the stones, n + 1 = the far side.
function layout(host, n, top) {
  const visible = Math.min(1200, ((260 - top) * host.clientWidth) / Math.max(1, host.clientHeight));
  const bank = Math.max(600, 1200 - visible + 58);
  const gap = (SHORE - bank) / (n + 1);
  const wave = Math.min(1, gap / 22);
  const at = (k) => {
    if (k <= 0) return [bank - 22, 209];
    if (k > n) return [SHORE + 24, 210];
    const t = k / (n + 1);
    return [bank + gap * k, 226 - Math.sin(t * Math.PI) * 13 + (k % 2 ? 6 : -5) * wave];
  };
  return { n, bank, at, rx: Math.max(3.5, Math.min(17, gap * 0.36)), hop: Math.min(36, 15 + gap * 0.28) };
}

function draw(host, g, pos, top) {
  const id = `st${++count}`;
  const { bank: b, rx } = g;
  host.innerHTML = `<svg class="dusk-svg" viewBox="0 ${top} 1200 ${260 - top}" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">${sky(id)}${dust}
    <circle cx="1090" cy="62" r="56" fill="url(#${id}-glow)"/><circle cx="1090" cy="62" r="21" fill="var(--s-moon)"/>
    <path d="M0 176C200 128 380 176 590 150S960 124 1200 160V260H0Z" fill="var(--s-far)"/>
    <path d="M0 190C260 176 520 192 760 186S1080 180 1200 186V260H0Z" fill="var(--s-water)"/>
    <g stroke="var(--s-star)" stroke-opacity=".4" stroke-width="2" stroke-linecap="round"><path d="M${b + 30} 198h38M1010 195h60M930 250h48M1080 252h34"/></g>
    <path d="M0 200C${b * 0.3} 190 ${b * 0.6} 196 ${b - 120} 203 ${b - 40} 209 ${b - 6} 226 ${b + 4} 260H0Z" fill="var(--s-ground)"/>
    <path d="M1200 200C1172 202 1146 208 1136 222S1126 248 1124 260H1200Z" fill="var(--s-ground)"/>
    <g fill="var(--s-plant)"><circle cx="${b - 74}" cy="200" r="12"/><circle cx="${b - 91}" cy="205" r="9"/></g>
    <g class="st-lamp"><circle class="st-glow" cx="1188" cy="178" r="46" fill="url(#${id}-glow)"/><path d="M1188 206v-24" stroke="var(--s-ink)" stroke-width="2.600"/><rect class="st-top" x="1182" y="170" width="12" height="14" rx="3.500"/></g>
    ${Array.from({ length: g.n }, (_, i) => { const [x, y] = g.at(i + 1); return `<g class="st-stone" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><ellipse class="st-ring" rx="${rx}" ry="${rx * 0.42}"/><ellipse class="st-glow" rx="${rx * 2.5}" ry="${rx * 1.25}" fill="url(#${id}-glow)"/><g class="st-body"><ellipse cy="${rx * 0.3}" rx="${rx}" ry="${rx * 0.4}" fill="var(--s-stone2)"/><ellipse class="st-top" rx="${rx}" ry="${rx * 0.42}"/></g></g>`; }).join('')}
    <g class="st-cat" fill="var(--s-ink)"><path d="M-7 0c-2-10 1-16 6-17 6 0 8 7 7 17z"/><circle cx="3" cy="-20" r="5.500"/><path d="M-2-23l0-6 4 3zM8-23l1-6-5 3z"/><path class="st-tail" d="M-6-1c-8 0-10-6-7-12" fill="none" stroke="var(--s-ink)" stroke-width="2.800" stroke-linecap="round"/></g></svg>`;
  // Drawing again would restart the tail and the stars. A fixed start time keeps them in step.
  for (const a of host.getAnimations({ subtree: true })) if (a.effect?.getTiming().iterations === Infinity) a.startTime = 0;
  const view = { host, g, top, width: host.clientWidth, cat: host.querySelector('.st-cat'), stones: [...host.querySelectorAll('.st-stone')], lamp: host.querySelector('.st-lamp') };
  place(view, pos, 1, false);
  return view;
}

// Put the cat at a place. 2.5 is half way in the air between stone 2 and stone 3.
function place(view, pos, side, moving) {
  const { g } = view;
  const i = Math.floor(pos);
  const u = pos - i;
  const [x0, y0] = g.at(i);
  const [x1, y1] = u ? g.at(i + 1) : [x0, y0];
  const t = Math.max(0, Math.min(1, (u - 0.16) / 0.68)); // it crouches before and after each jump
  const e = t * t * (3 - 2 * t);
  const edge = Math.min(u, 1 - u) / 0.16;
  const tall = edge < 1 ? 1 - 0.2 * Math.sin(edge * Math.PI) : 1 + 0.1 * Math.sin(t * Math.PI);
  view.cat.setAttribute('transform', `translate(${(x0 + (x1 - x0) * e).toFixed(2)} ${(y0 + (y1 - y0) * e - g.hop * 4 * t * (1 - t)).toFixed(2)}) scale(${(side * (2 - tall)).toFixed(3)} ${tall.toFixed(3)})`);
  view.stones.forEach((el, k) => {
    const on = pos >= k + 1 - 0.16;
    if (on === el.classList.contains('on')) return;
    el.classList.toggle('on', on);
    el.classList.toggle('splash', on && moving);
  });
  view.lamp.classList.toggle('on', g.n > 0 && pos >= g.n + 1 - 0.16);
}

function run(s) {
  if (s.frame) return;
  let before = performance.now();
  const step = (now) => {
    s.frame = 0;
    s.views = s.views.filter((v) => v.host.isConnected);
    if (!s.views.length) return; // the page is gone. The next one goes on from here.
    if (now < s.hold) { before = now; s.frame = requestAnimationFrame(step); return; }
    const side = s.target < s.pos ? -1 : 1;
    s.pos += side * Math.min(Math.abs(s.target - s.pos), (Math.min(120, now - before) / 1000) * s.speed);
    before = now;
    const there = Math.abs(s.target - s.pos) < 1e-6;
    if (there) s.pos = s.target;
    for (const v of s.views) place(v, s.pos, there ? 1 : side, true);
    if (there) s.waiting.splice(0).forEach((ok) => ok());
    else s.frame = requestAnimationFrame(step);
  };
  s.frame = requestAnimationFrame(step);
}

const resize = new ResizeObserver((entries) => {
  for (const { target: host } of entries) {
    for (const s of states.values()) {
      const i = s.views.findIndex((v) => v.host === host);
      if (i < 0 || !host.clientWidth || Math.abs(host.clientWidth - s.views[i].width) < 2) continue;
      s.views[i] = draw(host, layout(host, s.views[i].g.n, s.views[i].top), s.pos, s.views[i].top);
    }
  }
});

// Show the scene in host. The same key goes on from where the cat was, and hops to the new place.
// top cuts off the sky, for low pictures. wait holds the cat for some milliseconds.
export function showStones(host, { key, done, total, top = 0, wait = 0 }) {
  const n = total || 5;
  const target = !total ? 0 : done >= total ? n + 1 : done;
  let s = states.get(key);
  if (!s) { s = { pos: target, views: [], waiting: [], frame: 0, hold: 0 }; states.set(key, s); }
  s.target = target;
  // The hop also plays when the phone asks for less motion: the users want to see it, and it is small and short.
  if (document.hidden) s.pos = target;
  if (wait) s.hold = performance.now() + wait;
  // One hop takes 0.7 seconds. Many hops at once go faster.
  s.speed = 1000 / Math.max(150, Math.min(700, 2800 / Math.max(1, Math.abs(target - s.pos))));
  s.views = s.views.filter((v) => v.host.isConnected && v.host !== host);
  s.views.push(draw(host, layout(host, n, top), s.pos, top));
  resize.observe(host);
  if (s.pos !== target) run(s);
  return { arrived: () => (s.pos === s.target ? Promise.resolve() : new Promise((ok) => { s.waiting.push(ok); setTimeout(ok, 3500); })) };
}
