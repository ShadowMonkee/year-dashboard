// Shared helpers: API calls, dates, recurrence, formatting, owner filter, forms.
import { PEOPLE, OWNERS, together } from './who.js';
import { icon } from './icons.js';

// ---------- API ----------
async function call(method, url, body) {
  const r = await fetch(url, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401) { location.reload(); return new Promise(() => {}); } // signed out: the server now shows the sign-in page
  if (!r.ok) {
    const err = await r.json().catch(() => ({ error: r.statusText }));
    throw new Error(err.error || 'Request failed');
  }
  return r.status === 204 ? null : r.json();
}
export const api = {
  all: () => call('GET', '/api/all'),
  create: (t, b) => call('POST', `/api/${t}`, b),
  update: (t, id, b) => call('PATCH', `/api/${t}/${id}`, b),
  remove: (t, id) => call('DELETE', `/api/${t}/${id}`),
  saveSettings: (b) => call('PUT', '/api/settings', b),
  toggleTask: (task_id, date) => call('POST', '/api/task_completions/toggle', { task_id, date }),
  setHabit: (habit_id, date, value) => call('POST', '/api/habit_logs/set', { habit_id, date, value }),
  importAll: (data) => call('POST', '/api/import', data),
  taskStep: (b) => call('POST', '/api/tasks/step', b),
  push: (device) => call('GET', `/api/push?device=${encodeURIComponent(device)}`),
  pushAction: (action, b) => call('POST', `/api/push/${action}`, b),
  backups: () => call('GET', '/api/backups'),
  backupNow: () => call('POST', '/api/backups/now', {}),
  restoreBackup: (name) => call('POST', '/api/backups/restore', { name }),
  assistant: () => call('GET', '/api/assistant'),
  ai: () => call('GET', '/api/assistant/ai'),
  assistantCharacter: () => call('GET', '/api/assistant/character'),
  assistantDo: (action, b = {}) => call('POST', `/api/assistant/${action}`, b),
  assistantFiles: () => call('GET', '/api/assistant/files'),
  saveAssistantFile: (name, text) => call('PUT', '/api/assistant/files', { name, text }),
  resetAssistantFile: (name) => call('POST', '/api/assistant/files', { name }),
  upsert: (t, b) => call('POST', `/api/${t}/upsert`, b),
  addGrocery: (b) => call('POST', '/api/grocery_items/add', b),
  clearBought: () => call('POST', '/api/grocery_items/clear'),
  decideIngredients: (b) => call('POST', '/api/meal_checks/decide', b),
  choreDone: (b) => call('POST', '/api/chores/done', b),
  choreUndo: (log_id) => call('POST', '/api/chores/undo', { log_id }),
  checkStep: (b) => call('POST', '/api/routines/check', b),
  startWorkout: (b) => call('POST', '/api/workouts/start', b),
  finishWorkout: (workout_id) => call('POST', '/api/workouts/finish', { workout_id }),
  renameExercise: (from, to) => call('POST', '/api/workouts/rename', { from, to }),
  authStatus: () => call('GET', '/api/auth/status'),
  auth: (action, b = {}) => call('POST', `/api/auth/${action}`, b),
  upload: (data) => call('POST', '/api/uploads', { data }),
};

