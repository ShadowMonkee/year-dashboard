// Settings: names, year, money format, life areas, backup and restore.
import { KEYS, PEOPLE, OWNERS, together, allOfYou } from '../who.js';
import { esc, api, toast, confirmBox, openForm, fmtDate, ds } from '../lib.js';
import { drawReminders, reminderActions, syncReminders } from '../reminders.js';
import { NAV, FIXED, ONLY, mayUse } from '../nav.js';
import { lookPicks } from '../looks.js';
import { lookMaker, MOST_LOOKS } from '../look-maker.js';

const showDevices = (root, n) => { const el = root.querySelector('.auth-devices'); if (el) el.textContent = `${n} device${n === 1 ? ' is' : 's are'} signed in.`; };

const KIND = { daily: 'daily copy', manual: 'made by hand', 'before-restore': 'before a restore' };
const when = (iso) => { const d = new Date(iso); return `${fmtDate(ds(d))}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function showBackups(root, { backups, problem }) {
  const el = root.querySelector('.bk-state');
  if (!el) return;
  el.classList.toggle('bad', !!problem || !backups.length);
  el.textContent = problem ? `The last backup failed: ${problem.message}` : backups.length ? `Last copy: ${when(backups[0].at)}. Copies kept: ${backups.length}.` : 'There is no copy yet.';
}

const FILE = (names) => ({ 'SOUL.md': [together() ? 'For everyone' : 'Its character', 'Who it is and how it decides'], ...Object.fromEntries(PEOPLE.map((k) => [`${k}.md`, [`Only for ${names[k]}`, `How it talks to ${names[k]}`]])), 'MEMORY.md': ['What it remembers', 'Facts about you, one per line'] });
let files = [];
async function drawFiles(root, ctx, loaded) {
  const el = root.querySelector('.as-files');
  try { files = loaded || await api.assistantFiles(); } catch (e) { el.innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  const label = FILE(ctx.names);
  el.innerHTML = files.map((f) => `<div class="as-file"><span><b>${esc(label[f.name][0])}</b><small>${esc(label[f.name][1])}</small></span>${f.changed && f.name !== 'MEMORY.md' ? `<button class="link" data-action="resetFile" data-name="${f.name}">Back to the original</button>` : ''}<button class="btn small" data-action="editFile" data-name="${f.name}">Edit</button></div>`).join('');
}

async function drawLink(root, ctx) {
  const el = root.querySelector('.as-link');
  let now;
  try { now = (await api.assistant()).ai; } catch (e) { el.innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  el.innerHTML = now ? `<div class="as-file"><span><b>${esc(now.name)}</b><small>${esc(now.model)}, ${now.local ? 'at home' : 'online'}</small></span><button class="btn small ghost" data-action="aiOff">Disconnect</button><a class="btn small" href="#/assistant/connect">Change</a></div>
    ${!now.local && mayUse('money', ctx.user) ? `<label class="check"><input type="checkbox" data-change="aiMoney" ${now.money ? 'checked' : ''}><span>${esc(now.name)} may see the Money page</span></label>` : ''}
    <a class="btn small" href="#/assistant/character">Change its character</a>`
    : '<p class="muted">No AI is connected yet.</p><a class="btn" href="#/assistant/connect">Connect to an AI</a>';
}

export async function signOut(ctx) {
  if (!(await confirmBox(`Sign out ${ctx.names[ctx.user]} on this device? ${together() ? 'The next person chooses their name and types the PIN.' : 'To come back, type the PIN.'} Reminders on this device stop until then.`, 'Sign out'))) return;
  await api.auth('logout');
  location.reload();
}

export default {
  render(ctx) {
    const s = ctx.data.settings;
    return `<header class="page-head"><div><h1>Settings</h1></div></header>
    <div class="bento settings-grid">
      <section class="card c12">
        <h2>Look</h2>
        ${lookPicks(true)}
        <div class="own-looks">${(s.looks || []).map((x) => `<button class="btn" data-action="editLook" data-id="${esc(x.id)}">Change ${esc(x.name)}</button>`).join('')}
          ${(s.looks || []).length < MOST_LOOKS ? '<button class="btn" data-action="editLook">Make your own look</button>' : ''}
          <p class="muted">Each device keeps its own look. ${together() ? `The looks you make, up to ${MOST_LOOKS}, are there for everyone.` : `You can make up to ${MOST_LOOKS} looks.`}</p></div>
      </section>
      <section class="card c7">
        <h2>Basics</h2>
        <form class="form-grid settings-form">
          <div class="field"><label for="s_title">Dashboard name</label><input id="s_title" name="title" value="${esc(s.title)}"></div>
          <div class="field"><label for="s_year">Planning year</label><input id="s_year" name="year" type="number" value="${s.year}"></div>
          ${PEOPLE.map((k, i) => `<div class="field"><label for="s_${k}">${together() ? `Name of person ${i + 1}` : 'Your name'}</label><input id="s_${k}" name="${k}" value="${esc(s.names[k])}" maxlength="40"></div>`).join('')}
          ${together() ? `<div class="field"><label for="s_us">Name for shared items</label><input id="s_us" name="us" value="${esc(s.names.us)}" maxlength="40"></div>` : ''}
          ${PEOPLE.length < KEYS.length ? `<div class="field full add-user"><button type="button" class="btn" data-action="addUser">Add a user</button><small>A partner, a child, a roommate. Up to ${KEYS.length} people can use this dashboard.</small></div>` : ''}
          <div class="field"><label for="s_cur">Currency code</label><input id="s_cur" name="currency" value="${esc(s.currency)}" maxlength="3"></div>
          <div class="field"><label for="s_loc">Number format</label><select id="s_loc" name="numberLocale">
            ${[['de-DE', '1.234,56 €'], ['en-IE', '€1,234.56'], ['fr-FR', '1 234,56 €'], ['en-US', '$1,234.56 style'], ['ro-RO', '1.234,56 lei style']].map(([v, l]) => `<option value="${v}" ${s.numberLocale === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select></div>
          <div class="field"><label for="s_sleep">Sleep goal (hours)</label><input id="s_sleep" name="sleepGoal" type="number" step="0.5" min="4" max="12" value="${esc(s.sleepGoal ?? 8)}"></div>
          <div class="field"><label for="s_read">Books to read this year</label><input id="s_read" name="readingGoal" type="number" step="1" min="1" max="365" value="${esc(s.readingGoal ?? 12)}"></div>
          <div class="field full"><label for="s_areas">Life areas (one per line, used for goals and check-ins)</label>
            <textarea id="s_areas" name="areas" rows="8">${esc(s.areas.map((a) => a.label).join('\n'))}</textarea>
            <small>Renaming keeps old scores only if the order stays the same.</small></div>
          <div class="field full"><label for="s_staples">Always in the cupboard (one per line)</label>
            <textarea id="s_staples" name="staples" rows="4">${esc((s.staples || []).join('\n'))}</textarea>
            <small>The cupboard check never asks about these.</small></div>
          <fieldset class="field full page-picks"><legend>Pages in the menu</legend>
            ${NAV.filter(([k]) => !FIXED.includes(k) && mayUse(k, ctx.user)).map(([k, label]) => `<label class="check"><input type="checkbox" name="page" value="${k}" ${(s.hiddenPages || []).includes(k) ? '' : 'checked'}><span>${label}</span></label>`).join('')}
            <small>Clear a box to hide the page${together() ? ` for ${allOfYou()}` : ''}. Its data stays.</small></fieldset>
        </form>
        <div class="modal-actions"><span class="grow"></span><button class="btn primary" data-action="saveSettings">Save settings</button></div>
      </section>

      <section class="card c5">
        <h2>Assistant</h2>
        <div class="as-link"><p class="muted">Loading…</p></div>
        <p class="muted">These texts tell the assistant who it is and how it talks to ${together() ? 'each of you' : 'you'}. A change works from the next message on. No text can switch off the tap to confirm.</p>
        <div class="as-files"><p class="muted">Loading…</p></div>
        <h2 class="mt">Reminders</h2>
        <div class="remind-box"><p class="muted">Loading…</p></div>
        <div class="rm-row rm-awake"><label class="check"><input type="checkbox" data-change="keepAwake" ${s.keepAwake ? 'checked' : ''}><span>Keep the Mac awake while it is plugged in</span></label></div>
        <p class="muted">A sleeping Mac cannot send reminders. The lid must stay open. One switch is enough for all phones.</p>
        <h2 class="mt">PIN</h2>
        <p class="muted">You are signed in as <b>${esc(ctx.names[ctx.user])}</b>. ${together() ? 'Everybody uses the same PIN.' : ''} <span class="auth-devices"></span></p>
        <div class="row-gap wrap">
          <button class="btn" data-action="changePassword">Change PIN</button>
          <button class="btn ghost" data-action="signOutOthers">Sign out other devices</button>
          <button class="btn ghost" data-action="signOut">${together() ? 'Switch user or sign out' : 'Sign out'}</button>
        </div>
        <p class="muted mt-s">Phone calendars use a secret link instead of the PIN. <button class="link" data-action="newFeed">Make a new link</button> if the old one got into the wrong hands.</p>
        <h2 class="mt">Backup</h2>
        <p class="muted">The app saves a copy of everything once a day, pictures too. It keeps the last 30 days, and one copy per month for a year.</p>
        <p class="bk-state" role="status"></p>
        <div class="row-gap wrap">
          <button class="btn" data-action="backupNow">Back up now</button>
          <button class="btn ghost" data-action="goBack">Go back to a copy</button>
        </div>
        ${mayUse('money', ctx.user) ? `<p class="muted mt-s">These copies are on the same Mac. Download one to your phone now and then, in case the Mac breaks or gets lost. The download has no pictures.</p>
        <div class="row-gap wrap">
          <a class="btn ghost" href="/api/export" download>Download a copy</a>
          <label class="btn ghost file-btn">Restore from a file<input type="file" accept="application/json" data-change="restore" hidden></label>
        </div>` : ''}
        <h2 class="mt">Open on your phones</h2>
        <p class="muted">Use the secure address of the Mac, which starts with <code>https://</code>. It works at home and away, while Tailscale is on and the Mac is awake. In Safari, tap Share › Add to Home Screen. To see the address, run <code>tailscale serve status</code> on the Mac.</p>
        <p class="muted">This address: <code>${esc(location.origin)}</code></p>
        <h2 class="mt">For other programs</h2>
        <p class="muted">Everything here is available through a simple API. The full description is at <a class="link" href="/api/schema" target="_blank">/api/schema</a>. A program needs its own key: run <code>npm run api-key</code> on the Mac.</p>
      </section>
    </div>`;
  },
  mount(root, ctx) {
    drawFiles(root, ctx);
    drawLink(root, ctx);
    drawReminders(root.querySelector('.remind-box'), ctx);
    api.backups().then((s) => showBackups(root, s)).catch(() => {});
    api.authStatus().then((s) => showDevices(root, s.devices)).catch(() => {});
  },
  actions: {
    ...reminderActions,
    editLook: (el, ctx) => lookMaker(ctx, ctx.data.settings.looks?.find((x) => x.id === el.dataset.id)),
    editFile(el, ctx) {
      const { name } = el.dataset;
      const root = el.closest('.settings-grid');
      openForm({
        title: FILE(ctx.names)[name][0],
        fields: [{ name: 'text', label: FILE(ctx.names)[name][1], type: 'textarea', rows: 16, full: true, hint: name === 'MEMORY.md' ? 'Say "remember that ..." in the chat, or write here.' : '{name} becomes the name of the person, and {everyone} the names of all.' }],
        values: { text: files.find((f) => f.name === name).text },
        onSubmit: async (v) => { drawFiles(root, ctx, await api.saveAssistantFile(name, `${v.text}\n`)); toast('Saved', 'good'); },
      });
    },
    async aiOff(el, ctx) {
      const root = el.closest('.settings-grid');
      if (!(await confirmBox('Disconnect the assistant? The app forgets the key. The character and what it remembers stay.', 'Disconnect'))) return;
      await api.assistantDo('ai-off');
      drawLink(root, ctx);
    },
    async aiMoney(el) {
      try { await api.assistantDo('ai-money', { on: el.checked }); } catch (e) { el.checked = !el.checked; throw e; }
      toast(el.checked ? 'It can see the Money page now' : 'It cannot see the Money page any more');
    },
    async resetFile(el, ctx) {
      const root = el.closest('.settings-grid');
      if (!(await confirmBox('Throw away your changes to this text and use the original again?', 'Use the original'))) return;
      drawFiles(root, ctx, await api.resetAssistantFile(el.dataset.name));
    },
    async keepAwake(el, ctx) {
      await api.saveSettings({ keepAwake: el.checked });
      await ctx.refresh();
      toast(ctx.data.settings.keepAwake ? 'The Mac stays awake while it is plugged in' : 'The Mac can sleep again');
    },
    async backupNow(el) {
      const s = await api.backupNow();
      showBackups(el.closest('section'), s);
      toast('Backup saved', 'good');
    },
    async goBack(el, ctx) {
      const { backups } = await api.backups();
      if (!backups.length) throw new Error('There are no copies yet.');
      openForm({
        title: 'Go back to a copy',
        submitLabel: 'Go back',
        fields: [{ name: 'name', label: 'Which copy?', type: 'select', full: true, options: backups.map((b) => [b.name, `${when(b.at)} · ${KIND[b.kind]}`]), hint: `This replaces all data, for ${allOfYou()}. The app saves the data of now first, so you can undo it here.` }],
        onSubmit: async (v) => {
          await api.restoreBackup(v.name);
          await ctx.refresh();
          toast('Done. The data from before is in the list too.', 'good');
        },
      });
    },
    changePassword(el, ctx) {
      openForm({
        title: 'Change PIN',
        submitLabel: 'Change it',
        fields: [
          { name: 'current', label: 'PIN now', type: 'password', required: true, full: true },
          { name: 'password', label: 'New PIN', type: 'password', required: true, full: true, hint: 'Letters, numbers or both, for example 6 characters.' },
          { name: 'again', label: 'New PIN again', type: 'password', required: true, full: true },
        ],
        onSubmit: async (v) => {
          if (v.password !== v.again) throw new Error('The two new PINs are not the same.');
          await api.auth('change', { current: v.current, password: v.password });
          syncReminders(); // this device has a new sign-in
          ctx.render();
          toast('PIN changed. Other devices must sign in again.', 'good');
        },
      });
    },
    async signOutOthers(el) {
      if (!(await confirmBox('Sign out every device except this one?', 'Sign out'))) return;
      const s = await api.auth('logout-others');
      showDevices(el.closest('section'), s.devices);
      toast('Only this device is signed in', 'good');
    },
    addUser(el, ctx) {
      const key = KEYS.find((k) => !ctx.names[k]);
      openForm({
        title: 'Add a user',
        submitLabel: 'Add',
        fields: [{ name: 'name', label: 'Name', required: true, full: true, hint: 'This person chooses the name at sign-in, and types the same PIN. ' + (ONLY.money ? 'They see everything except the Money page.' : 'They see everything.') + ' A user cannot be removed later.' }],
        onSubmit: async (v) => { await api.saveSettings({ names: { [key]: v.name } }); await ctx.refresh(); toast(`${v.name} can sign in now`, 'good'); },
      });
    },
    signOut: (el, ctx) => signOut(ctx),
    async newFeed() {
      if (!(await confirmBox('Make a new calendar link? Phones that use the old link stop getting updates until you subscribe again.', 'Make a new link'))) return;
      await api.auth('new-feed');
      toast('Done. Copy the new link on the Calendar page.', 'good');
    },
    async saveSettings(el, ctx) {
      const f = document.querySelector('.settings-form');
      const old = ctx.data.settings.areas;
      const labels = f.areas.value.split('\n').map((x) => x.trim()).filter(Boolean);
      if (labels.length < 3) throw new Error('Keep at least 3 life areas.');
      const used = new Set();
      const areas = labels.map((label, i) => {
        let key = old[i]?.key || label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `area${i}`;
        while (used.has(key)) key += '-x';
        used.add(key);
        return { key, label };
      });
      const year = Number(f.year.value);
      if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new Error('Year must be a 4-digit year.');
      const currency = f.currency.value.trim().toUpperCase();
      try { new Intl.NumberFormat(f.numberLocale.value, { style: 'currency', currency }); } catch { throw new Error('Currency must be a 3-letter code like EUR.'); }
      await api.saveSettings({
        title: f.title.value.trim() || 'Year Dashboard',
        year,
        names: Object.fromEntries(OWNERS.filter((k) => f[k]).map((k) => [k, f[k].value.trim()])),
        currency,
        numberLocale: f.numberLocale.value,
        sleepGoal: Math.min(12, Math.max(4, Number(f.sleepGoal.value) || 8)),
        readingGoal: Math.max(1, Math.round(Number(f.readingGoal.value) || 12)),
        areas,
        staples: f.staples.value.split('\n').map((x) => x.trim()).filter(Boolean),
        hiddenPages: [...f.querySelectorAll('[name=page]:not(:checked)')].map((i) => i.value).concat((ctx.data.settings.hiddenPages || []).filter((k) => !mayUse(k, ctx.user))), // keep what this person cannot see
      });
      await ctx.refresh();
      toast('Settings saved');
    },
    async restore(el, ctx) {
      const file = el.files[0];
      if (!file) return;
      let data;
      try { data = JSON.parse(await file.text()); } catch { el.value = ''; throw new Error('That file is not a valid backup.'); }
      if (!(await confirmBox('Replace ALL current data with this file? The app saves the current data first, so you can go back.', 'Replace data'))) { el.value = ''; return; }
      await api.importAll(data);
      await ctx.refresh();
      toast('Backup restored');
    },
  },
};
