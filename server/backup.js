// Backups without any work: one copy each day, made the first time the Mac is awake after 03:00.
// A copy is one JSON file with every table and the settings. "Restore from a file" in Settings reads the same format.
// Pictures go into one shared folder, because a picture file never changes. The PIN is never in a backup.
import { mkdirSync, readdirSync, readFileSync, writeFileSync, renameSync, unlinkSync, copyFileSync, existsSync, statSync, openSync, fsyncSync, closeSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import path from 'node:path';
import { HttpError } from './db.js';

const NAME = /^(daily|manual|before-restore)-(\d{4}-\d{2}-\d{2})(?:-(\d{6}))?\.json$/;
const KEEP = { manual: 10, 'before-restore': 10 };
const DAYS = 30; // daily copies kept, plus the first copy of each of the last 12 months
const HOUR = 3;

const two = (n) => String(n).padStart(2, '0');
const dayOf = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const timeOf = (d) => two(d.getHours()) + two(d.getMinutes()) + two(d.getSeconds());

export function makeBackups({ dir, uploads, repo, clock = () => new Date() }) {
  const pictures = path.join(dir, 'uploads');
  let problem = null;

  function list() {
    if (!existsSync(dir)) return [];
    return readdirSync(dir).map((name) => {
      const m = NAME.exec(name);
      if (!m) return null;
      const s = statSync(path.join(dir, name));
      return { name, kind: m[1], date: m[2], at: s.mtime.toISOString(), size: s.size };
    }).filter(Boolean).sort((a, b) => b.at.localeCompare(a.at) || b.name.localeCompare(a.name));
  }

  function copyMissing(from, to) {
    if (!existsSync(from)) return;
    mkdirSync(to, { recursive: true });
    for (const f of readdirSync(from, { withFileTypes: true })) {
      if (!f.isFile() || f.name.startsWith('.') || existsSync(path.join(to, f.name))) continue;
      const tmp = path.join(to, `.${f.name}.tmp`);
      copyFileSync(path.join(from, f.name), tmp);
      renameSync(tmp, path.join(to, f.name));
    }
  }

  // Write under another name first, read it back, then give it its real name. A half-written file never looks like a backup.
  function save(name) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const data = repo.all();
    const tmp = path.join(dir, `.${name}.tmp`);
    writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 });
    const fd = openSync(tmp, 'r');
    fsyncSync(fd);
    closeSync(fd);
    if (!isDeepStrictEqual(JSON.parse(readFileSync(tmp, 'utf8')), JSON.parse(JSON.stringify(data)))) throw new Error('The backup file does not match the data.');
    renameSync(tmp, path.join(dir, name));
    copyMissing(uploads, pictures);
    return name;
  }

  function tidy() {
    const all = list();
    const drop = [];
    for (const [kind, n] of Object.entries(KEEP)) drop.push(...all.filter((b) => b.kind === kind).slice(n));
    const daily = all.filter((b) => b.kind === 'daily').sort((a, b) => b.date.localeCompare(a.date));
    const months = new Map();
    for (const b of daily) months.set(b.date.slice(0, 7), b.name); // ends with the first day of each month
    const monthly = new Set([...months.values()].slice(0, 12));
    drop.push(...daily.slice(DAYS).filter((b) => !monthly.has(b.name)));
    for (const b of drop) unlinkSync(path.join(dir, b.name));
  }

  // Runs often and does nothing when the copy of the day is there.
  function daily() {
    const now = clock();
    if (now.getHours() < HOUR && list().some((b) => b.kind === 'daily')) return null;
    const name = `daily-${dayOf(now)}.json`;
    if (existsSync(path.join(dir, name)) && !problem) return null;
    try {
      if (!existsSync(path.join(dir, name))) save(name); else copyMissing(uploads, pictures);
      tidy();
      problem = null;
      return name;
    } catch (e) {
      console.error('Backup failed:', e);
      problem = { at: now.toISOString(), message: e.message };
      return null;
    }
  }

  const stamped = (kind) => { const d = clock(); return save(`${kind}-${dayOf(d)}-${timeOf(d)}.json`); };

  return {
    daily,
    status: () => ({ backups: list(), problem }),
    now() { const name = stamped('manual'); tidy(); problem = null; return name; },
    beforeRestore() { const name = stamped('before-restore'); tidy(); return name; },
    // Puts the data of one backup back. The data of this moment is saved first.
    restore(name) {
      if (!NAME.test(String(name)) || !existsSync(path.join(dir, name))) throw new HttpError(404, 'This backup does not exist.');
      let data;
      try { data = JSON.parse(readFileSync(path.join(dir, name), 'utf8')); } catch { throw new HttpError(422, 'This backup file is damaged. Choose another one.'); }
      const saved = stamped('before-restore');
      copyMissing(pictures, uploads);
      repo.importAll(data);
      tidy();
      return saved;
    },
  };
}