// ---------- Escaping ----------
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Dates (local, as YYYY-MM-DD strings) ----------
const pad = (n) => String(n).padStart(2, '0');
export const ds = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const today = () => ds(new Date());
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ds(d); };
export const addMonths = (s, n) => { const d = parse(s); d.setDate(1); d.setMonth(d.getMonth() + n); return ds(d); };
export const isoDow = (s) => ((parse(s).getDay() + 6) % 7) + 1; // 1=Mon..7=Sun
export const weekStart = (s) => addDays(s, 1 - isoDow(s));
export const monthStart = (s) => s.slice(0, 8) + '01';
export const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
export const daysInMonth = (s) => { const d = parse(s); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); };

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const fmtDate = (s) => (s ? `${s.slice(8, 10)}.${s.slice(5, 7)}.${s.slice(0, 4)}` : '');
export const fmtShort = (s) => { const d = parse(s); return `${DOW[isoDow(s) - 1]} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`; };
export const fmtMonth = (s) => { const d = parse(s); return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
export function fmtRelative(s) {
  const n = daysBetween(today(), s);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  if (n > 1 && n < 7) return DOW[isoDow(s) - 1];
  return fmtShort(s);
}

// ---------- Money ----------
let moneyFmt = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
let moneyFmt0 = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
export function setMoneyFormat(locale, currency) {
  try {
    moneyFmt = new Intl.NumberFormat(locale, { style: 'currency', currency });
    moneyFmt0 = new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 });
  } catch { /* keep previous */ }
}
export const money = (n) => moneyFmt.format(n || 0);
export const money0 = (n) => moneyFmt0.format(Math.round(n || 0));
export const pct = (x) => `${Math.round(Math.max(0, Math.min(1, x || 0)) * 100)}%`;
export const clamp01 = (x) => Math.max(0, Math.min(1, x || 0));

// ---------- Recurrence ----------
// Task occurs on date?  recurrence = {freq, days}
export function taskOccursOn(t, date) {
  const r = t.recurrence || { freq: 'none' };
  const start = t.due_date || (t.created_at || '').slice(0, 10) || '0000-01-01';
  if (r.freq === 'none') return t.due_date === date;
  if (date < start) return false;
  if (t.end_date && date > t.end_date) return false;
  const dow = isoDow(date);
  switch (r.freq) {
    case 'daily': return true;
    case 'weekdays': return dow <= 5;
    case 'weekly': return (r.days && r.days.length ? r.days : [isoDow(start)]).includes(dow);
    case 'monthly': {
      const want = Number(start.slice(8, 10));
      const dim = daysInMonth(date);
      return Number(date.slice(8, 10)) === Math.min(want, dim);
    }
    default: return false;
  }
}
export const isRecurring = (t) => t.recurrence && t.recurrence.freq && t.recurrence.freq !== 'none';
export const occurrenceKey = (t, date) => (isRecurring(t) ? date : t.due_date || 'once');

export function describeRecurrence(t) {
  const r = t.recurrence || {};
  switch (r.freq) {
    case 'daily': return 'Every day';
    case 'weekdays': return 'Weekdays';
    case 'weekly': return (r.days || []).length === 7 ? 'Every day' : (r.days || []).map((d) => DOW[d - 1]).join(' · ') || 'Weekly';
    case 'monthly': return `Monthly on the ${Number((t.due_date || '').slice(8, 10)) || 1}.`;
    default: return t.due_date ? fmtDate(t.due_date) : 'Anytime';
  }
}

// Expand events into occurrences between from and to (inclusive).
// An event with an end_date gives one occurrence, on its first day. With eachDay it gives one for every day.
export function expandEvents(events, from, to, { eachDay = false } = {}) {
  const out = [];
  for (const e of events) {
    const rec = e.recurrence || 'none';
    const end = e.until && e.until < to ? e.until : to;
    if (rec === 'none') {
      const last = eachDay && e.end_date > e.date ? e.end_date : e.date;
      for (let day = e.date < from && last > e.date ? from : e.date; day <= last && day <= to; day = addDays(day, 1)) if (day >= from) out.push({ ...e, on: day });
      continue;
    }
    if (e.date > end) continue;
    if (rec === 'daily' || rec === 'weekly') {
      const step = rec === 'daily' ? 1 : 7;
      let d = e.date;
      if (d < from) {
        const skip = Math.ceil(daysBetween(d, from) / step) * step;
        d = addDays(d, skip);
      }
      for (; d <= end; d = addDays(d, step)) out.push({ ...e, on: d });
    } else {
      const start = parse(e.date);
      const months = rec === 'monthly' ? 1 : 12;
      for (let i = 0; i < 2000; i++) {
        const y = start.getFullYear();
        const m = start.getMonth() + i * months;
        const dim = new Date(y, m + 1, 0).getDate();
        const d = ds(new Date(y, m, Math.min(start.getDate(), dim)));
        if (d > end) break;
        if (d >= from) out.push({ ...e, on: d, ...(e.born ? { title: `${e.name} turns ${Number(d.slice(0, 4)) - e.born}` } : {}) });
      }
    }
  }
  return out.sort((a, b) => (a.on + (a.start_time || '')).localeCompare(b.on + (b.start_time || '')));
}

