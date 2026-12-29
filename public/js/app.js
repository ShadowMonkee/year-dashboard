// App shell: loads data, routes between views, and routes clicks to view actions.
import { api, ownerFilter, setMoneyFormat, esc, toast } from './lib.js';
import { derive } from './model.js';
import { PEOPLE, OWNERS, setPeople, isPerson, together } from './who.js';
import { icon } from './icons.js';
import { lookPicks, showLook } from './looks.js';
import { chartTips, hideTip } from './chart-tip.js';
import { openPalette } from './palette.js';
import todayView from './views/today.js';
import goalsView from './views/goals.js';
import calendarView from './views/calendar.js';
import moneyView from './views/money.js';
import habitsView from './views/habits.js';
import checkinView from './views/checkin.js';
import dayView from './views/day.js';
import healthView from './views/health.js';
import journalView from './views/journal.js';
import libraryView from './views/library.js';
import visionView from './views/vision.js';
import mealsView from './views/meals.js';
import notesView from './views/notes.js';
import householdView from './views/household.js';
import bucketView from './views/bucket.js';
import travelView from './views/travel.js';
import peopleView from './views/people.js';
import routinesView from './views/routines.js';
import workoutsView from './views/workouts.js';
import challengesView from './views/challenges.js';
import { quickSpend } from './spend.js';
import { catchThought, captureForm } from './forms.js';
import { mayUse, pagesFor } from './nav.js';
import planView from './views/plan.js';
import { focusPill, whatNow, planDay, closeDay } from './plan.js';
import { syncReminders } from './reminders.js';
import assistantView from './views/assistant.js';
import settingsView, { signOut } from './views/settings.js';

const VIEWS = {
  today: todayView, assistant: assistantView, plan: planView, goals: goalsView, calendar: calendarView, habits: habitsView, journal: journalView,
  checkin: checkinView, day: dayView, health: healthView, money: moneyView, library: libraryView, vision: visionView, meals: mealsView, notes: notesView, household: householdView, bucket: bucketView, travel: travelView, people: peopleView, routines: routinesView, workouts: workoutsView, challenges: challengesView, settings: settingsView,
};
const TABS = ['today', 'plan', 'calendar', 'habits', 'money']; // the first four that are switched on
const pages = () => pagesFor(ctx.data.settings, ctx.user);

const main = document.getElementById('view');
let lastJson = '';
let lastRoute = '';

const ctx = {
  data: null,
  d: null,
  names: null,
  user: null, // who is signed in on this device: a key from who.js
  state: {}, // per-view UI state (selected month, etc.)
  busy: false, // true while something animates and must not be re-rendered by polling
  get filter() { return ownerFilter.get(); },
  defaultOwner() { const f = ownerFilter.get(); return f !== 'all' ? f : together() ? 'us' : ctx.user; },
  // The person a personal widget (journal, sleep) is for.
  person() { const f = ownerFilter.get(); return isPerson(f) ? f : ctx.state.person || ctx.user; },
  shows(page) { return pages().some(([k]) => k === page); },
  async refresh() {
    const data = await api.all();
    apply(data);
    render();
  },
  render: () => render(),
};

// Another person signed in on this device: start with their own view.
function newUser(user) {
  if (ctx.user && ctx.user !== user) { location.reload(); return; }
  ctx.user = user;
  if (localStorage.getItem('year-dashboard-user') === user) return;
  for (const k of ['year-dashboard-focus', 'year-dashboard-now', 'year-dashboard-planner', 'owner']) localStorage.removeItem(k);
  localStorage.setItem('year-dashboard-user', user);
}

function apply(data) {
  lastJson = JSON.stringify(data);
  ctx.data = data;
  ctx.names = data.settings.names;
  setPeople(ctx.names);
  window.look.setOwn(data.settings.looks);
  newUser(data.user);
  ctx.d = derive(data);
  setMoneyFormat(data.settings.numberLocale, data.settings.currency);
}

