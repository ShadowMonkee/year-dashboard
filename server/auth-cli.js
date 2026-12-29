// npm run reset-password   removes the password and signs out every device
// npm run api-key          makes a key for a program that uses the API
import path from 'node:path';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { makeAuth } from './auth.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const file = path.join(path.dirname(process.env.DB_FILE || path.join(root, 'data', 'dashboard.db')), 'auth.json');

if (process.argv[2] === 'reset') {
  rmSync(file, { force: true });
  console.log(`\n  The PIN is removed. All devices are signed out. Your data did not change.\n  Open http://localhost:${Number(process.env.PORT) || 4330} on this computer and set a new PIN.\n`);
} else if (process.argv[2] === 'api-key') {
  try {
    console.log(`\n  New API key (an older key stops working now):\n\n  ${makeAuth(file).newApiKey()}\n\n  Send it with each request:  Authorization: Bearer <key>\n  The app does not show it again.\n`);
  } catch (e) { console.error(`\n  ${e.message}\n`); process.exitCode = 1; }
} else {
  console.error('Use: reset | api-key');
  process.exitCode = 1;
}
