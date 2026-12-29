// Year Dashboard: a private dashboard for one person, a couple, a family or a shared home.
// Zero dependencies: Node's built-in http server and SQLite.
// Start: npm start   (or: node server.js)
import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, statSync, truncateSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import os from 'node:os';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, makeRepo, TABLES, MONEY_TABLES, MONEY_SETTINGS, OWNERS, HttpError } from './server/db.js';
import { buildIcs } from './server/ics.js';
import { makeAuth } from './server/auth.js';
import { makeBackups } from './server/backup.js';
import { makeNotifier } from './server/notifier.js';
import { makeAssistant } from './server/assistant.js';
import { loginPage } from './server/login-page.js';
import { occasions } from './public/js/occasions.js';
import { mayUse, ONLY } from './public/js/nav.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 4330;
const HOST = process.env.HOST || '0.0.0.0';
const DB_FILE = process.env.DB_FILE || path.join(ROOT, 'data', 'dashboard.db');

const UPLOADS = path.join(path.dirname(DB_FILE), 'uploads');
const db = openDb(DB_FILE);
const repo = makeRepo(db);
const assistant = makeAssistant({ dir: path.join(path.dirname(DB_FILE), 'assistant'), repo });
// One copy of everything: the tables, the settings and the texts of the assistant.
const everything = { all: () => ({ ...repo.all(), assistant: assistant.exportFiles() }), importAll(data) { repo.importAll(data); assistant.importFiles(data.assistant); } };
const backups = makeBackups({ dir: path.join(path.dirname(DB_FILE), 'backups', 'auto'), uploads: UPLOADS, repo: everything });
const auth = makeAuth(path.join(path.dirname(DB_FILE), 'auth.json'));
const notifier = makeNotifier({ file: path.join(path.dirname(DB_FILE), 'push.json'), repo, alive: auth.alive });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};

function send(res, status, body, headers = {}) {
  if (body === undefined || body === null) {
    res.writeHead(status, headers);
    return res.end();
  }
  const isText = typeof body === 'string' || Buffer.isBuffer(body);
  res.writeHead(status, { 'Content-Type': isText ? 'text/plain; charset=utf-8' : 'application/json', 'Cache-Control': 'no-store', ...headers });
  res.end(isText ? body : JSON.stringify(body));
}

async function readBody(req, max = 10 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > max) throw new HttpError(413, 'Body too large');
    chunks.push(c);
  }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new HttpError(400, 'Body must be JSON'); }
}

function schemaDoc() {
  return {
    about: 'Year Dashboard API. Every request needs a sign-in cookie, or the header "Authorization: Bearer <key>" with a key from "npm run api-key". All dates are YYYY-MM-DD in local time. Owners: ' + OWNERS.join(', ') + ' (us = everyone together). The names are in settings.names.',
    endpoints: [
      'GET    /api/all                       everything in one response (settings + every table)',
      'GET    /api/schema                    this document',
      'GET    /api/{table}?col=value         list rows, optional equality filters',
      'GET    /api/{table}/{id}              one row',
      'POST   /api/{table}                   create; body = object, or array of objects for bulk',
      'PATCH  /api/{table}/{id}              update the given fields',
      'DELETE /api/{table}/{id}              delete (children are cleaned up)',
      'POST   /api/task_completions/toggle   body {task_id, date} marks a task occurrence done/undone',
      'POST   /api/habit_logs/set            body {habit_id, date, value} sets a habit value for a day',
      'POST   /api/{table}/upsert            create or update by the table\'s unique columns (journal_entries, sleep_logs, body_logs, medicine_logs). A list saves all rows or none',
      'POST   /api/grocery_items/add        body {title: "2 l milk", note} or an array; joins amounts of the same item',
      'POST   /api/grocery_items/clear      takes bought items off the list',
      'POST   /api/meal_checks/decide       body {title, qty, note, meal_ids, status: have|added} or an array; answers the cupboard check',
      'POST   /api/chores/done             body {chore_id, date, owner?, due?} logs a chore, moves next_due and the turn; send due to avoid counting twice',
      'POST   /api/chores/undo             body {log_id} takes back the last time a chore was done',
      'POST   /api/tasks/step              body {task_id, date, step, done} ticks or unticks one small step by its title',
      'POST   /api/routines/check          body {routine_id, date, step, done} ticks or unticks one step by its title',
      'POST   /api/workouts/start          body {owner: one person, date, plan_id} or {owner, date, title}; fills in the weights of last time',
      'POST   /api/workouts/finish         body {workout_id} closes a workout and drops the sets that were not done',
      'POST   /api/workouts/rename         body {from, to} renames an exercise everywhere',
      'POST   /api/uploads                   body {data: "data:image/jpeg;base64,..."} saves an image, returns {url}',
      'GET    /api/settings | PUT /api/settings',
      'GET    /api/export | POST /api/import (replaces all data, and saves the old data as a backup first)',
      'GET    /api/push | POST /api/push/subscribe|remove|test   reminders of one signed-in device; not for API keys',
      'GET    /api/assistant | POST /api/assistant/open|say|steps|confirm|dismiss|undo|clear   the chat of one signed-in person; not for API keys',
      'GET    /api/backups                   list of the automatic backups, and the last problem',
      'POST   /api/backups/now               makes a backup',
      'POST   /api/backups/restore           body {name} replaces all data with that backup, and saves the old data first',
      'GET    /calendar.ics                  calendar feed (calendar apps use ?key=... instead of a cookie)',
    ],
    tables: TABLES,
  };
}

