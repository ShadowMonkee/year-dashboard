// The shelf on Today counts the books of the year we live in, also when the plan is already for the next year.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb, makeRepo } from '../server/db.js';
import { derive } from '../public/js/model.js';

test('a book finished this year counts while the next year is being planned', () => {
  const repo = makeRepo(openDb(path.join(mkdtempSync(path.join(os.tmpdir(), 'year-dashboard-')), 'a.db')));
  const now = new Date().getFullYear();
  repo.create('books', { title: 'Emma', owner: 'me', status: 'done', finished_on: `${now}-01-01` });
  repo.create('books', { title: 'Dune', owner: 'me', status: 'done', finished_on: `${now - 1}-05-01` });
  for (const [plan, year, title] of [[now + 1, now, 'Emma'], [now, now, 'Emma'], [now - 1, now - 1, 'Dune']]) {
    repo.saveSettings({ year: plan });
    const d = derive(repo.all());
    assert.equal(d.bookYear(), year);
    assert.deepEqual(d.booksDoneIn(d.bookYear(), 'all').map((b) => b.title), [title]);
  }
});