// ---------- Owners ----------
export const ownerFilter = {
  get: () => { const v = localStorage.getItem('owner'); return together() && OWNERS.includes(v) ? v : 'all'; },
  set: (v) => localStorage.setItem('owner', v),
};
// "Me" sees my items plus shared ones. "Us" sees shared only.
export function visible(item, filter = ownerFilter.get()) {
  if (filter === 'all') return true;
  if (filter === 'us') return item.owner === 'us';
  return item.owner === filter || item.owner === 'us';
}
// The name behind a thing. With one person it says nothing, so it stays away.
export function chip(owner, names) {
  if (!together()) return '';
  return `<span class="chip chip-${esc(owner)}">${esc(names?.[owner] || owner)}</span>`;
}

// Buttons with the names of the people, for pages that show one person at a time. Nothing to choose with one person.
export function whoSeg(name, who, names, { change = 'setPerson', cls = '', label = '' } = {}) {
  if (!together()) return '';
  return `<div class="seg ${cls}" ${label ? `role="radiogroup" aria-label="${label}"` : ''}>${PEOPLE.map((o) => `<label class="seg-opt dot-${o}"><input type="radio" name="${name}" value="${o}" ${change ? `data-change="${change}"` : ''} ${who === o ? 'checked' : ''}><span>${esc(names[o])}</span></label>`).join('')}</div>`;
}

// ---------- Toast ----------
// action = { label, run }: one button, for example Undo. The message then stays longer.
export function toast(msg, kind = '', action = null) {
  document.querySelectorAll('.toast').forEach((x) => x.remove()); // one message at a time
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  const hide = () => { el.classList.remove('in'); setTimeout(() => el.remove(), 300); };
  if (action) {
    const b = document.createElement('button');
    b.textContent = action.label;
    b.onclick = () => { hide(); Promise.resolve(action.run()).catch((e) => toast(e.message, 'bad')); };
    el.classList.add('has-act');
    el.append(b);
  }
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));
  setTimeout(hide, action ? 7000 : 2600);
}

// ---------- Windows ----------
// On a phone, a cursor in a field opens the keyboard over half the window.
// So on touch screens the window itself gets the focus. The keyboard opens when the user taps a field.
export function showWindow(dlg, field) {
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch) { dlg.tabIndex = -1; dlg.autofocus = true; }
  dlg.showModal();
  (touch ? dlg : field)?.focus();
}

// ---------- Confirm ----------
export function confirmBox(message, okLabel = 'Delete') {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'modal modal-sm';
    dlg.innerHTML = `<form method="dialog"><p class="confirm-text">${esc(message)}</p>
      <div class="modal-actions"><button value="no" class="btn ghost">Cancel</button><button value="yes" class="btn ${/^(delete|clear|throw|replace)/i.test(okLabel) ? 'danger' : 'primary'}">${esc(okLabel)}</button></div></form>`;
    document.body.appendChild(dlg);
    dlg.addEventListener('close', () => { resolve(dlg.returnValue === 'yes'); dlg.remove(); });
    dlg.showModal();
  });
}