// The Money page can belong to one person. Then the other person gets none of its data, and cannot change it.
const seesMoney = (req) => req.who?.kind !== 'cookie' || mayUse('money', req.who.user);
const noMoneySettings = (all) => Object.fromEntries(Object.entries(all || {}).filter(([k]) => !MONEY_SETTINGS.includes(k)));
function withoutMoney(data) {
  const settings = noMoneySettings(data.settings);
  return { ...data, ...Object.fromEntries(MONEY_TABLES.map((t) => [t, []])), goals: data.goals.filter((g) => g.kind !== 'fund'), settings };
}
const onlyFor = () => new HttpError(403, `Only ${repo.settings().names[[ONLY.money].flat()[0]]} can do this while the Money page is private.`);

async function handleApi(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean).slice(1); // drop "api"
  const [name, id] = parts;
  const m = req.method;

  if (name === 'all' && m === 'GET') return send(res, 200, { ...(seesMoney(req) ? repo.all() : withoutMoney(repo.all())), user: req.who?.user || null }); // user = who is signed in here
  if (name === 'schema' && m === 'GET') return send(res, 200, schemaDoc());
  // A file without the money would delete the money when it is restored. So the file stays complete, and with the person who sees all of it.
  if ((name === 'export' || name === 'import' || MONEY_TABLES.includes(name)) && !seesMoney(req)) throw onlyFor();
  if (name === 'export' && m === 'GET') {
    const stamp = new Date().toISOString().slice(0, 10);
    return send(res, 200, everything.all(), { 'Content-Disposition': `attachment; filename="year-dashboard-backup-${stamp}.json"` });
  }
  if (name === 'import' && m === 'POST') {
    const data = await readBody(req);
    if (!data || typeof data !== 'object' || !Object.keys(TABLES).some((t) => Array.isArray(data[t]))) throw new HttpError(400, 'This file is not a backup of Year Dashboard.');
    const saved = backups.beforeRestore();
    everything.importAll(data);
    return send(res, 200, { ok: true, saved });
  }
  if (name === 'assistant') {
    // Each person sees only their own chat. An API key has no hands to tap with, so it cannot confirm anything here.
    if (req.who?.kind !== 'cookie') throw new HttpError(403, 'Only a signed-in person can use the assistant.');
    const { user } = req.who;
    if (id === 'files') {
      if (m === 'GET') return send(res, 200, assistant.files());
      const b = await readBody(req, 100_000);
      if (m === 'PUT') return send(res, 200, assistant.saveFile(b.name, b.text));
      if (m === 'POST') return send(res, 200, assistant.resetFile(b.name));
    }
    if (!id && m === 'GET') return send(res, 200, assistant.status(user));
    if (id === 'ai' && m === 'GET') return send(res, 200, await assistant.ai.state());
    if (id === 'character' && m === 'GET') return send(res, 200, assistant.character(user));
    if (m === 'POST') {
      const b = await readBody(req, ['character', 'try'].includes(id) ? 100_000 : 16384);
      if (id === 'ai-find') return send(res, 200, await assistant.ai.find(b));
      if (id === 'ai-connect') { if (b.money && !seesMoney(req)) throw onlyFor(); return send(res, 200, await assistant.connect(b)); }
      if (id === 'ai-wake') { await assistant.ai.wake(); return send(res, 200, await assistant.ai.state()); }
      if (id === 'ai-pull') return send(res, 200, assistant.ai.pull(b.model));
      if (id === 'ai-stop') { assistant.ai.stopPull(); return send(res, 200, { ok: true }); }
      if (id === 'ai-money') { if (!seesMoney(req)) throw onlyFor(); return send(res, 200, assistant.ai.setMoney(b.on)); }
      if (id === 'ai-off') { assistant.disconnect(); return send(res, 200, assistant.status(user)); }
      if (id === 'draft') return send(res, 200, assistant.draft(b));
      if (id === 'character') { assistant.saveCharacter(user, b); return send(res, 200, assistant.status(user)); }
      if (id === 'try') return send(res, 200, await assistant.tryOut(user, b));
      if (id === 'open') return send(res, 200, await assistant.open(user));
      if (id === 'say') return send(res, 200, await assistant.say(user, b.text));
      if (id === 'steps') return send(res, 200, await assistant.steps(user, b.message));
      if (id === 'confirm') return send(res, 200, assistant.confirm(user, b.cards));
      if (id === 'dismiss') return send(res, 200, assistant.dismiss(user, b.cards));
      if (id === 'undo') return send(res, 200, assistant.undo(user, b.card));
      if (id === 'clear') return send(res, 200, assistant.clear(user));
    }
    throw new HttpError(404, 'Not found');
  }
  if (name === 'push') {
    if (req.who?.kind !== 'cookie') throw new HttpError(403, 'Only a signed-in device can manage reminders.');
    if (m === 'GET') return send(res, 200, notifier.info(url.searchParams.get('device')));
    if (m === 'POST') {
      const b = await readBody(req, 8192);
      if (id === 'subscribe') return send(res, 200, notifier.subscribe({ ...b, owner: req.who.user }, req.who.id));
      if (id === 'remove') return send(res, 200, notifier.remove(b.device));
      if (id === 'test') return send(res, 200, await notifier.test(b.device));
    }
    throw new HttpError(404, 'Not found');
  }
  if (name === 'backups') {
    if (!id && m === 'GET') return send(res, 200, backups.status());
    if (id === 'now' && m === 'POST') { backups.now(); return send(res, 201, backups.status()); }
    if (id === 'restore' && m === 'POST') { const b = await readBody(req); return send(res, 200, { ok: true, saved: backups.restore(b.name) }); }
  }
  if (name === 'settings') {
    const clean = (all) => (seesMoney(req) ? all : noMoneySettings(all));
    if (m === 'GET') return send(res, 200, clean(repo.settings()));
    if (m === 'PUT') { const s = repo.saveSettings(seesMoney(req) ? await readBody(req) : clean(await readBody(req))); keepAwake(); return send(res, 200, clean(s)); }
  }
  if (name === 'task_completions' && id === 'toggle' && m === 'POST') {
    const b = await readBody(req);
    return send(res, 200, repo.toggleTask(b.task_id, b.date));
  }
  if (name === 'habit_logs' && id === 'set' && m === 'POST') {
    const b = await readBody(req);
    return send(res, 200, repo.setHabit(b.habit_id, b.date, b.value));
  }

  // Both accept one object or an array of objects.
  const each = (b, fn) => repo.transaction(() => (Array.isArray(b) ? b.map(fn) : fn(b)));
  if (name === 'grocery_items' && id === 'add' && m === 'POST') return send(res, 201, each(await readBody(req), repo.addGrocery));
  if (name === 'grocery_items' && id === 'clear' && m === 'POST') return send(res, 200, { cleared: repo.clearBought() });
  if (name === 'meal_checks' && id === 'decide' && m === 'POST') {
    const out = each(await readBody(req), repo.decideIngredient);
    return send(res, 200, { items: [out].flat().filter(Boolean) });
  }

  if (name === 'chores' && id === 'done' && m === 'POST') { const b = await readBody(req); return send(res, 200, repo.transaction(() => repo.doneChore(b))); }
  if (name === 'chores' && id === 'undo' && m === 'POST') { const b = await readBody(req); return send(res, 200, repo.transaction(() => repo.undoChore(b))); }

  const act = { 'tasks/step': repo.taskStep, 'routines/check': repo.checkStep, 'workouts/start': repo.startWorkout, 'workouts/finish': repo.finishWorkout, 'workouts/rename': repo.renameExercise }[`${name}/${id}`];
  if (act && m === 'POST') { const b = await readBody(req); return send(res, 200, repo.transaction(() => act(b))); }

  if (name === 'uploads' && m === 'POST') {
    const b = await readBody(req);
    const match = /^data:image\/(jpeg|png|webp|gif);base64,(.+)$/.exec(b.data || '');
    if (!match) throw new HttpError(400, 'data must be a base64 image data URL (jpeg, png, webp or gif)');
    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
    const file = `${Date.now().toString(36)}-${randomBytes(4).toString('hex')}.${ext}`;
    await mkdir(UPLOADS, { recursive: true });
    await writeFile(path.join(UPLOADS, file), Buffer.from(match[2], 'base64'));
    return send(res, 201, { url: `/uploads/${file}` });
  }
  if (TABLES[name] && id === 'upsert' && m === 'POST') return send(res, 200, each(await readBody(req), (b) => repo.upsert(name, b)));

  // Goals that follow a savings fund belong to the money too.
  if (name === 'goals' && !seesMoney(req)) {
    if (id && repo.get('goals', id).kind === 'fund') throw onlyFor();
    if (!id && m === 'GET') return send(res, 200, repo.list(name, Object.fromEntries(url.searchParams)).filter((g) => g.kind !== 'fund'));
  }
  if (!TABLES[name]) throw new HttpError(404, `Unknown endpoint: ${url.pathname}`);

  if (!id) {
    if (m === 'GET') return send(res, 200, repo.list(name, Object.fromEntries(url.searchParams)));
    if (m === 'POST') {
      const b = await readBody(req);
      return send(res, 201, Array.isArray(b) ? b.map((row) => repo.create(name, row)) : repo.create(name, b));
    }
  } else {
    if (m === 'GET') return send(res, 200, repo.get(name, id));
    if (m === 'PATCH' || m === 'PUT') return send(res, 200, repo.update(name, id, await readBody(req)));
    if (m === 'DELETE') { repo.remove(name, id); return send(res, 204); }
  }
  throw new HttpError(405, 'Method not allowed');
}

