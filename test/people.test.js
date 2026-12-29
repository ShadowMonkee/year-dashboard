// One person, or up to eight. Also: data from before who.js, when the second person had the key "wife".
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { openDb, makeRepo } from '../server/db.js';
import { makeAssistant } from '../server/assistant.js';
import { PEOPLE, OWNERS, setPeople, inWords } from '../public/js/who.js';
import { challengePeople } from '../public/js/rules.js';
import { headline } from '../public/js/wrapped.js';

const dir = () => mkdtempSync(path.join(os.tmpdir(), 'year-dashboard-'));
const fresh = (names) => { const repo = makeRepo(openDb(path.join(dir(), 'a.db'))); if (names) repo.saveSettings({ names }); return repo; };
const three = { me: 'Ana', p2: 'Ben', p3: 'Cleo' };

test('a new app has one person, and names add more', () => {
  const repo = fresh();
  assert.deepEqual(PEOPLE, ['me']);
  assert.throws(() => repo.create('tasks', { title: 'x', owner: 'p2' }), /must be one of: me, us/);
  repo.saveSettings({ names: three });
  assert.deepEqual(OWNERS, ['me', 'p2', 'p3', 'us']);
  assert.equal(repo.create('tasks', { title: 'x', owner: 'p3' }).owner, 'p3');
});

test('names: a rename keeps the others, nobody gets lost, no doubles', () => {
  const repo = fresh(three);
  assert.deepEqual(repo.saveSettings({ names: { p2: 'Bea' } }).names, { ...three, p2: 'Bea', us: 'Us' });
  assert.throws(() => repo.saveSettings({ names: { p2: ' ' } }), /needs a name/);
  assert.throws(() => repo.saveSettings({ names: { p2: 'ana' } }), /same name/);
  assert.equal(repo.settings().names.p2, 'Bea');
});

test('the turn of a chore goes around, and undo takes it back', () => {
  const repo = fresh(three);
  const { id } = repo.create('chores', { title: 'Bins', next_due: '2027-01-04' });
  const turns = ['04', '11', '18'].map((d) => repo.doneChore({ chore_id: id, date: `2027-01-${d}` }));
  assert.deepEqual(turns.map((x) => x.log.owner), ['me', 'p2', 'p3']);
  assert.equal(turns[2].chore.turn, 'me');
  assert.equal(repo.undoChore({ log_id: turns[2].log.id }).chore.turn, 'p3');
});

test('a shared challenge is for each person', () => {
  setPeople(three);
  assert.deepEqual(challengePeople({ owner: 'us' }), ['me', 'p2', 'p3']);
  assert.deepEqual(challengePeople({ owner: 'p2' }), ['p2']);
});

test('sentences with one, two and three names', () => {
  assert.deepEqual([['A'], ['A', 'B'], ['A', 'B', 'C']].map((x) => inWords(x)), ['A', 'A & B', 'A, B & C']);
  assert.equal(headline([], [['me', { mood: 4 }], ['p2', { mood: 2 }], ['p3', { mood: 4 }]], three), 'A good day for Ana and Cleo, a low day for Ben.');
});

const old = { settings: { names: { me: 'Ana', wife: 'Ben', us: 'Us' } }, tasks: [{ id: 1, title: 'a', owner: 'wife' }, { id: 2, title: 'b', owner: 'us' }],
  chores: [{ id: 1, title: 'c', next_due: '2027-01-04', share: 'wife', turn: 'wife' }], chore_logs: [{ id: 1, chore_id: 1, date: '2027-01-01', owner: 'wife', prev_turn: 'wife' }] };
const check = (repo) => {
  assert.deepEqual(repo.settings().names, { me: 'Ana', p2: 'Ben', us: 'Us' });
  assert.deepEqual(repo.list('tasks').map((t) => t.owner), ['p2', 'us']);
  assert.deepEqual([repo.get('chores', 1).share, repo.get('chores', 1).turn, repo.get('chore_logs', 1).prev_turn], ['p2', 'p2', 'p2']);
  assert.deepEqual(PEOPLE, ['me', 'p2']);
};
test('an old backup works', () => { const repo = fresh(three); repo.importAll(old); check(repo); });
test('a broken backup changes nothing', () => {
  const repo = fresh(three);
  assert.throws(() => repo.importAll({ ...old, tasks: [{ id: 1, title: 'a', owner: 'nobody' }] }), /must be one of/);
  assert.deepEqual(PEOPLE, ['me', 'p2', 'p3']);
  assert.equal(repo.settings().names.me, 'Ana');
});
test('an old data file is changed once', () => {
  const file = path.join(dir(), 'a.db');
  openDb(file).close();
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA user_version = 0; INSERT INTO settings VALUES ('names', '${JSON.stringify(old.settings.names)}');
    INSERT INTO tasks (title, owner) VALUES ('a', 'wife'), ('b', 'us'); INSERT INTO chores (title, next_due, share, turn) VALUES ('c', '2027-01-04', 'wife', 'wife');
    INSERT INTO chore_logs (chore_id, date, owner, prev_turn) VALUES (1, '2027-01-01', 'wife', 'wife');`);
  db.close();
  check(makeRepo(openDb(file)));
  check(makeRepo(openDb(file)));
});

test('the assistant has one text per person, and keeps old changes', () => {
  const repo = fresh(three);
  const d = path.join(dir(), 'assistant');
  assert.deepEqual(makeAssistant({ dir: d, repo }).files().map((f) => f.name), ['SOUL.md', 'me.md', 'p2.md', 'p3.md', 'MEMORY.md']);
  const o = path.join(dir(), 'assistant');
  mkdirSync(o);
  writeFileSync(path.join(o, 'SOUL.md'), 'home of {me} and {wife}. Mine.');
  writeFileSync(path.join(o, 'me.md'), 'Push {me}. Not {wife}.');
  writeFileSync(path.join(o, 'wife.md'), 'Be kind to {wife}');
  const texts = makeAssistant({ dir: o, repo }).exportFiles();
  assert.equal(texts['SOUL.md'], 'home of {everyone}. Mine.');
  assert.equal(texts['me.md'], 'Push {name}. Not {p2}.');
  assert.equal(texts['p2.md'], 'Be kind to {name}');
  assert.ok(!existsSync(path.join(o, 'wife.md')));
});

// The real setup, with typed answers. It then starts the app, and the time limit stops it.
const freePort = () => new Promise((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });
async function setup(answers) {
  const file = path.join(dir(), 'a.db');
  const run = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', new URL('../server/setup.js', import.meta.url).pathname], { input: `${answers.join('\n')}\n`, env: { ...process.env, DB_FILE: file, PORT: String(await freePort()), HOST: '127.0.0.1' }, timeout: 2500, encoding: 'utf8' });
  const db = new DatabaseSync(file);
  const names = JSON.parse(db.prepare("SELECT value FROM settings WHERE key = 'names'").get().value);
  db.close();
  return { names, out: run.stdout };
}
test('setup: Return means no more users', async () => {
  const { names, out } = await setup(['Ana', '', 'EUR', 'n']);
  assert.match(out, /How many more users do you want to add\? \[0\]: /);
  assert.deepEqual(names, { me: 'Ana', us: 'Us' });
});
test('setup: more users, wrong numbers and a double name are asked again', async () => {
  const { names, out } = await setup(['Ana', 'many', '8', '2', 'ana', 'Ben', '', 'EUR', 'n']);
  assert.deepEqual(names, { me: 'Ana', us: 'Us', p2: 'Ben', p3: 'User 3' });
  assert.equal(out.match(/Type a number from 0 to 7/g).length, 2);
});
