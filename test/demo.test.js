// The demo must start with data on every page, on any day of the year.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openDb, makeRepo } from '../server/db.js';
import { fill } from '../server/demo.js';

for (const day of ['2027-01-01', '2028-02-29', '2027-12-31']) {
  test(`demo data on ${day}`, () => {
    const repo = makeRepo(openDb(path.join(mkdtempSync(path.join(tmpdir(), 'demo-')), 'a.db')));
    repo.transaction(() => fill(repo, day));
    const all = repo.all();
    for (const t of ['goals', 'tasks', 'habits', 'events', 'books', 'trips', 'transactions', 'journal_entries', 'chores', 'meals']) assert.ok(all[t].length, t);
  });
}
