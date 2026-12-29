// Called by setup.sh. Asks who uses the app and the currency once, makes the data file, then starts the app.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { connect } from 'node:net';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { openDb, makeRepo } from './db.js';
import { KEYS, everyName } from '../public/js/who.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 4330;
const DB_FILE = process.env.DB_FILE || path.join(ROOT, 'data', 'dashboard.db');
const URL = `http://localhost:${PORT}`;
const mac = process.platform === 'darwin';
const FORMAT = { USD: 'en-US', GBP: 'en-IE', RON: 'ro-RO' }; // how numbers look. All others: 1.234,56

const portIsFree = () => new Promise((done) => {
  const c = connect(PORT, '127.0.0.1');
  c.once('connect', () => { c.destroy(); done(false); });
  c.once('error', () => done(true));
});
const isCurrency = (c) => { try { new Intl.NumberFormat('en', { style: 'currency', currency: c }); return true; } catch { return false; } };

if (!(await portIsFree())) {
  console.error(`\n  Port ${PORT} is in use. If the app runs already, open ${URL}\n  To use another port: PORT=4331 ./setup.sh\n`);
  process.exit(1);
}

const first = !existsSync(DB_FILE);
let auto = false;
if (first) {
  console.log('\n  Year Dashboard: first setup. Press Return to keep the value in [ ].\n');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  rl.on('SIGINT', () => { console.log('\n  Stopped. Nothing was saved.\n'); process.exit(130); });
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (text, def) => { process.stdout.write(`  ${text} [${def}]: `); const { value, done } = await lines.next(); if (done) console.log(); return (value || '').trim() || def; };

  const me = await ask('Your name', 'Me');
  const most = KEYS.length - 1;
  let more = await ask('How many more users do you want to add?', '0');
  while (!/^\d+$/.test(more) || Number(more) > most) more = await ask(`Type a number from 0 to ${most}. How many more users?`, '0');
  const names = { me, us: 'Us' };
  for (const [i, key] of KEYS.slice(1, 1 + Number(more)).entries()) {
    const taken = (n) => Object.values(names).some((x) => x.toLowerCase() === n.toLowerCase());
    let name = await ask(`Name of user ${i + 2}`, `User ${i + 2}`);
    while (taken(name)) name = await ask(`"${name}" is in use already. Name of user ${i + 2}`, `User ${i + 2}`);
    names[key] = name;
  }
  let currency = (await ask('Currency, 3 letters', 'EUR')).toUpperCase();
  while (!isCurrency(currency)) currency = (await ask(`"${currency}" is not a currency code. Currency`, 'EUR')).toUpperCase();
  if (mac) auto = /^y/i.test(await ask('Start the app by itself when you log in to this Mac? y/n', 'n'));
  rl.close();

  const db = openDb(DB_FILE);
  makeRepo(db).saveSettings({ names, currency, numberLocale: FORMAT[currency] || 'de-DE' });
  db.close();
  console.log(`\n  Saved for ${everyName(names, 'and')}. Next: set a PIN in the browser.${Number(more) ? ' Everybody uses the same PIN.' : ''}\n  You can add more users later, in Settings.`);
} else {
  console.log('\n  The app is set up already. Your data stays as it is.');
}

const openPage = () => { if (process.stdin.isTTY) try { spawn(mac ? 'open' : 'xdg-open', [URL], { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch { /* open it by hand */ } };

if (auto) {
  try { execFileSync(process.execPath, [path.join(ROOT, 'server', 'autostart.js'), 'on'], { stdio: 'inherit' }); openPage(); } catch { process.exitCode = 1; }
} else {
  console.log('  To stop the app, press Ctrl + C.');
  const app = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'server.js')], { stdio: 'inherit', cwd: ROOT });
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => app.kill(sig));
  app.on('exit', (code) => process.exit(code ?? 0));
  for (let i = 0; i < 40; i++) {
    try { await fetch(`${URL}/icon.svg`); openPage(); break; } catch { await new Promise((r) => setTimeout(r, 250)); }
  }
}
