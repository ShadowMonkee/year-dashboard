// Cards for Today and Habits: habit tiles, water glass, sleep moon,
// the XP tree, rings, the day timeline, countdown, consistency and the bookshelf.
import { esc, today, addDays, parse, DOW, MONTHS, isoDow, weekStart, visible, pct, clamp01, expandEvents, daysBetween, fmtRelative, api, toast, taskOccursOn, chip, isWebLink, whoSeg } from './lib.js';
import { isPerson } from './who.js';
import { icon } from './icons.js';
import { gem } from './gem.js';
import { fx, celebrate, xpFloat, choreRow, choreDoneRow, recordNote, openAttrs, inDays } from './shared.js';
import { XP } from './model.js';

const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const isMinutes = (h) => h.kind === 'count' && /^min/i.test(h.unit || '');
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function rng(seed) { let s = Math.imul(seed | 0, 2654435761) >>> 0 || 1; for (let i = 0; i < 3; i++) s = (s * 1664525 + 1013904223) >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// ---------- Habit tiles ----------
export function habitTile(h, ctx, date = today()) {
  const { d } = ctx;
  const v = d.habitValue(h.id, date);
  const target = h.kind === 'count' ? h.target || 1 : 1;
  const frac = clamp01(v / target);
  const met = d.habitMet(h, date);
  const streak = d.habitStreak(h);
  const color = d.habitColor(h);
  const r = 13, c = 2 * Math.PI * r;
  const badge = h.icon ? `<span class="tile-emoji">${esc(h.icon)}</span>` : `<span class="tile-initial">${esc(h.title.trim()[0] || '•')}</span>`;
  const check = met
    ? `<span class="tile-ring done">${icon('check', 16)}</span>`
    : h.kind === 'count'
      ? `<span class="tile-ring"><svg width="34" height="34" viewBox="0 0 34 34"><circle cx="17" cy="17" r="${r}" fill="none" stroke="currentColor" stroke-opacity=".22" stroke-width="2.4"/><circle cx="17" cy="17" r="${r}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - frac)).toFixed(1)}" transform="rotate(-90 17 17)"/></svg>${badge}</span>`
      : `<span class="tile-ring">${badge}</span>`;
  const sub = h.kind === 'count' ? `${+v.toFixed(2)} / ${+target} ${esc(h.unit || '')}` : met ? 'Done' : 'Not yet';
  return `<article class="tile c-${color} ${met ? 'met' : ''} ${fx.bloomed.has(h.id) ? 'just-met' : ''}" style="--fill:${frac.toFixed(3)}">
    <div class="tile-fill" aria-hidden="true"><svg viewBox="0 0 200 20" preserveAspectRatio="none"><path d="M0 10 Q25 2 50 10 T100 10 T150 10 T200 10 V20 H0Z"/></svg></div>
    <div class="tile-top">
      <button class="tile-check" data-action="habitStep" data-id="${h.id}" data-date="${date}" data-step="1" aria-label="${esc(h.title)}: ${met ? 'done' : 'log'}">${check}</button>
      ${streak ? `<span class="tile-streak">${icon('flame', 12)}${streak}</span>` : ''}
      <span class="grow"></span>
      ${isMinutes(h) && !met ? `<button class="tile-play" data-action="habitTimer" data-id="${h.id}" aria-label="Start a timer">${icon('play', 12)}</button>` : ''}
      <button class="tile-more" data-action="editHabit" data-id="${h.id}" aria-label="Edit ${esc(h.title)}">${icon('more', 16)}</button>
    </div>
    <button class="tile-body" data-action="habitStep" data-id="${h.id}" data-date="${date}" data-step="1">
      <b>${esc(h.title)}</b><small>${sub}</small>
    </button>
    ${h.kind === 'count' && v > 0 ? `<button class="tile-minus" data-action="habitStep" data-id="${h.id}" data-date="${date}" data-step="-1" aria-label="One less">${icon('minus', 12)}</button>` : ''}
    <span class="tile-gem">${gem(d.habitFlower(h), color, met, 24)}</span>
  </article>`;
}

// The last 14 days as a line of dots. A full dot is a day with every habit done.
export function dayStrip(ctx) {
  const t = today();
  return `<div class="day-dots" aria-label="Last 14 days">${[...Array(14)].map((_, i) => {
    const date = addDays(t, i - 13);
    const c = ctx.d.consistency(date, ctx.filter);
    const cls = c == null ? 'none' : c >= 1 ? 'full' : c >= 0.5 ? 'half' : c > 0 ? 'some' : 'zero';
    return `<i class="bs ${cls} ${date === t ? 'is-today' : ''}" title="${fmtRelative(date)}: ${c == null ? 'no habits' : pct(c)}"></i>`;
  }).join('')}</div>`;
}

export function habitsCard(ctx, habits) {
  const t = today();
  const done = habits.filter((h) => ctx.d.habitMet(h, t)).length;
  return `<section class="card habits-card c8">
    <header class="card-head">
      <div><h2>Habits</h2><p class="sub">${done} of ${habits.length} done</p></div>
      <div class="row-gap">${dayStrip(ctx)}<button class="icon-btn round" data-action="addHabit" aria-label="Add a habit">${icon('plus', 16)}</button></div>
    </header>
    ${habits.length ? `<div class="tiles">${habits.map((h) => habitTile(h, ctx)).join('')}</div>`
      : `<div class="empty-inline"><p>No habits for today. Each habit you add becomes a stone on your dial.</p><button class="btn primary" data-action="addHabit">${icon('plus', 15)} Add a habit</button></div>`}
  </section>`;
}

// ---------- Water glass ----------
const GLASS = { top: 70, bottom: 226, left: 46, right: 174 };
export function waterCard(h, ctx) {
  const t = today();
  const v = ctx.d.habitValue(h.id, t);
  const target = h.target || 8;
  const frac = clamp01(v / target);
  const levelY = (f) => (GLASS.bottom + 6 - (GLASS.bottom - GLASS.top - 4) * f).toFixed(1);
  const ticks = [...Array(Math.min(12, Math.round(target)) - 1)].map((_, i) => {
    const y = levelY((i + 1) / Math.min(12, Math.round(target)));
    return `<path d="M${GLASS.right - 14 + (i % 2 ? 4 : 0)} ${y}H${GLASS.right - 6}" stroke="var(--s-glass)" stroke-opacity=".5" stroke-width="1.6"/>`;
  }).join('');
  return `<section class="card water-card c4" data-water="${h.id}" data-level="${levelY(frac)}" data-step="${((GLASS.bottom - GLASS.top - 4) / target).toFixed(2)}">
    <header class="card-head"><div><h2>${esc(h.title)}</h2><p class="sub"><b>${+v}</b> of ${+target} ${esc(h.unit || 'glasses')}</p></div>${chip(h.owner, ctx.names)}</header>
    <svg class="water-glass" viewBox="0 0 220 240" aria-hidden="true">
      <defs>
        <clipPath id="glass-clip-${h.id}"><path d="M${GLASS.left + 3} ${GLASS.top}H${GLASS.right - 3}L${GLASS.right - 15} ${GLASS.bottom - 4}Q${GLASS.right - 16} ${GLASS.bottom} ${GLASS.right - 22} ${GLASS.bottom}H${GLASS.left + 22}Q${GLASS.left + 16} ${GLASS.bottom} ${GLASS.left + 15} ${GLASS.bottom - 4}Z"/></clipPath>
        <linearGradient id="water-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--s-wet1)"/><stop offset="1" stop-color="var(--s-wet2)"/></linearGradient>
      </defs>
      <g class="pitcher"><path d="M150 10h34c4 0 6 3 5 7l-5 28c-1 4-4 6-8 6h-20c-4 0-7-2-8-6l-3-14-10-2z" fill="var(--s-jug)"/><path d="M152 30h33l-2 13c-1 4-3 5-7 5h-20c-3 0-5-2-6-5z" fill="var(--s-jug2)"/><path d="M188 18c10 0 12 18 0 20" stroke="var(--s-jug)" stroke-width="4" fill="none"/></g>
      <rect class="stream" x="${(GLASS.left + GLASS.right) / 2 - 3}" y="40" width="6" height="${GLASS.bottom - 46}" rx="3" fill="var(--s-wet1)"/>
      <g clip-path="url(#glass-clip-${h.id})">
        <rect x="0" y="0" width="220" height="240" fill="var(--s-glass)" opacity=".06"/>
        <g class="water" style="transform: translateY(${levelY(frac)}px)">
          <g class="wave"><path d="M0 0 Q27 -7 55 0 T110 0 T165 0 T220 0 T275 0 T330 0 T385 0 T440 0 V260 H0Z" fill="url(#water-g)" opacity=".92"/></g>
          <g class="wave back"><path d="M0 2 Q27 -4 55 2 T110 2 T165 2 T220 2 T275 2 T330 2 T385 2 T440 2 V260 H0Z" fill="var(--s-wet1)" opacity=".5"/></g>
          ${frac > 0 ? [0, 1, 2].map((i) => `<rect class="ice ice-${i}" x="${72 + i * 26}" y="-14" width="22" height="20" rx="5" fill="#fff" opacity=".75"/>`).join('') : ''}
          ${[0, 1, 2, 3, 4].map((i) => `<circle class="bubble" cx="${70 + i * 20}" cy="${120 - i * 7}" r="${1.6 + (i % 3)}" fill="#fff" opacity=".5" style="animation-delay:${-i * 0.9}s"/>`).join('')}
        </g>
      </g>
      ${ticks}
      <path d="M${GLASS.left} ${GLASS.top - 4}H${GLASS.right}L${GLASS.right - 14} ${GLASS.bottom}Q${GLASS.right - 15} ${GLASS.bottom + 4} ${GLASS.right - 22} ${GLASS.bottom + 4}H${GLASS.left + 22}Q${GLASS.left + 15} ${GLASS.bottom + 4} ${GLASS.left + 14} ${GLASS.bottom}Z" fill="none" stroke="var(--s-glass)" stroke-opacity=".55" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M${GLASS.left + 12} ${GLASS.top + 8}L${GLASS.left + 24} ${GLASS.bottom - 16}" stroke="var(--s-glass)" stroke-opacity=".28" stroke-width="5" stroke-linecap="round"/>
      <ellipse cx="110" cy="${GLASS.bottom + 6}" rx="56" ry="4" fill="var(--s-ink)" opacity=".25"/>
    </svg>
    <div class="water-actions">
      <button class="icon-btn round" data-action="habitStep" data-id="${h.id}" data-step="-1" aria-label="One less" ${v <= 0 ? 'disabled' : ''}>${icon('minus', 16)}</button>
      <button class="btn primary pour" data-action="habitStep" data-id="${h.id}" data-step="1">${icon('plus', 15)} Pour a glass</button>
    </div>
  </section>`;
}
export function mountWater(root) {
  const p = fx.pour;
  if (!p || Date.now() - p.at > 2500) return;
  const card = root.querySelector(`[data-water="${p.id}"]`);
  if (!card) return;
  fx.pour = null;
  const water = card.querySelector('.water');
  const target = card.dataset.level;
  const glass = card.querySelector(".water-glass");
  // Start from the old level, then animate to the new one.
  const svgTarget = Number(target);
  const step = Number(card.dataset.step) || 10;
  water.style.transition = 'none';
  water.style.transform = `translateY(${svgTarget + (p.down ? -step : step)}px)`;
  void water.getBoundingClientRect();
  if (!p.down && !reduce()) glass.classList.add('pouring');
  setTimeout(() => {
    water.style.transition = '';
    water.style.transform = `translateY(${svgTarget}px)`;
  }, p.down ? 30 : 420);
  setTimeout(() => glass.classList.remove('pouring'), 1500);
}

// ---------- Sleep ----------
const SLEEP_MIN = 3, SLEEP_MAX = 12;
const SC = { cx: 120, cy: 132, r: 92 };
const sleepPoint = (hrs) => {
  const tt = (clamp01((hrs - SLEEP_MIN) / (SLEEP_MAX - SLEEP_MIN)));
  const a = Math.PI * (1 - tt);
  return [SC.cx + SC.r * Math.cos(a), SC.cy - SC.r * Math.sin(a)];
};
const arcPath = (hrs) => {
  const [x, y] = sleepPoint(hrs);
  return `M${SC.cx - SC.r} ${SC.cy} A${SC.r} ${SC.r} 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}`;
};
const fmtHours = (h) => `${Math.floor(h)}<small>h</small>${h % 1 ? ` ${Math.round((h % 1) * 60)}<small>m</small>` : ''}`;
function sleepNote(h, goal) {
  if (h == null) return 'Not logged yet';
  if (h >= goal) return 'Well rested';
  const short = goal - h;
  return `${short % 1 ? short.toFixed(2).replace(/0$/, '') : short}h short of ${goal}h`;
}
export function sleepCard(ctx) {
  const who = ctx.person();
  const goal = Number(ctx.data.settings.sleepGoal) || 8;
  const t = today();
  const hrs = ctx.d.sleep(who, t);
  const shown = hrs ?? goal;
  const [mx, my] = sleepPoint(shown);
  const picker = isPerson(ctx.filter) ? '' : personSeg(ctx, 'sleep');
  const week = [...Array(7)].map((_, i) => {
    const date = addDays(t, i - 6);
    const v = ctx.d.sleep(who, date);
    return `<div class="sw ${date === t ? 'is-today' : ''}"><i style="--f:${v == null ? 0 : clamp01(v / (goal + 1)).toFixed(2)}" title="${fmtRelative(date)}: ${v == null ? 'not logged' : v + 'h'}"></i><span>${DOW[isoDow(date) - 1][0]}</span></div>`;
  }).join('');
  return `<section class="card sleep-card c4" data-sleep-owner="${who}" data-sleep-goal="${goal}" data-hours="${shown}">
    <header class="card-head"><div><h2>Sleep</h2><p class="sub">${esc(ctx.names[who])}, last night</p></div><p class="sleep-note">${sleepNote(hrs, goal)}</p></header>
    ${picker}
    <div class="sleep-dial ${hrs == null ? 'unset' : ''}">
      <svg class="sleep-svg" viewBox="0 0 240 150">
        <defs><linearGradient id="sleep-g" x1="0" x2="1"><stop offset="0" stop-color="var(--s-bloom)"/><stop offset="1" stop-color="var(--s-moon)"/></linearGradient>
        <radialGradient id="moon-glow"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
        <path d="M${SC.cx - SC.r} ${SC.cy} A${SC.r} ${SC.r} 0 0 1 ${SC.cx + SC.r} ${SC.cy}" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="9" stroke-linecap="round"/>
        <path class="sleep-arc" d="${arcPath(shown)}" fill="none" stroke="url(#sleep-g)" stroke-width="9" stroke-linecap="round"/>
        <g class="moon" transform="translate(${mx.toFixed(1)} ${my.toFixed(1)})" tabindex="0" role="slider" aria-label="Hours slept" aria-valuemin="${SLEEP_MIN}" aria-valuemax="${SLEEP_MAX}" aria-valuenow="${shown}">
          <circle r="30" fill="url(#moon-glow)"/><circle r="16" fill="var(--s-moon)"/><circle cx="-5" cy="-4" r="3.2" fill="rgb(90 80 60 / 0.22)"/><circle cx="5" cy="5" r="2.4" fill="rgb(90 80 60 / 0.22)"/><circle cx="6" cy="-6" r="1.5" fill="rgb(90 80 60 / 0.22)"/>
        </g>
      </svg>
      <div class="sleep-readout"><b>${fmtHours(shown)}</b><span>Drag the moon</span></div>
    </div>
    <div class="sleep-week">${week}</div>
  </section>`;
}
export const personSeg = (ctx, key) => whoSeg(`person-${key}`, ctx.person(), ctx.names, { cls: 'mini person-seg' });
export function mountSleep(root, ctx) {
  const card = root.querySelector('.sleep-card');
  if (!card) return;
  const svg = card.querySelector('.sleep-svg');
  const moon = card.querySelector('.moon');
  const arc = card.querySelector('.sleep-arc');
  const out = card.querySelector('.sleep-readout b');
  const owner = card.dataset.sleepOwner;
  let hours = Number(card.dataset.hours);
  const draw = () => {
    const [x, y] = sleepPoint(hours);
    moon.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    moon.setAttribute('aria-valuenow', hours);
    arc.setAttribute('d', arcPath(hours));
    out.innerHTML = fmtHours(hours);
    card.querySelector('.sleep-dial').classList.remove('unset');
  };
  const save = async () => {
    await api.upsert('sleep_logs', { owner, date: today(), hours });
    ctx.busy = false;
    await ctx.refresh();
  };
  const fromEvent = (e) => {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    let a = Math.atan2(SC.cy - p.y, p.x - SC.cx);
    if (a < 0) a = p.x < SC.cx ? Math.PI : 0;
    const tt = 1 - a / Math.PI;
    hours = Math.round((SLEEP_MIN + tt * (SLEEP_MAX - SLEEP_MIN)) * 4) / 4;
    draw();
  };
  let dragging = false;
  svg.addEventListener('pointerdown', (e) => { dragging = true; ctx.busy = true; svg.setPointerCapture(e.pointerId); card.classList.add('dragging'); fromEvent(e); e.preventDefault(); });
  svg.addEventListener('pointermove', (e) => { if (dragging) fromEvent(e); });
  const end = () => { if (!dragging) return; dragging = false; card.classList.remove('dragging'); save(); };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  let timer;
  moon.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 0.25, ArrowUp: 0.25, ArrowLeft: -0.25, ArrowDown: -0.25 }[e.key];
    if (!step) return;
    e.preventDefault();
    hours = Math.min(SLEEP_MAX, Math.max(SLEEP_MIN, hours + step));
    draw();
    ctx.busy = true;
    clearTimeout(timer);
    timer = setTimeout(save, 700);
  });
}

