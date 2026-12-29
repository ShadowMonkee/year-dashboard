// The looks that people make: colour codes, readable results, and what the server accepts.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb, makeRepo } from '../server/db.js';

function device(saved = {}) {
  const style = { list: {}, setProperty(k, v) { this.list[k] = v; }, removeProperty(k) { delete this.list[k]; }, [Symbol.iterator]() { return Object.keys(this.list)[Symbol.iterator](); } };
  const root = { dataset: {}, style };
  const window = { addEventListener() {} };
  vm.runInNewContext(readFileSync(new URL('../public/look.js', import.meta.url), 'utf8'), { window, document: { documentElement: root, querySelector: () => null }, localStorage: { getItem: (k) => saved[k] ?? null, setItem: (k, v) => { saved[k] = v; } } });
  return { look: window.look, root, saved };
}
const sunset = { id: 'own-1', name: 'Sunset', colors: { page: '#2b1420', cards: '#3a1d2b', text: '#fff1e6', accent: '#ff9e6d', dial: '#7a2f45' } };
const repoNow = () => makeRepo(openDb(path.join(mkdtempSync(path.join(os.tmpdir(), 'year-dashboard-')), 'a.db')));

test('colour codes: hex and rgb, with or without the extra signs', () => {
  const { look } = device();
  for (const t of ['#1d3a6b', '1D3A6B', 'rgb(29, 58, 107)', 'rgb(29 58 107)', '29,58,107', ' 29 58 107 ']) assert.equal(look.parse(t), '#1d3a6b', t);
  assert.equal(look.parse('#abc'), '#aabbcc');
  for (const t of ['', '#12', '#12345', 'rgb(300, 0, 0)', 'blue', '1 2', '#fff;}', null]) assert.equal(look.parse(t), null, String(t));
});

test('any five colours give small text, button text and dial numbers that can be read', () => {
  const { look } = device();
  let n = 7;
  const any = () => { n = (n * 1103515245 + 12345) % 2147483648; return `#${(n % 16777216).toString(16).padStart(6, '0')}`; };
  for (let i = 0; i < 400; i++) {
    const page = any(), c = { page, cards: page, text: any(), accent: any(), dial: any() };
    const { vars: v } = look.derive(c);
    for (const k of ['muted', 'faint', 'good', 'bad', 'rose', 'sky']) assert.ok(look.contrast(v[k], page) >= 4.45, `${k} ${v[k]} on ${page}`);
    assert.ok(look.contrast(v['on-metal'], c.accent) >= 3, `button ${c.accent}`);
    for (const k of ['deep-text', 'deep-muted', 'deep-metal']) assert.ok(look.contrast(v[k], v['deep-2']) >= 4.45, `${k} on ${v['deep-2']}`);
  }
});

test('a device keeps an own look, and goes back to Sapphire when it is deleted', () => {
  const a = device();
  assert.equal(a.root.dataset.palette, 'sapphire');
  a.look.setOwn([sunset]);
  a.look.choose('own-1');
  assert.equal(a.root.style.list['--bg'], '#2b1420');
  const again = device(a.saved); // before any data arrives
  assert.equal(again.look.now(), 'own-1');
  assert.equal(again.root.style.list['--bg'], '#2b1420');
  again.look.choose('emerald');
  assert.deepEqual({ ...again.root.style.list }, {});
  again.look.choose('own-1');
  again.look.setOwn([]);
  assert.equal(again.look.now(), 'sapphire');
  assert.deepEqual({ ...again.root.style.list }, {});
});

test('the server keeps at most two looks, with real colour codes only', () => {
  const repo = repoNow();
  assert.deepEqual(repo.settings().looks, []);
  const two = [sunset, { ...sunset, id: 'own-2', name: 'Night' }];
  assert.equal(repo.saveSettings({ looks: two }).looks.length, 2);
  assert.throws(() => repo.saveSettings({ looks: [...two, { ...sunset, id: 'own-3' }] }), /Delete one first/);
  assert.throws(() => repo.saveSettings({ looks: [{ ...sunset, colors: { ...sunset.colors, page: 'red;}' } }] }), /#rrggbb/);
  repo.saveSettings({ title: 'Home' });
  assert.equal(repo.settings().looks.length, 2, 'other settings leave the looks alone');
  repo.saveSettings({ looks: [{ id: 'x' }, sunset] }, { replace: true }); // a backup
  assert.deepEqual(repo.settings().looks.map((x) => x.name), ['Sunset']);
});
