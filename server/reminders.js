// What to remind one person of, at one moment. No sending here, only the rules.
// Each reminder: { keys, at, until, title, body, url }. It is due from "at", and worthless after "until".
import { derive } from '../public/js/model.js';
import { expandEvents, taskOccursOn, addDays, isoDow, daysBetween, parse, ds, fmtDate, visible } from '../public/js/lib.js';
import { stepsOf } from '../public/js/rules.js';
import { medsOn, isTaken } from '../public/js/daily.js';
import { waiting } from '../public/js/planning.js';
import { together } from '../public/js/who.js';

export const DEFAULT_PREFS = { events: true, meds: true, lead: 60, morning: true, morningAt: '08:00', evening: true, eveningAt: '21:00', soon: true, week: true, weekAt: '18:00' };
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export function cleanPrefs(p = {}) {
  const out = { ...DEFAULT_PREFS };
  for (const k of ['events', 'meds', 'morning', 'evening', 'soon', 'week']) if (typeof p[k] === 'boolean') out[k] = p[k];
  for (const k of ['morningAt', 'eveningAt', 'weekAt']) if (TIME.test(p[k])) out[k] = p[k];
  if (Number.isInteger(p.lead) && p.lead >= 0 && p.lead <= 10080) out.lead = p.lead;
  return out;
}

const MIN = 60000;
const at = (date, time) => { const d = parse(date); const [h, m] = time.split(':').map(Number); d.setHours(h, m, 0, 0); return d.getTime(); };
const some = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export function inWords(ms) {
  const m = Math.round(ms / MIN);
  if (m < 1) return 'now';
  if (m < 60) return `in ${some(m, 'minute')}`;
  if (m < 36 * 60) { const h = Math.floor(m / 60); const r = m % 60; return `in ${some(h, 'hour')}${r >= 5 && h < 4 ? ` ${r} min` : ''}`; }
  return `in ${some(Math.round(m / 1440), 'day')}`;
}