// ---------- Forest (XP tree) ----------
export function xpToday(ctx) {
  const t = today();
  const { data, d } = ctx;
  const own = (o) => visible({ owner: o }, ctx.filter);
  let xp = d.habitsOn(t, ctx.filter).filter((h) => d.habitMet(h, t)).length * XP.habit;
  const taskOwner = new Map(data.tasks.map((x) => [x.id, x.owner]));
  xp += data.task_completions.filter((c) => (c.created_at || '').slice(0, 10) === t && own(taskOwner.get(c.task_id))).length * XP.task;
  xp += data.journal_entries.filter((j) => j.date === t && own(j.owner)).length * XP.journal;
  xp += data.checkins.filter((c) => (c.created_at || '').slice(0, 10) === t && own(c.owner)).length * XP.checkin;
  xp += data.fund_contributions.filter((c) => c.amount > 0 && (c.created_at || '').slice(0, 10) === t && own(c.owner)).length * XP.deposit;
  xp += data.books.filter((b) => b.status === 'done' && b.finished_on === t && own(b.owner)).length * XP.book;
  return xp;
}
export function treeSvg(level, frac) {
  const L = Math.min(level, 25);
  const r = rng(42);
  const baseY = 232;
  if (L <= 1) {
    return `<svg class="tree" viewBox="0 0 300 260" aria-hidden="true"><ellipse cx="150" cy="${baseY + 6}" rx="120" ry="16" fill="var(--s-grass)"/><g class="sway"><path d="M150 ${baseY}V${baseY - 26}" stroke="var(--s-trunk)" stroke-width="4" stroke-linecap="round"/><ellipse class="leaf" cx="160" cy="${baseY - 28}" rx="11" ry="5" fill="var(--s-sprout)" transform="rotate(-30 160 ${baseY - 28})"/><ellipse class="leaf" cx="140" cy="${baseY - 22}" rx="10" ry="4.6" fill="var(--s-sprout)" transform="rotate(30 140 ${baseY - 22})"/></g></svg>`;
  }
  const trunkH = 46 + L * 4.6;
  const canopyR = 26 + L * 4.2;
  const cy = baseY - trunkH - canopyR * 0.35;
  const branches = Math.min(7, 2 + Math.floor(L / 3));
  let br = '';
  for (let i = 0; i < branches; i++) {
    const side = i % 2 ? 1 : -1;
    const y0 = baseY - trunkH * (0.45 + (i / branches) * 0.5);
    const len = canopyR * (0.55 + r() * 0.35);
    br += `<path d="M150 ${y0.toFixed(0)} Q${150 + side * len * 0.4} ${(y0 - len * 0.3).toFixed(0)} ${(150 + side * len * 0.9).toFixed(0)} ${(y0 - len * 0.55).toFixed(0)}" stroke="var(--s-trunk)" stroke-width="${Math.max(2, 6 - i * 0.6)}" fill="none" stroke-linecap="round"/>`;
  }
  const count = Math.min(170, 12 + L * 6 + Math.floor(frac * 6));
  // A young tree is mostly the first leaves. From level 10 it is in full colour.
  const pal = [1, 2, 1, 3, 4, 5].map((k) => `var(--s-leaf${k})`).concat(L >= 10 ? ['var(--s-leaf6)', 'var(--s-leaf2)', 'var(--s-leaf3)'] : []);
  let blossoms = '';
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2;
    const rr = Math.sqrt(r()) * canopyR;
    const x = 150 + Math.cos(a) * rr * 1.25;
    const y = cy + Math.sin(a) * rr * 0.78 - (Math.sin(a) < 0 ? 4 : 0);
    const s = 6 + r() * (4 + L * 0.2);
    blossoms += `<circle class="blossom" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${s.toFixed(1)}" fill="${pal[Math.floor(r() * pal.length)]}" style="--d:${(i * 9) % 900}ms"/>`;
  }
  return `<svg class="tree" viewBox="0 0 300 260" aria-hidden="true">
    <ellipse cx="150" cy="${baseY + 8}" rx="130" ry="18" fill="var(--s-grass)"/><ellipse cx="150" cy="${baseY + 4}" rx="90" ry="10" fill="var(--s-grass2)"/>
    <g class="sway">
      <path d="M143 ${baseY} C146 ${baseY - trunkH * 0.5} 141 ${baseY - trunkH * 0.8} 147 ${baseY - trunkH} H153 C158 ${baseY - trunkH * 0.8} 154 ${baseY - trunkH * 0.5} 158 ${baseY} Z" fill="var(--s-trunk)"/>
      ${br}<g class="canopy">${blossoms}</g>
    </g></svg>`;
}
export function forestCard(ctx) {
  const lv = ctx.d.level(ctx.filter);
  const streak = ctx.d.dayStreak(ctx.filter);
  const gained = xpToday(ctx);
  return `<section class="card forest-card c4">
    <header class="card-head"><div><h2>Forest</h2><p class="sub">Level ${lv.level} · ${esc(lv.stage)}${lv.next ? ` · ${lv.toNext} XP until ${esc(lv.next)}` : ''}</p></div>
      <div class="row-gap"><span class="pill">${icon('flame', 13)} ${streak}</span><span class="pill">${icon('star', 13)} ${lv.level}</span></div></header>
    <div class="tree-wrap">${treeSvg(lv.level, lv.frac)}</div>
    <div class="xp-bar"><div class="bar thin lav"><span style="width:${(lv.frac * 100).toFixed(1)}%"></span></div>
      <div class="row-between small"><span class="muted">${lv.into} of ${lv.cost} XP</span><span class="muted">${gained ? `+${gained} earned today` : 'Earn XP with habits, tasks and the journal'}</span></div></div>
  </section>`;
}

