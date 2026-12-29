// One shared PIN for the whole app. At sign-in each person says who they are, and the session remembers it.
// Everything lives in data/auth.json, apart from the database, so backups and /api/all never contain it.
// The file holds a scrypt hash of the password and hashes of the sign-in cookies, never the values themselves.
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync, statSync, mkdirSync } from 'node:fs';
import { promisify } from 'node:util';
import path from 'node:path';
import { isPerson } from '../public/js/who.js';

const scryptAsync = promisify(scrypt);
const COST = { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };
const DAY = 86400000;
const SESSION_DAYS = 180; // counted from the last use
const COOKIE = 'year_dashboard';

const sha = (s) => createHash('sha256').update(String(s)).digest('hex');
const token = (bytes = 32) => randomBytes(bytes).toString('base64url');
const sameHash = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export class AuthError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function makeAuth(file) {
  let data = null;
  let stamp = null;

  // Read again when the file changed, so the commands in auth-cli.js work while the app runs.
  // Only a missing file means "no password yet". Any other problem throws, and the app stays locked.
  function load() {
    let now;
    try { const s = statSync(file); now = `${s.mtimeMs}-${s.size}-${s.ino}`; } catch (e) {
      if (e.code !== 'ENOENT') throw e;
      data = null; stamp = null;
      return null;
    }
    if (now !== stamp) {
      const read = JSON.parse(readFileSync(file, 'utf8'));
      if (!read.hash || !read.salt) throw new Error('data/auth.json is damaged. Run: npm run reset-password');
      for (const s of Object.values(read.sessions || {})) if (s.user === 'wife') s.user = 'p2'; // the key of the second person before who.js
      data = read;
      stamp = now;
    }
    return data;
  }
  function store(next) {
    mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(next, null, 2), { mode: 0o600 });
    renameSync(tmp, file);
    stamp = null;
  }

  const hashPassword = async (password, salt) => (await scryptAsync(String(password).normalize('NFC'), Buffer.from(salt, 'hex'), 64, COST)).toString('hex');
  async function credentials(password) {
    // A short PIN is fine here: the limit on wrong tries below protects it.
    if (typeof password !== 'string' || !password) throw new AuthError(400, 'Type a PIN or password.');
    if (password.length > 200) throw new AuthError(400, 'Use at most 200 characters.');
    const salt = randomBytes(16).toString('hex');
    return { salt, hash: await hashPassword(password, salt) };
  }

  // Wrong passwords slow each device down: 5 tries, then 30 s, 1 min, 2 min, up to 15 min.
  const tries = new Map();
  function countTry(ip) {
    const now = Date.now();
    for (const [k, t] of tries) if (now - t.last > 3600000) tries.delete(k);
    const t = tries.get(ip) || { n: 0, until: 0 };
    if (t.until > now) throw new AuthError(429, `Too many tries. Wait ${Math.ceil((t.until - now) / 1000)} seconds.`);
    t.n++;
    t.last = now;
    if (t.n >= 5) t.until = now + Math.min(900000, 30000 * 2 ** (t.n - 5));
    tries.set(ip, t);
  }
  async function check(password, ip) {
    const a = load();
    if (!a) throw new AuthError(409, 'No PIN is set yet.');
    countTry(ip); // before the slow part, so many requests at once do not get extra tries
    if (typeof password !== 'string' || password.length > 200 || !sameHash(await hashPassword(password, a.salt), a.hash)) throw new AuthError(403, 'That PIN is not right.');
    tries.delete(ip);
  }

  const readCookie = (req) => (req.headers.cookie || '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const cookie = (value, days) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${days * 86400}`;
  const live = (sessions) => Object.fromEntries(Object.entries(sessions || {}).filter(([, s]) => isPerson(s.user) && Date.now() - s.seen < SESSION_DAYS * DAY).sort((a, b) => b[1].seen - a[1].seen).slice(0, 50));
  const person = (user) => { if (!isPerson(user)) throw new AuthError(400, 'Choose who you are.'); return user; };
  function newSession(a, user) {
    const value = token();
    store({ ...a, sessions: { ...live(a.sessions), [sha(value)]: { user, created: Date.now(), seen: Date.now() } } });
    return cookie(value, SESSION_DAYS);
  }

  return {
    hasPassword: () => !!load(),

    // { kind: 'cookie' | 'key', id, user, setCookie? } or null. A session without a person must sign in again.
    who(req) {
      const a = load();
      if (!a) return null;
      const bearer = /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1];
      if (bearer) return a.apiKey && sameHash(sha(bearer), a.apiKey) ? { kind: 'key' } : null;
      const value = readCookie(req);
      if (!value) return null;
      const id = sha(value);
      const s = Object.hasOwn(a.sessions || {}, id) ? a.sessions[id] : null;
      if (!s || !isPerson(s.user) || Date.now() - s.seen > SESSION_DAYS * DAY) return null;
      if (Date.now() - s.seen < DAY) return { kind: 'cookie', id, user: s.user };
      store({ ...a, sessions: { ...live(a.sessions), [id]: { ...s, seen: Date.now() } } });
      return { kind: 'cookie', id, user: s.user, setCookie: cookie(value, SESSION_DAYS) };
    },
    // Is this sign-in still valid? Reminders stop for a device that was signed out.
    alive(id) { const s = load()?.sessions?.[id]; return !!s && isPerson(s.user) && Date.now() - s.seen <= SESSION_DAYS * DAY; },
    feedAllowed(key) { const a = load(); return !!a && !!key && sameHash(sha(key), sha(a.feedKey)); },

    async setup(password, user) {
      person(user);
      const made = await credentials(password);
      if (load()) throw new AuthError(409, 'A PIN is already set.');
      return newSession({ ...made, feedKey: token(24), sessions: {} }, user);
    },
    async login(password, user, ip) { person(user); await check(password, ip); return newSession(load(), user); },
    // Also signs out every other device.
    async change(current, next, user, ip) {
      await check(current, ip);
      const made = await credentials(next);
      return newSession({ ...load(), ...made, sessions: {} }, user);
    },
    logout(id) { const a = load(); const sessions = live(a.sessions); delete sessions[id]; store({ ...a, sessions }); return cookie('', 0); },
    logoutOthers(id) { const a = load(); store({ ...a, sessions: { [id]: a.sessions[id] } }); },
    newFeed() { store({ ...load(), feedKey: token(24) }); },
    newApiKey() {
      const a = load();
      if (!a) throw new AuthError(409, 'Set a PIN first.');
      const key = token();
      store({ ...a, apiKey: sha(key) });
      return key;
    },
    status(id) { const a = load(); return { devices: Object.keys(live(a.sessions)).length, feedKey: a.feedKey, thisDevice: id ? a.sessions[id]?.created : null }; },
  };
}
