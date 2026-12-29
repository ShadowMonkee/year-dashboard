// Lets macOS run the app: it starts when you log in, and starts again after a crash.
// Use: npm run autostart | autostart-off | restart | status
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync, unlinkSync, mkdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const LABEL = process.env.AUTOSTART_LABEL || 'local.year-dashboard';
const PLIST = path.join(os.homedir(), 'Library', 'LaunchAgents', `${LABEL}.plist`);
const DOMAIN = `gui/${process.getuid?.()}`;
const PORT = Number(process.env.PORT) || 4330;
const DATA = process.env.DB_FILE ? path.dirname(path.resolve(process.env.DB_FILE)) : path.join(ROOT, 'data');
const LOG = path.join(DATA, 'app.log');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const launchctl = (...a) => execFileSync('launchctl', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const service = () => { try { return launchctl('print', `${DOMAIN}/${LABEL}`); } catch { return null; } };
const pid = () => Number(/^\s*pid = (\d+)/m.exec(service() || '')?.[1]) || null;
const answers = async () => { try { await fetch(`http://localhost:${PORT}/icon.svg`, { signal: AbortSignal.timeout(2000) }); return true; } catch { return false; } };

// A Homebrew update removes the versioned folder of node, so use the fixed link when there is one.
function nodePath() {
  for (const p of ['/opt/homebrew/bin/node', '/usr/local/bin/node']) {
    try { if (execFileSync(p, ['-v'], { encoding: 'utf8' }).trim() === process.version) return p; } catch { /* not there */ }
  }
  return process.execPath;
}

function plist() {
  const env = Object.entries({ PORT: process.env.PORT, HOST: process.env.HOST, DB_FILE: process.env.DB_FILE && path.resolve(process.env.DB_FILE) }).filter(([, v]) => v);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${xml(LABEL)}</string>
  <key>ProgramArguments</key><array>${[nodePath(), '--disable-warning=ExperimentalWarning', 'server.js'].map((a) => `<string>${xml(a)}</string>`).join('')}</array>
  <key>WorkingDirectory</key><string>${xml(path.resolve(ROOT))}</string>
  ${env.length ? `<key>EnvironmentVariables</key><dict>${env.map(([k, v]) => `<key>${k}</key><string>${xml(v)}</string>`).join('')}</dict>` : ''}
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>${xml(LOG)}</string>
  <key>StandardErrorPath</key><string>${xml(LOG)}</string>
</dict></plist>
`;
}

async function gone() { for (let i = 0; i < 50 && service(); i++) await wait(200); }
async function report() {
  for (let i = 0; i < 40; i++) {
    if (pid() && (await answers())) { console.log(`Year Dashboard is running: http://localhost:${PORT}\nIt starts by itself when you log in to this Mac.`); return; }
    await wait(300);
  }
  console.error(`The app did not start. The reason is at the end of ${LOG}`);
  if (existsSync(LOG)) console.error(readFileSync(LOG, 'utf8').split('\n').slice(-15).join('\n'));
  process.exitCode = 1;
}

const commands = {
  async on() {
    if (!service() && (await answers())) {
      console.error(`The app already runs in a Terminal window (port ${PORT}). Press Ctrl + C there. Then run this command again.`);
      process.exitCode = 1;
      return;
    }
    if (service()) { launchctl('bootout', `${DOMAIN}/${LABEL}`); await gone(); }
    mkdirSync(path.dirname(PLIST), { recursive: true });
    mkdirSync(DATA, { recursive: true });
    writeFileSync(PLIST, plist());
    try { launchctl('enable', `${DOMAIN}/${LABEL}`); } catch { /* it was not switched off */ }
    launchctl('bootstrap', DOMAIN, PLIST);
    await report();
  },
  async off() {
    if (service()) { launchctl('bootout', `${DOMAIN}/${LABEL}`); await gone(); }
    if (existsSync(PLIST)) unlinkSync(PLIST);
    console.log('Automatic start is off, and the app is stopped. Your data stays. Start the app by hand with: npm start');
  },
  async restart() {
    if (!service()) { console.error('Automatic start is off. Run: npm run autostart'); process.exitCode = 1; return; }
    launchctl('kickstart', '-k', `${DOMAIN}/${LABEL}`);
    await wait(500);
    await report();
  },
  async status() {
    const p = pid();
    const up = await answers();
    console.log(`Automatic start: ${service() ? 'on' : 'off'}`);
    console.log(`App: ${up ? `running at http://localhost:${PORT}` : 'not running'}${p ? ` (process ${p})` : ''}`);
    console.log(`Log: ${LOG}`);
  },
};

const run = commands[process.argv[2]];
if (process.platform !== 'darwin') { console.error('Automatic start works only on a Mac.'); process.exitCode = 1; }
else if (!run) { console.error('Use: npm run autostart | autostart-off | restart | status'); process.exitCode = 1; }
else await run();