// ---------- Rings ----------
export function ringsCard(ctx) {
  const t = today();
  const { d } = ctx;
  const hs = d.habitsOn(t, ctx.filter);
  const habits = hs.length ? hs.filter((h) => d.habitMet(h, t)).length / hs.length : 0;
  const tasks = d.tasksOn(t, ctx.filter);
  const tf = tasks.length ? tasks.filter((x) => d.isDone(x, t)).length / tasks.length : 0;
  const year = d.yearProgress(ctx.filter);
  const rings = [['Habits today', habits, 'var(--sage)', 62], ['Tasks today', tf, 'var(--lavender)', 48], [`${ctx.data.settings.year} goals`, year, 'var(--peach)', 34]];
  const avg = (habits + tf + year) / 3;
  return `<section class="card rings-card c4">
    <header class="card-head"><div><h2>Life balance</h2><p class="sub">Today and this year</p></div></header>
    <div class="rings-row">
      <svg class="rings" viewBox="0 0 150 150" aria-label="Rings: ${rings.map(([l, f]) => `${l} ${pct(f)}`).join(', ')}">
        ${rings.map(([, f, col, rad]) => { const c = 2 * Math.PI * rad; return `<circle cx="75" cy="75" r="${rad}" fill="none" stroke="${col}" stroke-opacity=".16" stroke-width="10"/>
          <circle class="ring-arc" cx="75" cy="75" r="${rad}" fill="none" stroke="${col}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" style="--c:${c.toFixed(1)};--off:${(c * (1 - clamp01(f)) || 0.001).toFixed(1)}" stroke-dashoffset="${(c * (1 - clamp01(f))).toFixed(1)}" transform="rotate(-90 75 75)"/>`; }).join('')}
        <text x="75" y="75" text-anchor="middle" dominant-baseline="central" class="rings-pct">${pct(avg)}</text>
      </svg>
      <ul class="rings-legend">${rings.map(([l, f, col]) => `<li><i style="background:${col}"></i><span>${esc(l)}</span><b>${pct(f)}</b></li>`).join('')}</ul>
    </div>
  </section>`;
}