// ---------- Choose ----------
// options: [[value, label, explanation]]. Resolves to the chosen value, or null.
export function choose(title, options) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'modal modal-sm';
    dlg.innerHTML = `<form method="dialog"><header class="modal-head"><h2>${esc(title)}</h2><button value="" class="icon-btn" aria-label="Close">${icon('close', 18)}</button></header>
      <div class="choices">${options.map(([v, label, text]) => `<button value="${esc(v)}" class="choice"><b>${esc(label)}</b><small>${esc(text)}</small></button>`).join('')}</div></form>`;
    document.body.appendChild(dlg);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(''); });
    dlg.addEventListener('close', () => { resolve(dlg.returnValue || null); dlg.remove(); });
    dlg.showModal();
    dlg.querySelector('.choice')?.focus();
  });
}

// ---------- Forms ----------
// Our own suggestion list under a text box. The browser's <datalist> popup cannot be styled.
function suggestList(input, items) {
  const list = input.parentElement.querySelector('.suggest-list');
  let shown = [];
  let at = -1;
  const hide = () => { list.hidden = true; at = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const show = () => {
    const q = input.value.trim().toLowerCase();
    shown = items.filter((x) => x.toLowerCase().includes(q));
    if (!shown.length || (shown.length === 1 && shown[0].toLowerCase() === q)) return hide();
    at = -1;
    input.removeAttribute('aria-activedescendant');
    list.innerHTML = shown.map((x, i) => `<li role="option" id="${list.id}_${i}" data-i="${i}" aria-selected="false">${esc(x)}</li>`).join('');
    list.hidden = false;
    list.scrollTop = 0;
    input.setAttribute('aria-expanded', 'true');
  };
  const mark = (i) => {
    at = (i + shown.length) % shown.length;
    [...list.children].forEach((li, n) => li.setAttribute('aria-selected', String(n === at)));
    list.children[at].scrollIntoView({ block: 'nearest' });
    input.setAttribute('aria-activedescendant', list.children[at].id);
  };
  const pick = (i) => {
    input.value = shown[i];
    input.dispatchEvent(new Event('input', { bubbles: true })); // lets the form fill the other fields
    hide();
  };
  input.addEventListener('input', show);
  input.addEventListener('click', show);
  input.addEventListener('blur', hide);
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.hidden) show();
      if (!list.hidden) mark(e.key === 'ArrowDown' ? at + 1 : at < 0 ? shown.length - 1 : at - 1);
    } else if (e.key === 'Enter' && !list.hidden && at >= 0) { e.preventDefault(); pick(at); }
    else if (e.key === 'Escape' && !list.hidden) { e.preventDefault(); e.stopPropagation(); hide(); }
  });
  list.addEventListener('mousedown', (e) => e.preventDefault()); // keeps the cursor in the box
  list.addEventListener('click', (e) => { const li = e.target.closest('[data-i]'); if (li) pick(Number(li.dataset.i)); });
}