async function serveStatic(res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.startsWith('/uploads/')) {
    const file = path.normalize(path.join(UPLOADS, rel.slice('/uploads/'.length)));
    if (!file.startsWith(UPLOADS + path.sep)) throw new HttpError(403, 'Forbidden');
    try {
      const data = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'private, max-age=31536000, immutable' });
      return res.end(data);
    } catch { throw new HttpError(404, 'Not found'); }
  }
  if (rel === '/' || !path.extname(rel)) rel = '/index.html';
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) throw new HttpError(403, 'Forbidden');
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch {
    throw new HttpError(404, 'Not found');
  }
}

// ---------- The lock ----------
const isLoopback = (ip = '') => ip === '::1' || ip.replace(/^::ffff:/, '').startsWith('127.');
// The first password can only be set in a browser on this Mac, at localhost.
const isThisMac = (req) => isLoopback(req.socket.remoteAddress) && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || '');
// A browser sends Origin with every change. It must be this app, not another website.
function checkOrigin(req) {
  const { origin, host } = req.headers;
  if (!origin || req.method === 'GET' || req.method === 'HEAD') return;
  let from;
  try { from = new URL(origin).host; } catch { /* "null" */ }
  if (from !== host) throw new HttpError(403, 'This request came from another website.');
}
const PUBLIC_FILES = ['/palettes.css', '/look.js', '/icon.svg', '/icon-180.png', '/icon-512.png', '/manifest.webmanifest', '/sw.js']; // the phone asks for these without the cookie