// ---------- Your day: a sky strip from 6:00 to midnight ----------
const toMin = (hhmm) => { const [h, m] = (hhmm || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
export function dayCard(ctx) {
  const t = today();
  const { data, d } = ctx;
  const from = 6 * 60, to = 24 * 60;
  const pos = (m) => clamp01((m - from) / (to - from)) * 100;
  const evs = expandEvents(d.events(ctx.filter), t, t, { eachDay: true });
  const onTrip = ctx.shows('travel') ? d.trips('now', ctx.filter) : [];
  const timed = [
    ...onTrip.flatMap((trip) => d.tripItems(trip.id).filter((i) => i.date === t && i.time).map((i) => ({ m: toMin(i.time), title: i.title, time: i.time, action: `data-action="openHref" data-href="#/travel/${trip.id}"`, kind: 'ev' }))),
    ...evs.filter((e) => e.start_time).map((e) => ({ m: toMin(e.start_time), title: e.title, time: e.start_time, action: openAttrs(e), kind: 'ev' })),
    ...d.tasksOn(t, ctx.filter).filter((x) => x.time && taskOccursOn(x, t)).map((x) => ({ m: toMin(x.time), title: x.title, time: x.time, action: `data-action="editTask" data-id="${x.id}"`, kind: d.isDone(x, t) ? 'task done' : 'task' })),
  ].sort((a, b) => a.m - b.m);
  const allDay = evs.filter((e) => !e.start_time);
  const n = new Date();
  const nowM = n.getHours() * 60 + n.getMinutes();
  const ticks = [[9, '9 am'], [12, 'Noon'], [15, '3 pm'], [18, '6 pm'], [21, '9 pm']];
  return `<section class="card day-card c8">
    <header class="card-head"><div><h2>Your day</h2><p class="sub">${timed.length ? plural(timed.length, 'thing') + ' with a time' : 'Nothing with a time today'}${allDay.length ? ` · All day: ${allDay.map((e) => esc(e.title)).join(', ')}` : ''}</p></div>
      <button class="icon-btn round" data-action="addEvent" data-date="${t}" aria-label="Add event">${icon('plus', 16)}</button></header>
    <div class="daystrip">
      <svg class="daystrip-hills" viewBox="0 0 400 40" preserveAspectRatio="none"><path d="M0 26 C60 12 120 30 190 20 S320 8 400 22 V40 H0Z" fill="var(--s-ground)"/></svg>
      ${ticks.map(([h, l]) => `<span class="dtick" style="left:${pos(h * 60)}%"><i></i>${l}</span>`).join('')}
      ${timed.map((x, i) => `<button class="mark ${x.kind}" ${x.action} style="left:${pos(x.m)}%;--lane:${i % 3}" title="${esc(x.time)} ${esc(x.title)}"><b>${esc(x.time)}</b> ${esc(x.title)}</button>`).join('')}
      ${nowM >= from ? `<span class="now" style="left:${pos(nowM)}%"><i></i></span>` : ''}
    </div>
  </section>`;
}

// ---------- Countdown ----------
const LONG = (s) => { const dt = parse(s); return `${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][isoDow(s) - 1]} ${dt.getDate()} ${MONTHS[dt.getMonth()]} ${dt.getFullYear()}`; };
export function countdownCard(ctx) {
  const t = today();
  const evs = ctx.d.events(ctx.filter).filter((e) => e.countdown);
  const next = expandEvents(evs, t, addDays(t, 800))[0];
  if (!next) {
    return `<section class="card countdown-card empty-count c4">
      <div class="count-ic">${icon('plane', 22)}</div>
      <h2>Something to look forward to</h2><p class="sub">Add a trip, a date night or a birthday and watch the days count down.</p>
      <button class="btn small" data-action="addCountdown">${icon('plus', 14)} Add a countdown</button></section>`;
  }
  const n = daysBetween(t, next.on);
  return `<section class="card countdown-card c4" ${openAttrs(next)} role="button" tabindex="0">
    <div class="count-ic">${icon(next.category === 'travel' ? 'plane' : 'sparkle', 22)}</div>
    <h2>${esc(next.title)}</h2><p class="sub">${LONG(next.on)}</p>
    <p class="count-num">${n === 0 ? 'Today!' : n === 1 ? 'Tomorrow' : `<b>${n}</b> days to go`}</p>
  </section>`;
}

// ---------- Consistency grid ----------
export function consistencyCard(ctx, weeks = 26) {
  const t = today();
  const start = addDays(weekStart(t), -(weeks - 1) * 7);
  let cells = '';
  let kept = 0, total = 0;
  for (let w = 0; w < weeks; w++) {
    for (let i = 0; i < 7; i++) {
      const date = addDays(start, w * 7 + i);
      if (date > t) { cells += '<i class="cx future"></i>'; continue; }
      const c = ctx.d.consistency(date, ctx.filter);
      if (c != null) { total++; kept += c; }
      const lvl = c == null ? 'n' : c >= 1 ? 4 : c >= 0.66 ? 3 : c >= 0.33 ? 2 : c > 0 ? 1 : 0;
      cells += `<i class="cx l${lvl}" style="--w:${w}" title="${fmtRelative(date)}: ${c == null ? 'no habits' : pct(c)}"></i>`;
    }
  }
  return `<section class="card consistency-card c8">
    <header class="card-head"><div><h2>Consistency, last ${weeks} weeks</h2><p class="sub">${total ? `${pct(kept / total)} of habit days kept` : 'Fills in as you log habits'}</p></div></header>
    <div class="cgrid" style="--weeks:${weeks}">${cells}</div>
  </section>`;
}

// ---------- Bookshelf ----------
export function spine(b, i) {
  const r = rng(b.id * 13 + 7);
  const h = 118 + Math.round(r() * 38);
  const w = 24 + Math.round(r() * 12);
  const tilt = b.status === 'reading' ? 'reading' : '';
  return `<button class="spine ${tilt}" data-action="editBook" data-id="${b.id}" style="--h:${h}px;--w:${w}px;--c:${esc(b.color || '#5b4a7a')};--i:${i}" title="${esc(b.title)}${b.author ? ' · ' + esc(b.author) : ''}"><span>${esc(b.title)}</span></button>`;
}
export function shelfCard(ctx) {
  const s = ctx.data.settings;
  const books = ctx.data.books.filter((b) => visible(b, ctx.filter));
  const year = ctx.d.bookYear();
  const reading = books.filter((b) => b.status === 'reading');
  const read = ctx.d.booksDoneIn(year, ctx.filter).sort((a, b) => b.finished_on.localeCompare(a.finished_on)); // the newest first
  const goal = Number(s.readingGoal) || 12;
  const done = read.length;
  const c = 2 * Math.PI * 30;
  return `<section class="card shelf-card c8">
    <div class="shelf">
      <div class="shelf-books">${reading.length + done ? `${reading.map(spine).join('')}${reading.length && done ? '<i class="shelf-end" aria-hidden="true"></i>' : ''}${read.slice(0, 60).map((b, i) => spine(b, reading.length + i)).join('')}<a class="shelf-more" href="#/library" data-total="${done}" hidden></a>` : '<p class="shelf-empty">Your shelf is empty. Add the book you are reading now.</p>'}</div>
      <a class="clock" href="#/library" aria-label="Reading goal: ${done} of ${goal}">
        <svg viewBox="0 0 70 70"><circle cx="35" cy="35" r="30" fill="#fbf6ea"/><circle cx="35" cy="35" r="30" fill="none" stroke="#d9cbb0" stroke-width="3"/>
        <circle cx="35" cy="35" r="30" fill="none" stroke="var(--s-board)" stroke-width="3" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - clamp01(done / goal))).toFixed(1)}" transform="rotate(-90 35 35)" stroke-linecap="round"/>
        <text x="35" y="33" text-anchor="middle" class="clock-n">${done}</text><text x="35" y="47" text-anchor="middle" class="clock-s">of ${goal} in ${year}</text></svg>
      </a>
      <div class="shelf-board"></div>
    </div>
    <div class="shelf-actions"><button class="icon-btn round light" data-action="addBook" data-status="reading" aria-label="Add a book">${icon('plus', 15)}</button><a class="icon-btn round light" href="#/library" aria-label="Open library">${icon('arrowUpRight', 15)}</a>${reading.length + done ? `<span>${[reading.length ? `${reading.length} in progress` : '', done ? `${done} finished` : ''].filter(Boolean).join(', ')}</span>` : ''}</div>
  </section>`;
}
// Books in progress always stand on the shelf. The finished ones get the room that is left, and a number says how many did not fit.
export function mountShelf(root) {
  const box = root.querySelector('.shelf-card:not(.big) .shelf-books');
  const more = box?.querySelector('.shelf-more');
  if (!more) return;
  const read = [...box.querySelectorAll('.spine:not(.reading)')], total = Number(more.dataset.total);
  const fit = () => {
    let n = read.length;
    const show = () => {
      read.forEach((b, i) => { b.hidden = i >= n; });
      more.hidden = n === total;
      more.textContent = `+${total - n}`;
      more.setAttribute('aria-label', `${total - n} more finished books in the library`);
      const last = more.hidden ? more.previousElementSibling : more;
      return last.offsetLeft + last.offsetWidth <= box.offsetLeft + box.clientWidth;
    };
    while (!show() && n > 0) n--;
  };
  new ResizeObserver(fit).observe(box);
  fit();
}

// ---------- Vision board peek ----------
export function polaroid(v, i, { action = true, edit = 'editVision', note = '' } = {}) {
  const r = rng(v.id * 11 + 3);
  const tilt = 0; // the pictures hang straight
  const pic = v.image ? `<img src="${esc(v.image)}" alt="" loading="lazy">` : paintedScene(v.id);
  return `<${action ? 'button' : 'div'} class="polaroid" ${action ? `data-action="${edit}" data-id="${v.id}"` : ''} style="--tilt:${tilt}deg;--i:${i}">${pic}<span>${esc(v.title)}</span>${note ? `<small>${esc(note)}</small>` : ''}</${action ? 'button' : 'div'}>`;
}
export function paintedScene(seed) {
  const r = rng(seed * 17 + 1);
  // Little landscapes: [top of the sky, horizon, mountains, meadow]. They are pictures, so they keep their colours in every look.
  const views = [['#8fb8cf', '#fbd9b0', '#7d95a3', '#6f9a72'], ['#f0b7a4', '#fde6c4', '#a9808c', '#8a9f6a'], ['#9cc9d6', '#eef3e4', '#7fa58f', '#5b8f73'], ['#b9b3dc', '#fbd2c4', '#7f7aa6', '#5f8a86'], ['#2f4a7d', '#c99bb0', '#3f4f7f', '#2f5a5c']];
  const [a, b, hills, meadow] = views[Math.abs(seed) % views.length];
  const id = `ps${seed}`;
  return `<svg viewBox="0 0 120 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".7" stop-color="${b}"/></linearGradient></defs>
    <rect width="120" height="90" fill="url(#${id})"/><circle cx="${30 + r() * 60}" cy="${26 + r() * 14}" r="${8 + r() * 6}" fill="#fff6dc" opacity=".95"/>
    <path d="M0 64 L${20 + r() * 20} ${36 + r() * 10} L${50 + r() * 10} 60 L${70 + r() * 15} ${30 + r() * 12} L120 62 V90 H0Z" fill="${hills}"/>
    <path d="M0 74 C30 64 60 80 120 70 V90 H0Z" fill="${meadow}"/></svg>`;
}
export function visionCard(ctx) {
  const items = ctx.data.vision_items.filter((v) => visible(v, ctx.filter)).slice(0, 4);
  return `<section class="card vision-card c8">
    <header class="card-head"><div><h2>Vision board</h2><p class="sub">${items.length ? 'What you are working towards' : 'Pictures of where you want to be'}</p></div>
      <div class="row-gap"><button class="icon-btn round" data-action="addVision" aria-label="Add a picture">${icon('plus', 16)}</button><a class="link" href="#/vision">See all</a></div></header>
    ${items.length ? `<div class="polaroids">${items.map((v, i) => polaroid(v, i)).join('')}</div>`
      : `<div class="polaroids ghost">${[1, 2, 3].map((k, i) => polaroid({ id: k, title: ['A trip', 'Our home', 'Something new'][i] }, i, { action: false })).join('')}</div>`}
  </section>`;
}

// ---------- Mood ----------
// [drawing, name]. The drawing is an SVG, so do not escape it.
const face = (mouth, eyes = '<path d="M8.700 9.300v1M15.300 9.300v1"/>') => `<svg class="face" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.500" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.200"/>${eyes}<path d="${mouth}"/></svg>`;
export const MOODS = [
  [face('M8 16.600c2-2.800 6-2.800 8 0', '<path d="M7.600 9l2.200 1M16.400 9l-2.200 1"/>'), 'Rough'], [face('M8.500 15.800c1.800-1.500 5.200-1.500 7 0'), 'Low'], [face('M8.500 15h7'), 'Okay'],
  [face('M8.300 14.200c1.800 2.200 5.600 2.200 7.400 0'), 'Good'], [face('M7.500 13.600h9c-.4 5-8.600 5-9 0Z', '<path d="M7.600 10c.6-1.200 1.800-1.200 2.400 0M14 10c.6-1.200 1.800-1.200 2.400 0"/>'), 'Great'],
];
export function moodRow(selected, action = 'setMood') {
  return `<div class="moods" role="radiogroup" aria-label="How are you feeling?">${MOODS.map(([e, l], i) =>
    `<button class="mood ${selected === i + 1 ? 'on' : ''}" data-action="${action}" data-mood="${i + 1}" role="radio" aria-checked="${selected === i + 1}"><span class="mood-e">${e}</span><small>${l}</small></button>`).join('')}</div>`;
}
export async function setMood(el, ctx) {
  const who = ctx.person();
  const had = ctx.d.journal(who, today());
  await api.upsert('journal_entries', { owner: who, date: today(), mood: Number(el.dataset.mood) });
  if (!had) xpFloat(el, XP.journal);
  await ctx.refresh();
  if (!had) toast(`+${XP.journal} XP for checking in`, 'good');
}

// ---------- Timer for minute-based habits ----------
export function habitTimer(h, ctx) {
  const done = ctx.d.habitValue(h.id, today());
  const goalMin = Math.max(1, (h.target || 10) - done);
  const dlg = document.createElement('dialog');
  dlg.className = 'modal modal-sm timer-modal';
  const R = 70, C = 2 * Math.PI * R;
  dlg.innerHTML = `<div class="timer-box">
    <header class="modal-head"><h2>${esc(h.title)}</h2><button type="button" class="icon-btn" data-x aria-label="Close">${icon('close', 18)}</button></header>
    <svg viewBox="0 0 180 180" class="timer-ring"><circle cx="90" cy="90" r="${R}" fill="none" stroke="currentColor" stroke-opacity=".15" stroke-width="10"/>
      <circle class="tr-arc" cx="90" cy="90" r="${R}" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}" transform="rotate(-90 90 90)"/>
      <text x="90" y="90" text-anchor="middle" dominant-baseline="central" class="tr-text">${goalMin}:00</text></svg>
    <p class="sub center">${done ? `${+done} min logged today. ` : ''}${goalMin} min to go.</p>
    <footer class="modal-actions"><button class="btn ghost" data-x>Cancel</button><span class="grow"></span><button class="btn" data-log>Log time so far</button><button class="btn primary" data-go>${icon('play', 13)} Start</button></footer></div>`;
  document.body.appendChild(dlg);
  let start = 0, acc = 0, tick = null;
  const total = goalMin * 60;
  const elapsed = () => acc + (start ? (Date.now() - start) / 1000 : 0);
  const draw = () => {
    const e = Math.min(total, elapsed());
    const left = Math.ceil(total - e);
    dlg.querySelector('.tr-arc').setAttribute('stroke-dashoffset', (C * (1 - e / total)).toFixed(1));
    dlg.querySelector('.tr-text').textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    if (e >= total) finish();
  };
  const log = async (mins) => {
    clearInterval(tick);
    ctx.busy = false;
    dlg.close(); dlg.remove();
    if (mins <= 0) return;
    const before = ctx.d.habitMet(h, today());
    await api.setHabit(h.id, today(), done + mins);
    if (!before && done + mins >= (h.target || 1)) fx.bloomed.add(h.id);
    await ctx.refresh();
    celebrate(`${plural(mins, 'minute')} of ${h.title} logged`);
  };
  const finish = () => log(goalMin);
  const go = dlg.querySelector('[data-go]');
  go.addEventListener('click', () => {
    if (start) { acc += (Date.now() - start) / 1000; start = 0; clearInterval(tick); go.innerHTML = `${icon('play', 13)} Resume`; return; }
    start = Date.now(); ctx.busy = true;
    tick = setInterval(draw, 250);
    go.innerHTML = `${icon('pause', 13)} Pause`;
  });
  dlg.querySelector('[data-log]').addEventListener('click', () => log(Math.floor(elapsed() / 60)));
  const cancel = () => { clearInterval(tick); ctx.busy = false; dlg.close(); dlg.remove(); };
  dlg.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', cancel));
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); cancel(); });
  dlg.showModal();
}

