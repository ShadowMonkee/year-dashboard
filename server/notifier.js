// Knows the phones, looks every 30 seconds for due reminders and sends them.
// data/push.json holds the keys and the phones. It is private to this Mac and never part of a backup.
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { makeKeys, sendPush, validSubscription } from './push.js';
import { reminders, dueNow, cleanPrefs } from './reminders.js';
import { HttpError } from './db.js';
import { PEOPLE, isPerson } from '../public/js/who.js';

const DAY = 86400000;

export function makeNotifier({ file, repo, alive, fetcher = fetch, clock = Date.now }) {
  let state;
  try { state = JSON.parse(readFileSync(file, 'utf8')); } catch (e) {
    if (e.code !== 'ENOENT') throw new Error(`${file} is damaged. Delete it, then switch reminders on again on each phone. (${e.message})`);
    state = null;
  }
  for (const d of Object.values(state?.devices || {})) if (d.owner === 'wife') d.owner = 'p2'; // the key of the second person before who.js
  function save() {
    mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(state, null, 1), { mode: 0o600 });
    renameSync(tmp, file);
  }
  const ready = () => { if (!state) { state = { keys: makeKeys(), devices: {} }; save(); } return state; };

  async function deliver(id, message, ttl) {
    const dev = state.devices[id];
    const { endpoint } = dev.sub;
    try {
      const r = await sendPush(dev.sub, message, state.keys, { ttl, fetcher });
      if (state.devices[id]?.sub.endpoint !== endpoint) return r.ok; // switched off or renewed while we were sending
      if (r.gone) { delete state.devices[id]; save(); return false; }
      dev.problem = r.ok ? null : `The push service answered ${r.status} ${r.reason}`.trim();
      if (r.ok) dev.last = clock(); else console.error('Reminder failed:', dev.problem);
      return r.ok;
    } catch (e) {
      dev.problem = 'The Mac could not reach the internet.';
      dev.retry = clock() + 60000; // no internet: do not try every time
      console.error('Reminder failed:', e.message);
      return false;
    }
  }

  let running = false;
  async function tick() {
    if (running || !state || !Object.keys(state.devices).length) return 0;
    running = true;
    let count = 0;
    try {
      const now = clock();
      const data = repo.all();
      for (const [id, dev] of Object.entries(state.devices)) {
        // A signed-out phone gets nothing. Its entry stays for a week, so signing in again does not repeat old reminders.
        if (!alive(dev.session)) {
          if (!dev.dead) { dev.dead = now; save(); } else if (now - dev.dead > 7 * DAY) { delete state.devices[id]; save(); }
          continue;
        }
        if (dev.retry > now) continue;
        for (const r of dueNow(reminders(data, dev.owner, dev.prefs, now), { sent: dev.sent, since: dev.since, now })) {
          if (!(await deliver(id, { title: r.title, body: r.body, url: r.url, tag: r.keys[0] }, (r.until - now) / 1000))) break;
          for (const k of r.keys) dev.sent[k] = now;
          count++;
          save(); // after each one, so a restart does not repeat it
        }
        for (const [k, t] of Object.entries(dev.sent)) if (now - t > (k.startsWith('soon-') ? 400 : 14) * DAY) delete dev.sent[k];
      }
    } catch (e) { console.error('Reminders:', e); } finally { running = false; }
    return count;
  }

  const show = (id) => { const d = state?.devices[id]; return d && !d.dead ? { on: true, owner: d.owner, prefs: cleanPrefs(d.prefs), last: d.last || null, problem: d.problem || null } : { on: false }; };
  const known = (id) => { if (!Object.hasOwn(state?.devices || {}, String(id))) throw new HttpError(404, 'Reminders are off on this device.'); return state.devices[id]; };
  return {
    tick,
    info: (id) => ({ publicKey: ready().keys.publicKey, ...show(id), devices: Object.values(state.devices).filter((d) => !d.dead).length }),
    subscribe({ device, owner, prefs, subscription }, session) {
      if (!/^[a-z0-9-]{8,64}$/i.test(device || '')) throw new HttpError(400, 'device must be an id of 8 to 64 letters');
      if (!isPerson(owner)) throw new HttpError(400, `owner must be one of: ${PEOPLE.join(', ')}`);
      if (!validSubscription(subscription || {})) throw new HttpError(400, 'This is not a subscription of a known push service.');
      ready();
      const old = Object.hasOwn(state.devices, device) ? state.devices[device] : null;
      if (!old && Object.keys(state.devices).length >= 40) throw new HttpError(409, 'There are 40 devices already.');
      const sub = { endpoint: subscription.endpoint, keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth } };
      // The same phone under an older id would ring twice.
      for (const [id, d] of Object.entries(state.devices)) if (id !== device && d.sub.endpoint === sub.endpoint) delete state.devices[id];
      const same = old && old.owner === owner;
      state.devices[device] = { sub, session, owner, prefs: cleanPrefs(prefs), since: same && !old.dead ? old.since : clock(), sent: same ? old.sent : {}, last: old?.last };
      save();
      return show(device);
    },
    remove(device) { known(device); delete state.devices[device]; save(); return { on: false }; },
    async test(device) {
      known(device);
      const ok = await deliver(device, { title: 'It works', body: 'Reminders from Year Dashboard arrive on this phone.', url: '#/settings', tag: 'test' }, 300);
      if (!ok) throw new HttpError(502, state.devices[device]?.problem || 'This phone no longer accepts messages. Switch reminders on again.');
      return show(device);
    },
  };
}
