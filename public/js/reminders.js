// The phone side of reminders: permission, and the choices for this device.
import { together, allOfYou } from './who.js';
import { api, esc, toast } from './lib.js';

const KEY = 'year-dashboard-reminders';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const keep = (x) => localStorage.setItem(KEY, JSON.stringify({ ...read(), ...x }));
function deviceId() {
  let { device } = read();
  if (!device) { device = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join(''); keep({ device }); }
  return device;
}
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const isPhone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

// ok, or why not: 'insecure' | 'install' | 'old' | 'denied'
export function canRemind() {
  if (!window.isSecureContext) return 'insecure';
  if (isPhone && !installed()) return 'install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'old';
  return Notification.permission === 'denied' ? 'denied' : 'ok';
}
const WHY = {
  insecure: 'Reminders need the secure address of the app, which starts with <code>https://</code>. This address does not support them.',
  install: 'First put the app on the Home Screen: tap Share, then <b>Add to Home Screen</b>. Open it from there, and come back to this page.',
  old: 'This browser cannot show reminders. On an iPhone you need iOS 16.4 or newer.',
  denied: 'Notifications are blocked. Open the iPhone Settings › Notifications › Year Dashboard, and allow them.',
};

async function subscription(publicKey, make) {
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  const same = sub && btoa(String.fromCharCode(...new Uint8Array(sub.options.applicationServerKey || []))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') === publicKey;
  if (sub && !same) { await sub.unsubscribe(); sub = null; }
  if (!sub && make) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey) });
  return sub;
}
async function send() {
  const { prefs } = read(); // the server knows whose reminders these are: the person who signed in
  const info = await api.push(deviceId());
  const sub = await subscription(info.publicKey, true);
  return api.pushAction('subscribe', { device: deviceId(), prefs, subscription: sub.toJSON() });
}

// A tap on a reminder opens its page.
navigator.serviceWorker?.addEventListener('message', (e) => { if (/^#\/[\w/-]*$/.test(e.data?.go)) location.hash = e.data.go; });

// At each start: the phone may have renewed its address, or the PIN may have changed.
export async function syncReminders() {
  if (!read().on || canRemind() !== 'ok' || Notification.permission !== 'granted') return;
  try { await send(); } catch (e) { console.warn('Reminders:', e.message); }
}

const LEADS = [[0, 'At the time'], [10, '10 minutes before'], [30, '30 minutes before'], [60, '1 hour before'], [120, '2 hours before'], [1440, '1 day before']];
export const EVENT_LEADS = [['', 'As on each phone'], ...LEADS.map(([v, l]) => [String(v), l]), ['-1', 'No reminder']];

export async function drawReminders(el, ctx) {
  const name = esc(ctx.names[ctx.user]);
  const can = canRemind();
  let info;
  try { info = await api.push(deviceId()); } catch (e) { el.innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  if (!el.isConnected) return;
  if (can !== 'ok') { el.innerHTML = `<p class="muted">${WHY[can]}</p>`; return; }
  const on = info.on && Notification.permission === 'granted';
  const p = info.prefs || {};
  const tick = (k, label, extra = '') => `<div class="rm-row"><label class="check"><input type="checkbox" name="${k}" ${p[k] ? 'checked' : ''}><span>${label}</span></label>${extra}</div>`;
  const clock = (k, label) => `<input type="time" name="${k}" value="${esc(p[k])}" aria-label="${label}" required>`;
  el.innerHTML = on ? `<form class="rm-form" data-change="remindPrefs">
      <p class="muted">This device gets the reminders of <b>${name}</b>: your own things${together() ? `, and the things of ${allOfYou()}` : ''}.</p>
      ${tick('events', 'Appointments and tasks with a time', `<select name="lead" aria-label="How long before an appointment">${LEADS.map(([v, l]) => `<option value="${v}" ${v === p.lead ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
      ${tick('meds', 'Medicine and supplements with a time')}
      ${tick('morning', 'Morning summary', clock('morningAt', 'Time of the morning summary'))}
      ${tick('evening', 'Evening: close the day', clock('eveningAt', 'Time of the evening reminder'))}
      ${tick('week', `Sunday: plan the week${together() ? ' together' : ''}`, clock('weekAt', 'Time of the Sunday reminder'))}
      ${tick('soon', 'Birthdays, things that end, open bookings')}
    </form>
    ${info.problem ? `<p class="bk-state bad">The last reminder failed: ${esc(info.problem)}</p>` : ''}
    <div class="row-gap wrap mt-s"><button class="btn" data-action="remindTest">Send a test</button><button class="btn ghost" data-action="remindOff">Turn off here</button></div>`
    : `<p class="muted">Get appointments, a morning summary and an evening nudge as notifications. This device gets the ones for <b>${name}</b>${together() ? `, and the ones for ${allOfYou()}` : ''}.</p>
    <div class="row-gap wrap mt-s"><button class="btn" data-action="remindOn">Turn on reminders</button></div>`;
}
const box = () => document.querySelector('.remind-box');

export const reminderActions = {
  async remindOn(el, ctx) {
    // The question must come straight from the tap, or iOS does not show it.
    const answer = await Notification.requestPermission();
    if (answer !== 'granted') { await drawReminders(box(), ctx); throw new Error('Notifications were not allowed.'); }
    keep({ on: true });
    try { const r = await send(); keep({ prefs: r.prefs }); } catch (e) { keep({ on: false }); throw e; }
    await drawReminders(box(), ctx);
    toast('Reminders are on. Tap “Send a test”.', 'good');
  },
  async remindOff(el, ctx) {
    keep({ on: false });
    const reg = await navigator.serviceWorker.getRegistration();
    await (await reg?.pushManager.getSubscription())?.unsubscribe();
    await api.pushAction('remove', { device: deviceId() });
    await drawReminders(box(), ctx);
    toast('Reminders are off on this device');
  },
  async remindTest(el, ctx) {
    el.disabled = true;
    try { await api.pushAction('test', { device: deviceId() }); toast('Sent. It arrives in a few seconds.', 'good'); } finally { await drawReminders(box(), ctx); }
  },
  async remindPrefs(el) {
    const f = el.closest('form');
    if (!f.reportValidity()) return;
    const prefs = { lead: Number(f.lead.value), morningAt: f.morningAt.value, eveningAt: f.eveningAt.value, weekAt: f.weekAt.value };
    for (const k of ['events', 'meds', 'morning', 'evening', 'soon', 'week']) prefs[k] = f[k].checked;
    keep({ prefs });
    await send();
    toast('Saved');
  },
};