// fields: [{name, label, type, options:[[value,label]], required, placeholder, step, min, max, hint, show:(vals)=>bool, full, rows, suggest:[text]}]
// onInput(vals, set, changedName) runs while typing. set(name, value) fills another field.
// types: text, textarea, number, date, time, select, owner, days, checkbox, money
export function openForm({ title, fields, values = {}, submitLabel = 'Save', onSubmit, onDelete, onInput, names }) {
  // One person: nothing asks whose it is.
  const alone = together() ? [] : fields.filter((f) => f.type === 'owner').map((f) => f.name);
  fields = fields.filter((f) => !alone.includes(f.name));
  const dlg = document.createElement('dialog');
  dlg.className = 'modal';
  // On a phone, two short fields next to each other share one row, for example "Starts" and "Ends".
  const kind = (f) => (f && !f.show && !f.full ? { time: 'time', date: 'date', number: 'number', money: 'number' }[f.type] : null);
  const pair = (a, b, c) => kind(a) && (kind(a) === kind(b) || (kind(a) === 'date' && kind(b) === 'time' && kind(c) !== 'time'));
  const half = new Set();
  for (let i = 0; i < fields.length - 1; i++) if (pair(fields[i], fields[i + 1], fields[i + 2])) { half.add(fields[i].name).add(fields[i + 1].name); i++; }
  const field = (f) => {
    const v = values[f.name] ?? f.default ?? '';
    const id = `f_${f.name}`;
    const req = f.required ? 'required' : '';
    let input;
    switch (f.type) {
      case 'textarea':
        input = `<textarea id="${id}" name="${f.name}" rows="${f.rows || 3}" placeholder="${esc(f.placeholder || '')}" ${req}>${esc(v)}</textarea>`; break;
      case 'select':
        input = `<select id="${id}" name="${f.name}" ${req}>${f.options.map(([val, lab]) => `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(lab)}</option>`).join('')}</select>`; break;
      case 'owner':
        input = `<div class="seg ${OWNERS.length > 4 ? 'many' : ''}" role="radiogroup">${OWNERS.map((o) => `<label class="seg-opt"><input type="radio" name="${f.name}" value="${o}" ${(v || 'us') === o ? 'checked' : ''}><span>${esc(names?.[o] || o)}</span></label>`).join('')}</div>`; break;
      case 'days': {
        const sel = Array.isArray(v) && v.length ? v : [];
        input = `<div class="seg days">${DOW.map((d, i) => `<label class="seg-opt"><input type="checkbox" name="${f.name}" value="${i + 1}" ${sel.includes(i + 1) ? 'checked' : ''}><span>${d.slice(0, 2)}</span></label>`).join('')}</div>`; break;
      }
      case 'checkbox':
        input = `<label class="check"><input type="checkbox" id="${id}" name="${f.name}" ${v ? 'checked' : ''}><span>${esc(f.checkLabel || '')}</span></label>`; break;
      case 'file':
        input = `<input id="${id}" name="${f.name}" type="file" accept="${esc(f.accept || 'image/*')}">`; break;
      case 'money':
        input = `<input id="${id}" name="${f.name}" type="number" inputmode="decimal" step="0.01" value="${esc(v)}" placeholder="${esc(f.placeholder || '0,00')}" ${req}>`; break;
      default:
        input = `<input id="${id}" name="${f.name}" type="${f.type || 'text'}" value="${esc(v)}" placeholder="${esc(f.placeholder || '')}" ${f.step ? `step="${f.step}"` : ''} ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} ${req} ${f.type === 'number' ? 'inputmode="decimal"' : ''} ${f.suggest ? `role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}_list" autocomplete="off"` : ''}>`;
        if (f.suggest) input = `<div class="suggest">${input}<ul class="suggest-list" id="${id}_list" role="listbox" aria-label="${esc(f.label)}" hidden></ul></div>`;
    }
    // An iPhone shows nothing in an empty date or time field, so the words come from us.
    if (f.type === 'date' || f.type === 'time') input = `<div class="dt">${input}<span aria-hidden="true">${f.type === 'date' ? 'Choose a date' : 'Choose a time'}</span></div>`;
    return `<div class="field ${f.full ? 'full' : ''} ${half.has(f.name) ? 'half' : ''}" data-field="${f.name}"><label for="${id}">${esc(f.label)}</label>${input}${f.hint ? `<small>${esc(f.hint)}</small>` : ''}</div>`;
  };
  dlg.innerHTML = `<form class="form" novalidate>
    <header class="modal-head"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close aria-label="Close">${icon('close', 18)}</button></header>
    <div class="form-grid">${fields.map(field).join('')}</div>
    <p class="form-error" role="alert"></p>
    <footer class="modal-actions">
      ${onDelete ? '<button type="button" class="btn ghost danger-text" data-delete>Delete</button>' : ''}
      <span class="grow"></span>
      <button type="button" class="btn ghost" data-close>Cancel</button>
      <button type="submit" class="btn primary">${esc(submitLabel)}</button>
    </footer></form>`;
  document.body.appendChild(dlg);
  const form = dlg.querySelector('form');

  const read = () => {
    const out = Object.fromEntries(alone.map((name) => [name, values.id ? values[name] : 'me']));
    for (const f of fields) {
      if (f.type === 'days') out[f.name] = [...form.querySelectorAll(`input[name="${f.name}"]:checked`)].map((i) => Number(i.value));
      else if (f.type === 'checkbox') out[f.name] = form.querySelector(`[name="${f.name}"]`).checked;
      else if (f.type === 'file') out[f.name] = form.querySelector(`[name="${f.name}"]`).files[0] || null;
      else if (f.type === 'owner') out[f.name] = form.querySelector(`input[name="${f.name}"]:checked`)?.value || 'us';
      else {
        const typed = form.querySelector(`[name="${f.name}"]`).value;
        const raw = f.type === 'password' ? typed : typed.trim();
        out[f.name] = (f.type === 'number' || f.type === 'money') ? (raw === '' ? null : Number(raw.replace(',', '.'))) : raw;
      }
    }
    return out;
  };
  const sync = () => {
    const vals = read();
    form.querySelectorAll('.dt').forEach((el) => el.classList.toggle('is-empty', !el.querySelector('input').value));
    for (const f of fields) {
      if (!f.show) continue;
      form.querySelector(`[data-field="${f.name}"]`).hidden = !f.show(vals);
    }
  };
  if (onInput) form.addEventListener('input', (e) => onInput(read(), (name, value) => { form.querySelector(`[name="${name}"]`).value = value; }, e.target.name));
  form.addEventListener('input', sync);
  form.addEventListener('change', sync);
  sync();
  for (const f of fields) if (f.suggest) suggestList(form.querySelector(`[name="${f.name}"]`), f.suggest);

  const close = () => { dlg.close(); dlg.remove(); };
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  dlg.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  dlg.querySelector('[data-delete]')?.addEventListener('click', async () => {
    if (!(await confirmBox('Delete this? This cannot be undone.'))) return;
    try { await onDelete(); close(); } catch (err) { toast(err.message, 'bad'); }
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const vals = read();
    const missing = fields.find((f) => f.required && (!f.show || f.show(vals)) && (vals[f.name] === '' || vals[f.name] == null));
    const errEl = form.querySelector('.form-error');
    if (missing) { errEl.textContent = `${missing.label} is required.`; form.querySelector(`[name="${missing.name}"]`)?.focus(); return; }
    const btn = form.querySelector('[type=submit]');
    btn.disabled = true;
    try { await onSubmit(vals); close(); } catch (err) { errEl.textContent = err.message; btn.disabled = false; }
  });
  showWindow(dlg, form.querySelector('input:not([type=radio]):not([type=checkbox]), textarea, select'));
}