export function reminders(data, owner, chosen, nowMs = Date.now()) {
  const prefs = { ...DEFAULT_PREFS, ...chosen }; // a phone from before a new kind of reminder gets that one too
  const d = derive(data);
  const now = new Date(nowMs);
  const day = ds(now);
  const tomorrow = addDays(day, 1);
  const hidden = new Set(data.settings.hiddenPages || []);
  const out = [];
  const timed = (from, to) => [
    ...expandEvents(d.events(owner).filter((e) => e.start_time), from, to).map((e) => ({ key: `event-${e.id}`, on: e.on, time: e.start_time, title: e.title, place: e.location, lead: e.remind, changed: e.updated_at, url: '#/calendar' })),
    ...(hidden.has('travel') ? [] : data.trip_items.filter((i) => i.date >= from && i.date <= to && i.time && visible(d.trip(i.trip_id) || {}, owner)).map((i) => ({ key: `plan-${i.id}`, on: i.date, time: i.time, title: i.title, place: i.place, changed: i.updated_at, url: `#/travel/${i.trip_id}` }))),
  ].filter((e) => TIME.test(e.time)).sort((a, b) => (a.on + a.time).localeCompare(b.on + b.time));

  if (prefs.events) {
    for (const e of timed(day, addDays(day, 8))) {
      const lead = e.lead ?? prefs.lead;
      if (lead < 0) continue; // "no reminder" on this event
      const start = at(e.on, e.time);
      let due = start - lead * MIN;
      // Added or moved after its reminder time: the person knows about it now, so ring once more shortly before.
      const changed = Date.parse(e.changed || '') || 0;
      if (changed > due) { due = start - 10 * MIN; if (changed > due) continue; }
      const when = e.on === day ? e.time : e.on === tomorrow ? `Tomorrow ${e.time}` : `${fmtDate(e.on)} ${e.time}`;
      out.push({ keys: [`${e.key}|${e.on}|${e.time}`], at: due, until: lead === 0 ? start + 15 * MIN : start, title: e.title, body: [`${when}, ${inWords(start - nowMs)}`, e.place].filter(Boolean).join(' · '), url: e.url });
    }
    for (const t of data.tasks) {
      if (!t.time || !TIME.test(t.time) || !visible(t, owner) || !taskOccursOn(t, day) || d.isDone(t, day)) continue;
      const start = at(day, t.time);
      if ((Date.parse(t.updated_at || '') || 0) > start) continue;
      out.push({ keys: [`task-${t.id}|${day}|${t.time}`], at: start, until: start + 60 * MIN, title: t.title, body: t.minutes ? `Planned for ${t.time}. It takes about ${some(t.minutes, 'minute')}.` : `Planned for ${t.time}.`, url: '#/today' });
    }
  }

  // One reminder per time, with everything that is not ticked yet.
  if (prefs.meds) {
    const byTime = new Map();
    for (const m of medsOn(data, owner, day)) {
      if (!TIME.test(m.time || '') || isTaken(data, m.id, day) || (Date.parse(m.updated_at || '') || 0) > at(day, m.time)) continue;
      byTime.set(m.time, [...(byTime.get(m.time) || []), m]);
    }
    for (const [time, list] of byTime) out.push({ keys: [`meds|${day}|${time}`], at: at(day, time), until: at(day, time) + 180 * MIN, title: `Time to take ${list.length === 1 ? list[0].title : `${list.length} things`}`, body: `${list.map((m) => [m.title, m.dose].filter(Boolean).join(', ')).join('\n')}\nTick it in the daily check.`, url: '#/today' });
  }

  const allDay = (date) => expandEvents(d.events(owner).filter((e) => !e.start_time), date, date, { eachDay: true }).filter((e) => e.on === date);
  const plans = (date) => [...timed(date, date).map((e) => `${e.time} ${e.title}`), ...allDay(date).map((e) => e.title)];
  const short = (list, n = 3) => list.slice(0, n).join(', ') + (list.length > n ? ` and ${list.length - n} more` : '');

  if (prefs.morning) {
    const tasks = d.tasksOn(day, owner).filter((t) => !d.isDone(t, day));
    const chores = hidden.has('household') ? [] : d.choresDue(owner);
    const today = plans(day);
    // The things picked the evening before come first.
    const picks = hidden.has('plan') ? [] : (d.dayPlan(owner, day)?.picks || []).map((k) => (k.startsWith('task-') ? tasks.find((t) => `task-${t.id}` === k) : chores.find((c) => `chore-${c.id}` === k))?.title).filter(Boolean);
    const lines = [today.length && `Today: ${short(today)}.`, picks.length ? `Your plan: ${short(picks)}.` : tasks.length && `${some(tasks.length, 'task')}, first: ${tasks[0].title}.`, !picks.length && chores.length && `${some(chores.length, 'chore')}: ${short(chores.map((c) => c.title), 2)}.`].filter(Boolean);
    const start = at(day, prefs.morningAt);
    out.push({ keys: [`morning|${day}`], at: start, until: start + 300 * MIN, title: `Good morning, ${data.settings.names[owner]}`, body: lines.join('\n') || 'Nothing is planned. Pick one small thing for today.', url: hidden.has('plan') ? '#/today' : '#/plan/morning' });
  }

  if (prefs.evening && !d.dayPlan(owner, day)?.closed) {
    const next = plans(tomorrow);
    const left = [
      [d.tasksOn(day, owner).filter((t) => !d.isDone(t, day)).length, 'task'],
      [hidden.has('household') ? 0 : d.choresDue(owner).length, 'chore'],
      [hidden.has('habits') ? 0 : d.habitsOn(day, owner).filter((h) => !d.habitMet(h, day)).length, 'habit'],
      [hidden.has('routines') ? 0 : d.routinesOn(day, owner).filter((r) => stepsOf(r).length && !d.routineDone(r, day)).length, 'routine'],
    ].filter(([n]) => n).map(([n, w]) => some(n, w));
    const start = at(day, prefs.eveningAt);
    out.push({ keys: [`evening|${day}`], at: start, until: Math.min(start + 180 * MIN, at(tomorrow, '00:00')), title: 'Close the day', body: `${next.length ? `Tomorrow: ${short(next)}.` : 'Tomorrow is free.'}\n${left.length ? `Still open today: ${left.join(', ')}. Do it, move it or let it go.` : 'Everything of today is done.'}`, url: hidden.has('plan') ? '#/today' : '#/plan/evening' });
  }

  // Sunday: every phone rings, until somebody has planned the week.
  if (prefs.week && isoDow(day) === 7 && !hidden.has('plan') && !d.weekPlan(tomorrow)?.planned) {
    const start = at(day, prefs.weekAt);
    const n = waiting(data, d).length;
    out.push({ keys: [`week|${tomorrow}`], at: start, until: Math.min(start + 240 * MIN, at(addDays(day, 1), '00:00')), title: together() ? 'Plan the week together' : 'Plan the week', body: `Take 10 minutes${together() ? ' together' : ''}. ${n ? `${some(n, 'task')} ${n === 1 ? 'waits' : 'wait'} for a day.` : 'No task waits, so it goes fast.'}`, url: '#/plan/week' });
  }

  if (prefs.soon) {
    // Every item has a few steps, for example 30, 7 and 1 days before. Only the nearest step counts,
    // and each step is told once. When the Mac was off on that day, it comes on the next one.
    const found = [];
    const step = (key, date, days, steps, text) => {
      const hit = days < 0 ? null : [...new Set(steps)].filter((s) => days <= s).sort((a, b) => a - b)[0];
      if (hit !== undefined && hit !== null) found.push({ key: `soon-${key}|${date}|${hit}`, days, text });
    };
    const inDays = (n) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
    if (!hidden.has('people')) {
      for (const p of d.people(owner)) {
        const b = d.birthday(p);
        if (b) step(`birthday-${p.id}`, b.on, b.days, d.giftMissing(p) ? [14, 7, 1, 0] : [1, 0], `${p.name} has a birthday ${inDays(b.days)}${b.days > 0 && d.giftMissing(p) ? ' (no gift yet)' : ''}`);
      }
    }
    if (!hidden.has('household')) {
      for (const r of d.records(owner)) {
        if (!r.expires_on) continue;
        const days = daysBetween(day, r.expires_on);
        step(`record-${r.id}`, r.expires_on, days, [r.remind_days ?? 30, 7, 1, 0].filter((s) => s <= Math.max(r.remind_days ?? 30, 0)), `${r.title} ends ${inDays(days)}`);
      }
    }
    if (!hidden.has('travel')) {
      for (const t of d.trips('next', owner)) {
        const days = daysBetween(day, t.start_date);
        const open = d.tripItems(t.id).filter((i) => i.booking === 'todo').length;
        if (open) step(`book-${t.id}`, t.start_date, days, [30, 14, 7, 3, 1], `${some(open, 'booking')} open for ${t.title} (${inDays(days)})`);
        const packing = d.packing(t.id).filter((p) => !p.packed && (p.owner == null || visible(p, owner))).length;
        if (packing) step(`pack-${t.id}`, t.start_date, days, [1], `${some(packing, 'thing')} to pack for ${t.title}`);
      }
    }
    if (found.length) {
      const start = at(day, prefs.morningAt);
      out.push({ keys: found.map((f) => f.key), items: found, at: start, until: Math.max(start + 60 * MIN, at(day, '21:30')), title: 'Coming up', url: '#/today' });
    }
  }
  return out;
}

// The reminders to send now. sent = keys that went out already. since = when this phone was switched on.
export function dueNow(list, { sent = {}, since = 0, now = Date.now() }) {
  const out = [];
  for (const r of list) {
    if (now < r.at || now >= r.until || r.at < since) continue;
    if (r.items) {
      const items = r.items.filter((i) => !sent[i.key]).sort((a, b) => a.days - b.days);
      if (items.length) out.push({ ...r, keys: items.map((i) => i.key), body: items.slice(0, 5).map((i) => i.text).join('\n') + (items.length > 5 ? `\nand ${items.length - 5} more` : '') });
    } else if (!r.keys.some((k) => sent[k])) out.push(r);
  }
  return out;
}