// Returns true when the request may go on. Otherwise it has sent the answer.
async function guard(req, res, url) {
  checkOrigin(req);
  const p = url.pathname;
  // A secure address (Tailscale) hands requests over on this Mac. The real device is then in X-Forwarded-For.
  // Only this Mac may say so. From any other address the header is ignored.
  const relayed = isLoopback(req.socket.remoteAddress) && req.headers['x-forwarded-for'];
  const ip = relayed ? String(relayed).split(',').at(-1).trim() : req.socket.remoteAddress;
  const safe = (cookie) => (relayed && req.headers['x-forwarded-proto'] === 'https' ? `${cookie}; Secure` : cookie);
  const small = async () => { const b = await readBody(req, 4096); return b && typeof b === 'object' ? b : {}; };
  const signedIn = (cookie) => { send(res, 200, { ok: true }, { 'Set-Cookie': safe(cookie) }); return false; };

  if (p === '/api/auth/login' && req.method === 'POST') { const b = await small(); return signedIn(await auth.login(b.password, b.user, ip)); }
  if (p === '/api/auth/setup' && req.method === 'POST') {
    if (!isThisMac(req)) throw new HttpError(403, 'Set the first PIN on the Mac, at http://localhost:' + PORT);
    const b = await small();
    return signedIn(await auth.setup(b.password, b.user));
  }
  if (req.method === 'GET' && PUBLIC_FILES.includes(p)) return true;
  if (req.method === 'GET' && p === '/calendar.ics' && auth.feedAllowed(url.searchParams.get('key'))) return true;

  const who = auth.who(req);
  if (!who) {
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
      const mode = auth.hasPassword() ? 'login' : isThisMac(req) ? 'setup' : 'wait';
      send(res, 401, loginPage(mode, repo.settings().names), { 'Content-Type': 'text/html; charset=utf-8' });
    } else send(res, 401, { error: 'Sign in first.' });
    return false;
  }
  if (who.setCookie) res.setHeader('Set-Cookie', safe(who.setCookie));
  req.who = who;
  if (!p.startsWith('/api/auth/')) return true;

  if (who.kind !== 'cookie') throw new HttpError(403, 'An API key cannot change the password or the devices.');
  if (p === '/api/auth/status' && req.method === 'GET') send(res, 200, auth.status(who.id));
  else if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed');
  else if (p === '/api/auth/change') { const b = await small(); signedIn(await auth.change(b.current, b.password, who.user, ip)); }
  else if (p === '/api/auth/logout') signedIn(auth.logout(who.id));
  else if (p === '/api/auth/logout-others') { auth.logoutOthers(who.id); send(res, 200, auth.status(who.id)); }
  else if (p === '/api/auth/new-feed') { auth.newFeed(); send(res, 200, auth.status(who.id)); }
  else throw new HttpError(404, 'Not found');
  return false;
}