// ---------- Small visual pieces ----------
export function bar(frac, cls = '') {
  return `<div class="bar ${cls}"><span style="width:${(clamp01(frac) * 100).toFixed(1)}%"></span></div>`;
}
export function ring(frac, size = 84, stroke = 8, label = '') {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c * (1 - clamp01(frac));
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-label="${esc(label || pct(frac))}">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="currentColor" stroke-opacity=".18" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round"
      stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    <text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" class="ring-label">${esc(label || pct(frac))}</text></svg>`;
}
// Shrink a picture in the browser before upload, so phones do not send 5 MB photos.
export async function shrinkImage(file, max = 1000) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not read that picture')); i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.84);
  } finally { URL.revokeObjectURL(url); }
}
// Text with clickable web links. Escapes everything else.
export const linkify = (text) => String(text ?? '').split(/(https?:\/\/[^\s<>"]+)/).map((part, i) =>
  (i % 2 ? `<a class="link" href="${esc(part)}" target="_blank" rel="noopener noreferrer">${esc(part.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40))}</a>` : esc(part))).join('');
export const isWebLink = (s) => /^https?:\/\//i.test(s || '');
export function empty(title, text, actionHtml = '') {
  return `<div class="empty"><h3>${esc(title)}</h3><p>${esc(text)}</p>${actionHtml}</div>`;
}
