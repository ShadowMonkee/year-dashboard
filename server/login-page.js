// The page a device sees before it signs in. It shows only the names, no other data from the app.
import { yearDial } from '../public/js/dial.js';
import { PEOPLE, together } from '../public/js/who.js';

const TEXT = () => ({
  login: ['Welcome back', together() ? 'Choose your name and type the shared PIN.' : 'Type your PIN.', 'Open'],
  setup: ['Set your PIN', together() ? 'Choose your name, and one PIN that everybody uses on every device.' : 'Choose one PIN. You use it on every device.', 'Set the PIN'],
  wait: ['Almost ready', 'The PIN is not set yet. Open <b>http://localhost:4330</b> on the Mac that runs the app, and set it there.', ''],
});

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function loginPage(mode, names = {}) {
  const [title, text, button] = TEXT()[mode];
  const field = (name, label, auto) => `<label for="${name}">${label}</label><input id="${name}" name="${name}" type="password" autocomplete="${auto}" autocapitalize="off" autocorrect="off" spellcheck="false" required maxlength="200">`;
  const form = mode === 'wait' ? '' : `<form>
      <input type="text" name="username" value="Year Dashboard" autocomplete="username" hidden>
      ${together() ? `<label for="user">Who are you?</label><select id="user" name="user" required><option value="" disabled selected>Choose your name</option>${PEOPLE.map((k) => `<option value="${k}">${esc(names[k])}</option>`).join('')}</select>` : '<input type="hidden" name="user" value="me">'}
      ${mode === 'setup' ? `${field('password', 'New PIN', 'new-password')}<small>Letters, numbers or both, for example 6 characters.</small>${field('again', 'The same PIN again', 'new-password')}` : field('password', 'PIN', 'current-password')}
      <label class="show"><input type="checkbox" id="show"> Show what I type</label>
      <p class="error" role="alert"></p><button>${button}</button>
      ${mode === 'login' ? '<details><summary>Forgot the PIN?</summary><p>On the Mac, open Terminal in the app folder and run <code>npm run reset-password</code>. Your data stays.</p></details>' : ''}</form>`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0a1222"><script src="/look.js"></script><link rel="stylesheet" href="/palettes.css"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Year Dashboard"><meta name="robots" content="noindex">
<link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/icon.svg?v=4" type="image/svg+xml"><link rel="apple-touch-icon" href="/icon-180.png?v=4"><title>Year Dashboard</title><style>
*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;padding:20px;background:var(--bg);color:var(--text);font:16px/1.5 "Avenir Next",Avenir,"Segoe UI",system-ui,sans-serif}
main{width:min(920px,100%);display:grid;grid-template-columns:1fr 1fr;border-radius:6px;overflow:hidden;background:var(--panel-solid)}
.face{--text:var(--deep-text);--muted:var(--deep-muted);--metal:var(--deep-metal);--metal-2:var(--deep-metal-2);position:relative;overflow:hidden;display:grid;place-items:center;padding:36px;background:radial-gradient(circle,var(--deep-2),var(--deep) 85%)}
.dial{width:100%;max-width:340px;aspect-ratio:1;overflow:visible}
.dl-rays,.dl-rose{fill:none;stroke:var(--metal);stroke-opacity:.16}.dl-ring,.dl-tick{fill:none;stroke:var(--metal);stroke-opacity:.45;stroke-width:.9}.dl-index{stroke:var(--metal-2);stroke-width:2.2}.dl-month{font:500 12px "Avenir Next",Avenir,sans-serif;text-anchor:middle;fill:var(--muted)}.dl-month.on{fill:var(--metal-2)}
.dl-well{fill:var(--deep);stroke:var(--metal);stroke-width:1.2}.dl-moon-dark{fill:var(--deep-2)}.dl-moon{fill:var(--metal-2)}.dl-date{font:400 30px Optima,Candara,sans-serif;fill:var(--text)}.dl-hand{fill:var(--metal-2)}.dl-pin{fill:var(--deep)}
.open .dl-hand{animation:turn .8s cubic-bezier(.3,0,.1,1)}@keyframes turn{to{transform:rotate(360deg)}}
.box{padding:40px 38px 32px;align-self:center}h1{font:400 36px/1.1 Optima,Candara,"Gill Sans",sans-serif;letter-spacing:-.01em;margin:0 0 8px}p{margin:0;color:var(--muted)}b{color:var(--text);overflow-wrap:anywhere}
form{display:grid;gap:8px;margin-top:24px}label{font-size:14px;font-weight:600}select,input[type=password],input.pw{font:inherit;width:100%;padding:13px 15px;border-radius:4px;border:1px solid rgb(var(--hi) / .28);background:rgb(var(--hi) / .04);color:inherit}
select{appearance:none;-webkit-appearance:none;padding-right:40px;margin-bottom:8px;cursor:pointer;background:rgb(var(--hi) / .04) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='9' fill='none' stroke='%238a8a8a' stroke-width='2' stroke-linecap='round'%3E%3Cpath d='m2 2 5 5 5-5'/%3E%3C/svg%3E") no-repeat right 15px center}option{color:#111;background:#fff}
select:focus-visible,input:focus-visible,button:focus-visible,summary:focus-visible{outline:2px solid var(--metal);outline-offset:2px}small{color:var(--muted);margin-bottom:8px}.show{display:flex;gap:9px;align-items:center;font-weight:400;color:var(--muted);margin-top:4px;min-height:32px}.show input{width:18px;height:18px;accent-color:var(--metal);margin:0}
.error{color:var(--bad);font-size:14.5px}.error:empty{display:none}button{font-family:inherit;font-size:16px;font-weight:600;line-height:1;padding:15px;border:0;border-radius:4px;color:var(--on-metal);background:var(--metal);cursor:pointer;margin-top:6px}button:active{transform:scale(.985)}button:disabled{opacity:.6}
details{margin-top:8px;font-size:14px;color:var(--muted)}summary{cursor:pointer;padding:6px 0}code{background:rgb(var(--hi) / .08);padding:1px 6px;border-radius:2px;color:var(--text)}
@media (max-width:720px){main{grid-template-columns:1fr}.face{height:220px;padding:20px;place-items:start center}.dial{width:300px}.box{padding:26px 24px 24px}h1{font-size:32px}}
.no{animation:no .4s}@keyframes no{25%{transform:translateX(-7px)}50%{transform:translateX(6px)}75%{transform:translateX(-3px)}}@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
</style></head><body><main><div class="face">${yearDial([])}</div><div class="box"><h1>${title}</h1><p>${text}</p>${form}</div></main>${mode === 'wait' ? '' : `<script>
const form = document.querySelector('form'), error = form.querySelector('.error'), button = form.querySelector('button');
const fields = [...form.querySelectorAll('input[type=password]')];
// This device remembers who used it last.
try { const last = localStorage.getItem('year-dashboard-user'); if ([...form.user.options || []].some((o) => o.value === last)) form.user.value = last; } catch { /* private mode */ }
(form.user.value ? fields[0] : form.user).focus();
document.getElementById('show').addEventListener('change', (e) => fields.forEach((f) => { f.type = e.target.checked ? 'text' : 'password'; f.className = 'pw'; }));
const fail = (text) => { error.textContent = text; form.classList.remove('no'); void form.offsetWidth; form.classList.add('no'); button.disabled = false; };
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  error.textContent = '';
  if (form.again && form.again.value !== form.password.value) return fail('The two PINs are not the same.');
  button.disabled = true;
  try {
    const r = await fetch('/api/auth/${mode}', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user: form.user.value, password: form.password.value }) });
    if (!r.ok) { fail((await r.json().catch(() => ({}))).error || 'That did not work. Try again.'); fields[0].select(); return; }
    document.querySelector('main').classList.add('open');
    setTimeout(() => location.reload(), 850);
  } catch { fail('Cannot reach the app. Is it running on the Mac?'); }
});
</script>`}</body></html>`;
}