const server = http.createServer(async (req, res) => {
  try {
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    let url;
    try { url = new URL(req.url, 'http://local'); } catch { throw new HttpError(400, 'Bad address'); }
    if (!(await guard(req, res, url))) return;
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    if (url.pathname === '/calendar.ics') {
      const settings = repo.settings();
      const { items, taken } = occasions({ trips: repo.list('trips'), people: repo.list('people'), hiddenPages: settings.hiddenPages });
      const plans = settings.hiddenPages?.includes('travel') ? [] : repo.list('trip_items').filter((i) => i.date && i.time);
      const events = [...repo.list('events').filter((e) => !taken.has(e.id)), ...items,
        ...plans.map((i) => ({ id: `plan-${i.id}`, title: i.title, date: i.date, start_time: i.time, location: i.place, notes: [i.code && `Booking code: ${i.code}`, i.notes].filter(Boolean).join('\n') }))];
      const body = buildIcs({ events, tasks: repo.list('tasks').filter((t) => t.state !== 'dropped'), settings });
      return send(res, 200, body, { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="year-dashboard.ics"' });
    }
    return await serveStatic(res, url.pathname);
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    if (!res.headersSent) send(res, status, { error: status === 500 ? 'Something went wrong on the server. The reason is in data/app.log on the Mac, or in the Terminal window.' : e.message });
  }
});

function lanAddresses() {
  return Object.values(os.networkInterfaces()).flat()
    .filter((a) => a && a.family === 'IPv4' && !a.internal)
    .map((a) => a.address);
}

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`Port ${PORT} is in use, so the app is probably running already. Open http://localhost:${PORT}, or run: npm run restart`);
  else console.error(e);
  process.exit(1);
});

// Keeps the Mac awake while it is plugged in, when that is switched on in Settings. Ends together with the app.
let awake = null;
function keepAwake() {
  const want = process.platform === 'darwin' && !!repo.settings().keepAwake;
  if (want && !awake) {
    awake = spawn('/usr/bin/caffeinate', ['-s', '-w', String(process.pid)], { stdio: 'ignore' });
    awake.on('error', (e) => { console.error('Keep awake:', e.message); awake = null; });
    awake.on('exit', () => { awake = null; });
  } else if (!want && awake) { awake.kill(); awake = null; }
}

// Every 10 minutes: is there a backup of today? After sleep, the Mac catches up at the first check.
function housekeeping() {
  backups.daily();
  keepAwake();
  const log = path.join(path.dirname(DB_FILE), 'app.log');
  try { if (statSync(log).size > 2_000_000) truncateSync(log); } catch { /* no log when it runs in Terminal */ }
}

for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) {
  process.on(signal, () => { try { db.close(); } catch { /* already closed */ } process.exit(0); });
}

server.listen(PORT, HOST, () => {
  housekeeping();
  setInterval(housekeeping, 600_000);
  notifier.tick();
  setInterval(notifier.tick, 30_000);
  console.log(`\n  Year Dashboard is running.\n`);
  console.log(`  On this Mac:     http://localhost:${PORT}`);
  if (HOST === '0.0.0.0') for (const ip of lanAddresses()) console.log(`  On home Wi-Fi:   http://${ip}:${PORT}`);
  console.log(`  Data file:       ${DB_FILE}\n`);
  if (!existsSync(path.join(path.dirname(DB_FILE), 'auth.json'))) console.log(`  No PIN yet. Open http://localhost:${PORT} on this Mac to set one.\n  Until then the app is locked on every device.\n`);
});