// ---------- Tonight ----------
// A pot when you cook, a lunch box for leftovers, a paper bag when you eat out.
function dinnerArt(kind) {
  const steam = '<g class="tn-steam" fill="none" stroke="var(--muted)" stroke-width="3" stroke-linecap="round"><path d="M44 40c-6-7 6-11 0-19"/><path d="M60 38c-6-8 6-12 0-21"/><path d="M76 40c-6-7 6-11 0-19"/></g>';
  const art = {
    cook: `${steam}<path d="M24 58h72v20a16 16 0 0 1-16 16H40a16 16 0 0 1-16-16z" fill="var(--s-pot)"/><path d="M24 58h72v9H24z" fill="var(--s-pot2)"/><path d="M14 64h10v8H18a4 4 0 0 1-4-4zM96 64h10v4a4 4 0 0 1-4 4h-6z" fill="var(--s-pot)"/><g class="tn-lid"><rect x="20" y="50" width="80" height="8" rx="4" fill="var(--s-pot2)"/><circle cx="60" cy="46" r="5" fill="var(--s-pot2)"/></g>`,
    leftovers: '<g class="tn-lid"><rect x="20" y="48" width="80" height="12" rx="6" fill="var(--s-pot)"/></g><path d="M25 62h70l-5 28a6 6 0 0 1-6 5H36a6 6 0 0 1-6-5z" fill="var(--s-jug2)"/><path d="M42 74h36" stroke="#fff" stroke-width="4" stroke-linecap="round"/>',
    out: '<g class="tn-lid"><path d="M46 46v-8a14 14 0 0 1 28 0v8" fill="none" stroke="#a87f52" stroke-width="4"/></g><path d="M30 46h60l5 48H25z" fill="#cfa777"/><path d="M30 46h60l1 9H29z" fill="#a87f52"/><path d="M60 82c-8-5-11-8-11-12a5.5 5.5 0 0 1 11-2 5.5 5.5 0 0 1 11 2c0 4-3 7-11 12z" fill="#fff" opacity=".85"/>',
  };
  return `<svg class="tn-art" viewBox="0 0 120 100" aria-hidden="true"><ellipse cx="60" cy="95" rx="42" ry="4" fill="var(--s-ink)" opacity=".25"/>${art[kind] || art.cook}</svg>`;
}