function route() {
  const name = location.hash.replace(/^#\/?/, '').split('/')[0] || 'today';
  return VIEWS[name] && mayUse(name, ctx.user) ? name : 'today';
}

function renderChrome() {
  const s = ctx.data.settings;
  document.querySelectorAll('.brand-name').forEach((el) => { el.textContent = s.title || 'Year Dashboard'; });
  document.querySelector('.brand-year').textContent = s.year;
  document.title = `${s.title || 'Year Dashboard'} ${s.year}`;
  const current = route();
  const waiting = ctx.d.inbox().length;
  const link = ([k, label, ic]) =>
    `<a href="#/${k}" class="nav-link ${k === current ? 'active' : ''}" ${k === current ? 'aria-current="page"' : ''} title="${label}">${icon(ic, 19)}<span>${label}</span>${k === 'notes' && waiting ? `<em class="nav-count" title="Thoughts to sort">${waiting}</em>` : ''}</a>`;
  const list = pages();
  let group = '';
  document.querySelector('.side-nav').innerHTML = list.map((p) => {
    const head = p[3] !== group ? `<p class="nav-group">${p[3]}</p>` : '';
    group = p[3];
    return head + link(p);
  }).join('');
  const tabs = TABS.map((t) => list.find(([k]) => k === t)).filter(Boolean).slice(0, 4);
  const half = Math.ceil(tabs.length / 2);
  const tabbar = document.querySelector('.tabbar');
  tabbar.style.setProperty('--tabs', tabs.length + 2);
  tabbar.innerHTML = tabs.slice(0, half).map(link).join('')
    + `<button class="nav-link tab-catch" data-global="capture" aria-label="Catch a thought"><i>${icon('plus', 20)}</i></button>`
    + tabs.slice(half).map(link).join('')
    + `<button class="nav-link ${tabs.some(([k]) => k === current) ? '' : 'active'}" data-global="more">${icon('menu', 19)}<span>More</span></button>`;
  const talk = document.querySelector('.top-chat');
  talk.hidden = !list.some(([k]) => k === 'assistant');
  talk.classList.toggle('on', current === 'assistant');
  if (!talk.firstChild) talk.innerHTML = icon('chat', 21);
  document.querySelector('.side-user').innerHTML = userLine();
  document.querySelector('.side-looks').innerHTML = lookPicks();
  document.querySelector('.side-add').innerHTML = `${icon('plus', 18)}<span>Add</span>`;
  if (!document.querySelector('.catch-bar .ic')) document.querySelector('.catch-bar').insertAdjacentHTML('afterbegin', icon('sparkle', 16));
  if (!document.querySelector('.side-search .ic')) document.querySelector('.side-search').insertAdjacentHTML('afterbegin', icon('search', 17));
  const f = ownerFilter.get();
  const opts = [['all', 'Everyone'], ...OWNERS.map((k) => [k, ctx.names[k]])];
  const box = document.querySelector('.owner-switch');
  box.hidden = !together();
  box.classList.toggle('many', PEOPLE.length > 2); // on a phone the names then become one list
  box.innerHTML = (PEOPLE.length > 2 ? `<select name="ownerFilter" aria-label="Show items for">${opts.map(([k, label]) => `<option value="${k}" ${f === k ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select>` : '') + opts.map(([k, label]) =>
    `<label class="seg-opt ${k !== 'all' ? 'dot-' + k : ''}"><input type="radio" name="ownerFilter" value="${k}" ${f === k ? 'checked' : ''}><span>${esc(label)}</span></label>`).join('');
}

function render() {
  if (!ctx.data) return;
  renderChrome();
  const name = route();
  const view = VIEWS[name];
  const path = `${name}/${location.hash.split('/')[2] || ''}`; // a trip or a person has its own page
  const entering = path !== lastRoute;
  lastRoute = path;
  const y = window.scrollY;
  try {
    main.innerHTML = view.render(ctx);
  } catch (e) {
    console.error(e);
    main.innerHTML = `<div class="empty"><h3>Something broke on this page</h3><p>${esc(e.message)}</p></div>`;
  }
  main.dataset.view = name;
  // Entry animation only when the page changes, not on every data refresh.
  main.classList.remove('enter');
  if (entering) { void main.offsetWidth; main.classList.add('enter'); }
  view.mount?.(main, ctx);
  if (!entering) window.scrollTo(0, y);
}

const userLine = () => `<i class="us-dot own-${ctx.user}">${esc([...ctx.names[ctx.user]][0] || '')}</i><span>${esc(ctx.names[ctx.user])}</span><button class="link" data-global="switch">${together() ? 'Switch' : 'Sign out'}</button>`;

// The plus on the phone: a thought, or money spent (only for the person with the Money page).
function plusSheet() {
  captureForm(ctx);
  if (!ctx.shows('money')) return;
  const dlg = [...document.querySelectorAll('dialog.modal')].pop();
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'plus-spend';
  b.innerHTML = `${icon('wallet', 20)}<span>Log spending</span>${icon('chevR', 16)}`;
  b.onclick = () => { dlg.querySelector('[data-close]').click(); quickSpend(ctx); };
  const text = dlg.querySelector('textarea');
  text.addEventListener('input', () => { b.hidden = !!text.value.trim(); }); // so a typed thought cannot get lost
  dlg.querySelector('.modal-head').after(b);
}

function moreSheet() {
  document.querySelector('dialog.sheet')?.remove();
  const dlg = document.createElement('dialog');
  dlg.className = 'sheet';
  dlg.innerHTML = `<div class="sheet-box"><div class="sheet-grab"></div><nav class="sheet-nav">${pages().map(([k, label, ic]) =>
    `<a href="#/${k}" class="sheet-link ${k === route() ? 'active' : ''}">${icon(ic, 22)}<span>${label}</span></a>`).join('')}</nav>
    <div class="side-user">${userLine()}</div>${lookPicks()}
    <button class="btn wide" data-close>${icon('search', 16)} Search or add…</button></div>`;
  document.body.appendChild(dlg);
  const close = () => { dlg.close(); dlg.remove(); };
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg || e.target.closest('a')) close();
    if (e.target.closest('[data-close]')) { close(); openPalette(ctx, pages()); }
  });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  dlg.showModal();
}

// One click handler for the whole app. Elements use data-action="name".
document.addEventListener('click', async (e) => {
  const g = e.target.closest('[data-global]');
  if (g) {
    e.preventDefault();
    if (g.dataset.global === 'palette') openPalette(ctx, pages());
    if (g.dataset.global === 'palette-add') openPalette(ctx, pages(), { addOnly: true });
    if (g.dataset.global === 'capture') plusSheet();
    if (g.dataset.global === 'more') moreSheet();
    if (g.dataset.global === 'look') { window.look.choose(g.dataset.look); showLook(); }
    if (g.dataset.global === 'switch') { document.querySelector('dialog.sheet')?.remove(); try { await signOut(ctx); } catch (err) { toast(err.message, 'bad'); } }
    return;
  }
  const el = e.target.closest('[data-action]');
  if (!el || el.closest('dialog')) return;
  const a = e.target.closest('a[href]');
  if (a && a !== el && el.contains(a)) return; // a link inside a clickable card stays a link
  const view = VIEWS[route()];
  const fn = view.actions?.[el.dataset.action];
  if (!fn) return;
  e.preventDefault();
  try { await fn(el, ctx, e); } catch (err) { console.error(err); toast(err.message, 'bad'); }
});
document.addEventListener('change', async (e) => {
  if (e.target.name === 'ownerFilter') { ownerFilter.set(e.target.value); render(); return; }
  const el = e.target.closest('[data-change]');
  if (!el || el.closest('dialog')) return;
  const fn = VIEWS[route()].actions?.[el.dataset.change];
  if (!fn) return;
  try { await fn(el, ctx, e); } catch (err) { console.error(err); toast(err.message, 'bad'); }
});
document.addEventListener('submit', async (e) => {
  const form = e.target;
  if (form.closest('dialog')) return;
  if (form.matches('.catch-bar')) {
    e.preventDefault();
    const input = form.querySelector('input');
    const text = input.value;
    input.value = '';
    try { await catchThought(ctx, text); } catch (err) { input.value = text; toast(err.message, 'bad'); }
    return;
  }
  const fn = VIEWS[route()].actions?.[form.dataset.submit];
  if (!fn) return;
  e.preventDefault();
  try { await fn(form, ctx, e); } catch (err) { console.error(err); toast(err.message, 'bad'); }
});
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (!document.querySelector('dialog[open]')) openPalette(ctx, pages());
  }
});

// The iPhone keyboard covers the page instead of making it smaller. Windows then sit on top of the keyboard.
const vv = window.visualViewport;
function keyboard() {
  const covered = Math.round(window.innerHeight - vv.height - vv.offsetTop);
  const open = vv.scale === 1 && window.innerHeight - vv.height > 120;
  const root = document.documentElement;
  root.classList.toggle('kb', open);
  root.style.setProperty('--kb', open ? `${Math.max(0, covered)}px` : '0px');
  root.style.setProperty('--room', open ? `${Math.round(vv.height)}px` : '100dvh');
}
if (vv && matchMedia('(pointer: coarse)').matches) {
  vv.addEventListener('scroll', keyboard);
  vv.addEventListener('resize', () => {
    keyboard();
    const el = document.activeElement;
    if (document.documentElement.classList.contains('kb') && el?.closest?.('dialog')) el.scrollIntoView({ block: 'nearest' });
  });
}

chartTips();
// A new page starts with the signed-in person and today. Otherwise the next tap could be saved for the wrong person or day.
function freshPage() {
  if (ctx.state.keepOnce) { ctx.state.keepOnce = false; return; }
  ctx.state.person = null;
  ctx.state.journalDate = null;
}
window.addEventListener('hashchange', () => { hideTip(); freshPage(); render(); window.scrollTo(0, 0); });

// Keep all devices in sync: refetch when the tab comes back, and every 20 s.
async function poll() {
  if (ctx.busy || document.hidden || document.querySelector('dialog[open]') || document.activeElement?.matches('input:not(.catch-input), textarea, select')) return;
  try {
    const data = await api.all();
    if (JSON.stringify(data) !== lastJson) { apply(data); render(); }
  } catch { /* server offline: ignore */ }
}
document.addEventListener('visibilitychange', poll);
setInterval(poll, 20000);

// Re-render after midnight so "today" moves on.
let day = new Date().toDateString();
setInterval(() => { if (new Date().toDateString() !== day) { day = new Date().toDateString(); render(); } }, 60000);

// A backup that fails in silence is no backup.
async function checkBackups() {
  try {
    const { backups, problem } = await api.backups();
    const old = !backups.length || Date.now() - new Date(backups[0].at) > 3 * 86400000;
    if (problem || old) toast('The automatic backup does not work. Look in Settings › Backup.', 'bad');
  } catch { /* the next load checks again */ }
}

(async () => {
  try {
    apply(await api.all());
    render();
    focusPill(ctx);
    checkBackups();
    syncReminders();
  } catch (e) {
    console.error(e);
    main.innerHTML = `<div class="empty"><h3>Cannot reach the dashboard server</h3><p>Check that the Mac is awake and on the same Wi-Fi, then reload this page. If that does not help, run <code>npm run restart</code> on the Mac.</p></div>`;
  }
})();