export function tonightCard(ctx, span = 'c4') {
  const t = today();
  const meals = ctx.d.mealsOn(t, 'dinner', ctx.filter);
  const buy = ctx.d.groceries('needed').length;
  const foot = span === 'c12' ? '' : `<a class="link" href="#/meals">${buy ? `${buy} on the grocery list` : 'Meals'}</a>`;
  if (!meals.length) {
    const ideas = [...ctx.data.recipes].sort((a, b) => ctx.d.lastCooked(a.id).localeCompare(ctx.d.lastCooked(b.id))).slice(0, 3);
    return `<section class="card tonight-card ${span}"><header class="card-head"><div><h2>Tonight</h2><p class="sub">Nothing planned for dinner</p></div>${foot}</header>
      <div class="tn-body">${dinnerArt('cook')}<div class="tn-text"><p class="muted">${ideas.length ? 'You have not had these for a while:' : 'What sounds good?'}</p>
      <div class="gr-chips">${ideas.map((r) => `<button class="chip-btn" data-action="planTonight" data-id="${r.id}">${esc(r.title)}</button>`).join('')}<button class="chip-btn" data-action="addMeal" data-date="${t}" data-slot="dinner">${ideas.length ? 'Something else' : 'Plan dinner'}</button></div></div></div></section>`;
  }
  const m = meals[0];
  const r = m.kind === 'cook' ? ctx.d.recipe(m.recipe_id) : null;
  const sub = m.kind === 'leftovers' ? 'Leftovers, so an easy evening' : m.kind === 'out' ? 'No cooking tonight' : r?.minutes ? `About ${r.minutes} minutes to cook` : 'You are cooking';
  return `<section class="card tonight-card ${span}"><header class="card-head"><div><h2>Tonight</h2><p class="sub">${sub}</p></div>${foot}</header>
    <div class="tn-body">${dinnerArt(m.kind)}<div class="tn-text">
      ${meals.map((x) => `<button class="tn-title" data-action="editMeal" data-id="${x.id}">${esc(ctx.d.mealTitle(x))}</button>${x.owner !== 'us' ? chip(x.owner, ctx.names) : ''}`).join('')}
      ${m.notes ? `<p>${esc(m.notes)}</p>` : ''}
      ${r?.ingredients?.length ? `<p class="muted tn-ing">${esc(r.ingredients.join(' · '))}</p>` : ''}
      ${isWebLink(r?.link) ? `<a class="link" href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">Open the recipe</a>` : ''}
    </div></div></section>`;
}

// ---------- At home (Today) ----------
export function homeCard(ctx) {
  const { d } = ctx;
  const f = ctx.filter;
  const t = today();
  const due = d.choresDue(f);
  const done = d.choreLogsOn(t, f);
  const expiring = d.records(f).filter((r) => d.recordState(r) === 'soon');
  const next = d.chores(f).find((c) => c.next_due > t);
  const sub = due.length ? `${plural(due.length, 'chore')} for today` : ctx.data.chores.length ? 'Nothing left for today' : 'Chores, turns and warranties';
  return `<section class="card c4"><header class="card-head"><div><h2>At home</h2><p class="sub">${sub}</p></div><a class="link" href="#/household">Household</a></header>
    ${due.length || done.length ? `<ul class="tasks">${due.slice(0, 6).map((c) => choreRow(c, ctx, { last: false })).join('')}${done.map((l) => choreDoneRow(l, ctx)).join('')}</ul>${due.length > 6 ? `<a class="link more" href="#/household">${due.length - 6} more</a>` : ''}`
      : next ? `<p class="muted">Next: ${esc(next.title)}, ${esc(fmtRelative(next.next_due))}.</p>` : '<p class="muted">Add a chore, and the app keeps track of whose turn it is.</p>'}
    ${expiring.map((r) => `<button class="hh-alert" data-action="editRecord" data-id="${r.id}">${icon('shield', 16)}<span>${esc(r.title)}</span><small>${recordNote(r)}</small></button>`).join('')}
  </section>`;
}

// Rows for the "Coming up" card: gifts to buy and people to call.
export function peopleAlerts(ctx) {
  const { d } = ctx;
  const people = d.people(ctx.filter);
  const gifts = people.filter(d.giftMissing).map((p) => ({ p, ic: 'gift', n: d.birthday(p).days, text: `${p.name}: no gift yet`, note: inDays(d.birthday(p).days) })).sort((a, b) => a.n - b.n);
  const calls = people.filter((p) => d.talkLate(p)).map((p) => ({ p, ic: 'chat', n: -d.talkLate(p), text: `Say hello to ${p.name}`, note: '' })).sort((a, b) => a.n - b.n);
  return [...gifts, ...calls].slice(0, 3).map((a) => `<button class="hh-alert" data-action="openHref" data-href="#/people/${a.p.id}">${icon(a.ic, 16)}<span>${esc(a.text)}</span><small>${a.note}</small></button>`).join('');
}
