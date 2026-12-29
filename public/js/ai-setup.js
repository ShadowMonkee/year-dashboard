// The guide that connects the assistant to an AI: on this computer or online. It lives at #/assistant/connect.
// The state is here, not in the page, because the page is drawn again when new data comes in.
import { api, esc, toast } from './lib.js';
import { icon } from './icons.js';
import { together } from './who.js';

const fresh = () => ({ step: 'where', where: '', id: '', url: '', key: '', money: false, models: null, model: '', busy: '', error: '', done: null });
let s = fresh();
let ai = null; // what the server knows: providers, Ollama, the present connection
let timer = null;
let ctx = null;

const box = () => document.querySelector('.ai-box');
const provider = () => ai?.providers.find((p) => p.id === s.id);
const onLan = () => location.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && !location.hostname.endsWith('.localhost');
const out = (url, text) => `<a class="link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;
const go = (text, action, { on = true, cls = 'primary' } = {}) => `<button type="button" class="btn ${cls}" data-action="${action}" ${on && !s.busy ? '' : 'disabled'}>${text}</button>`;
const back = (to) => `<button type="button" class="btn ghost" data-action="aiStep" data-to="${to}" ${s.busy ? 'disabled' : ''}>Back</button>`;
const wait = (text) => `<p class="ai-wait" role="status"><i></i>${esc(text)}</p>`;

function where() {
  const now = ai?.now;
  return `<h2>${now ? 'Choose another AI' : 'Where should the AI run?'}</h2>
    <p class="muted">${now ? `Now: ${esc(now.name)}, ${esc(now.model)}. It stays connected until the new one works.` : 'The assistant answers questions about your plans and suggests changes. It never changes anything without your tap. For that it needs an AI model.'}</p>
    <div class="ai-two">
      <button type="button" class="ai-pick" data-action="aiWhere" data-to="local">${icon('home', 24)}<b>On this computer</b><span>Private and free. Nothing leaves your home. It needs a computer with at least 8 GB of memory.</span></button>
      <button type="button" class="ai-pick" data-action="aiWhere" data-to="online">${icon('sparkle', 24)}<b>Online</b><span>Claude, ChatGPT, Gemini, Grok and others. Works on every computer. You need a key, and your messages go to that company.</span></button>
    </div>`;
}

const LOCAL = { ollama: 'Recommended. The app downloads the model for you', lmstudio: 'For people who use it already', other: 'llama.cpp, vLLM, Jan, or a computer in your network' };
function which() {
  const list = ai.providers.filter((p) => p.where === s.where || p.where === 'any');
  return `<h2>${s.where === 'local' ? 'Which program runs the model?' : 'Which AI do you want?'}</h2>
    <div class="ai-list">${list.map((p) => `<button type="button" class="ai-row" data-action="aiProvider" data-id="${p.id}"><span><b>${esc(p.id === 'other' && s.where === 'local' ? 'Another program' : p.name)}</b><small>${esc(s.where === 'local' ? LOCAL[p.id] : p.by || 'Any service that talks like OpenAI, with its own address')}</small></span>${icon('chevR', 17)}</button>`).join('')}</div>
    <div class="ai-foot">${back('where')}</div>`;
}

const modelRows = (list) => `<div class="ai-models" role="radiogroup" aria-label="Model">${list.map((m) => `<label class="ai-model"><input type="radio" name="ai_model" value="${esc(m.id)}" ${s.model === m.id ? 'checked' : ''}><span><b>${esc(m.name || m.id)}${m.best ? ' <em>Suggested</em>' : ''}</b><small>${esc(m.about || '')}</small></span></label>`).join('')}</div>`;

function ollama() {
  const o = ai.ollama;
  if (!o.running) {
    return `<h2>Get Ollama</h2><p class="muted">Ollama is a free program that runs AI models on your own computer.</p>
      <ol class="ai-steps">${o.installed ? '<li>Ollama is on this computer already. It only needs to run.</li>' : `<li>Open ${out('https://ollama.com/download', 'ollama.com/download')} on the computer that runs this app, and install it.</li><li>Open Ollama once.</li>`}</ol>
      ${s.busy ? wait('Opening Ollama') : wait('Waiting for Ollama. This page goes on by itself')}
      <div class="ai-foot">${back('which')}${o.installed ? go('Open Ollama', 'aiWake') : ''}</div>`;
  }
  const p = ai.pull;
  if (p?.state === 'loading') {
    return `<h2>Downloading ${esc(p.model)}</h2><p class="muted">This can take a while. You can close this page, the download goes on.</p>
      <div class="ai-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p.percent}"><i style="width:${p.percent}%"></i></div><p class="ai-percent" role="status">${p.percent} %</p>
      <div class="ai-foot">${go('Stop the download', 'aiStop', { cls: 'ghost' })}</div>`;
  }
  const tested = o.downloads.findLast((d) => d.have && d.fits)?.model; // the suggested one comes first
  const have = o.models.filter((m) => m.tools).map((m) => ({ ...m, best: m.id === tested, about: `On this computer, ${m.gb} GB` })).sort((x, y) => y.best - x.best);
  const more = o.downloads.filter((d) => !d.have);
  if (!s.model && have.length) s.model = have[0].id;
  return `<h2>Choose a model</h2><p class="muted">Ollama runs. This computer has ${o.memory} GB of memory.</p>
    ${have.length ? modelRows(have) : '<p>There is no fitting model yet. Download one first.</p>'}
    ${p?.state === 'failed' ? `<p class="as-error" role="alert">${esc(p.error)}</p>` : ''}
    ${more.length ? `<h3>${have.length ? 'Or download one' : 'Downloads'}</h3><div class="ai-downloads">${more.map((d) => `<div class="ai-model"><span><b>${esc(d.model)}${d.best ? ' <em>Best for this computer</em>' : ''}</b><small>${esc(d.about)}. ${d.gb} GB${d.fits ? '' : `. Too large for this computer, it needs ${d.need} GB of memory`}</small></span>${d.fits || d === o.downloads[0] ? `<button type="button" class="btn small ${d.best && !have.length ? 'primary' : ''}" data-action="aiPull" data-id="${esc(d.model)}">Download</button>` : ''}</div>`).join('')}</div>` : ''}
    ${s.busy ? wait(s.busy) : ''}
    <div class="ai-foot">${back('which')}${have.length ? go('Connect', 'aiConnect', { on: !!s.model }) : ''}</div>`;
}

const field = (id, label, value, about = '', more = '') => `<div class="field"><label for="${id}">${label}</label><input id="${id}" name="${id}" value="${esc(value)}" autocomplete="off" autocapitalize="off" spellcheck="false" ${more}>${about ? `<small>${about}</small>` : ''}</div>`;
const saved = () => ai.now?.hasKey && ai.now.provider === s.id && (s.id !== 'other' || ai.now.url === s.url.trim());

function access() {
  const p = provider();
  const online = s.where === 'online';
  const steps = s.id === 'lmstudio'
    ? `<li>Install LM Studio from ${out('https://lmstudio.ai/download', 'lmstudio.ai/download')} on the computer that runs this app.</li><li>In LM Studio, download a model that can use tools, and load it.</li><li>Open the Developer page and switch the server on.</li>`
    : s.id === 'other' ? '<li>The service must talk like the OpenAI API. Look for “OpenAI compatible” in its help.</li><li>Copy its address here. It often ends in <code>/v1</code>.</li>'
      : `<li>Open ${out(p.keys, new URL(p.keys).host)} and sign in.</li><li>Create a key and copy it.</li><li>Paste it here.</li>`;
  return `<h2>${s.id === 'other' ? 'Connect another service' : online ? `Get a key for ${esc(p.name)}` : 'Get LM Studio ready'}</h2>
    <ol class="ai-steps">${steps}</ol>
    ${s.id === 'other' ? field('ai_url', 'Address', s.url, '', `placeholder="${online ? 'https://api.example.com/v1' : 'http://localhost:8080/v1'}" inputmode="url"`) : ''}
    ${online || s.id === 'other' ? field('ai_key', online ? 'Key' : 'Key, only if the program wants one', s.key, saved() ? 'Leave this empty to use the key you saved before.' : 'The key stays on the computer that runs this app. It is in no backup, and nobody can see it again here.', 'type="password"') : ''}
    ${online && onLan() ? '<p class="ai-note">This page has no encryption (http). Paste the key on the computer that runs the app instead, or use the https address.</p>' : ''}
    ${p.plan ? `<p class="muted ai-small">A key is billed by use. A subscription such as ${esc(p.plan)} does not pay for it. Set a spending limit on their website.</p>` : ''}
    ${s.busy ? wait(s.busy) : ''}
    <div class="ai-foot">${back('which')}${go(s.id === 'lmstudio' ? 'Find my models' : 'Next', 'aiFind')}</div>`;
}

function choose() {
  const p = provider();
  const online = s.where === 'online';
  const name = s.id === 'other' ? 'this service' : p.name;
  return `<h2>Choose a model</h2>
    <div class="field"><label for="ai_models">Model</label><select id="ai_models">${s.models.map((m) => `<option value="${esc(m.id)}" ${s.model === m.id ? 'selected' : ''}>${esc(m.name || m.id)}${m.best && online && s.id !== 'other' ? ' (suggested)' : ''}</option>`).join('')}</select>
      <small>${online ? 'The list comes from your account. Larger models cost more per message.' : 'The list comes from the program.'} You can change this at any time.</small></div>
    ${online ? `<div class="ai-privacy"><h3>What goes to ${esc(name)}</h3>
      <p>With every message: your names, tasks, events, habits, goals, groceries and chores${together() ? ' of everyone in this app' : ''}, and what the assistant remembers.</p>
      <p>Your journal, health values and pictures stay here.</p>
      ${ctx.shows('money') ? `<label class="check"><input type="checkbox" id="ai_money" ${s.money ? 'checked' : ''}><span>It may also see the Money page. Without this, it cannot answer questions about money.</span></label>` : ''}</div>` : ''}
    ${s.busy ? wait(s.busy) : ''}
    <div class="ai-foot">${back('access')}${go('Connect', 'aiConnect', { on: !!s.model })}</div>`;
}

const done = () => `<div class="ai-done">${icon('check', 26)}<h2>${esc(s.done.now.name)} is connected</h2>
    <p class="muted">The test message worked with ${esc(s.done.now.model)}.</p>
    ${s.done.tools ? '' : '<p class="ai-note">In the test, this model did not suggest a change as a card. It can talk, but choose another model if the cards do not come.</p>'}
    <p>Now decide who your assistant is: its name, how it talks and what it takes care of. This takes about two minutes.</p>
    <div class="ai-foot"><a class="btn ghost" href="#/assistant">Start with the standard one</a><a class="btn primary" href="#/assistant/character">Create its character</a></div></div>`;

function html() {
  if (!ai && !s.error) return wait('Looking around');
  const screen = !ai ? '' : s.step === 'done' ? done() : s.step === 'where' ? where() : s.step === 'which' ? which() : s.step === 'choose' ? choose() : s.id === 'ollama' ? ollama() : access();
  return `${screen}${s.error ? `<p class="as-error" role="alert">${esc(s.error)}</p>` : ''}${ai ? '' : go('Try again', 'aiAgain')}`;
}
function draw(focus = false) {
  const el = box();
  if (!el) return;
  const was = document.activeElement?.id;
  el.innerHTML = html();
  if (focus) { const h = el.querySelector('h2'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } window.scrollTo({ top: 0 }); } else if (was) document.getElementById(was)?.focus({ preventScroll: true });
}
async function look() {
  try { ai = await api.ai(); s.error = ''; } catch (e) { s.error = e.message; }
}
// While Ollama is missing or downloads, look again now and then.
function watch() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (!box() || s.step !== 'access' || s.id !== 'ollama') return;
    const before = JSON.stringify([ai?.ollama, ai?.pull]);
    const loading = ai?.pull?.state === 'loading' && ai.pull.model;
    if (!s.busy && (!ai?.ollama.running || loading)) {
      await look();
      if (loading && ai?.pull?.state === 'done') s.model = loading;
      if (JSON.stringify([ai?.ollama, ai?.pull]) !== before && !s.busy) draw();
    }
    watch();
  }, 2000);
}
async function work(text, fn) {
  if (s.busy) return;
  const mine = s;
  s.busy = text; s.error = '';
  draw();
  try { await fn(); } catch (e) { mine.error = e.message; }
  mine.busy = '';
  draw(!mine.error);
}
function step(to) { s.step = to; s.error = ''; draw(true); watch(); }
const input = () => ({ provider: s.id, url: s.url, key: s.key, model: s.model, money: s.money && ctx.shows('money') });

export const setup = {
  html: () => `<section class="card ai-box" aria-live="polite">${html()}</section>`,
  async mount(root, c, entering) {
    ctx = c;
    if (entering) { clearTimeout(timer); s = fresh(); ai = null; draw(); }
    const el = root.querySelector('.ai-box');
    el.addEventListener('input', (e) => {
      const { id, value } = e.target;
      if (id === 'ai_key') s.key = value;
      if (id === 'ai_url') s.url = value;
    });
    el.addEventListener('change', (e) => {
      const { id, name, value, checked } = e.target;
      if (id === 'ai_models' || name === 'ai_model') s.model = value;
      if (id === 'ai_money') s.money = checked;
    });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('#ai_key, #ai_url')) { e.preventDefault(); actions.aiFind(); } });
    if (!ai) { await look(); s.money = !!ai?.now && !ai.now.local && ai.now.money; if (ai?.pull?.state === 'loading') { Object.assign(s, { where: 'local', id: 'ollama', step: 'access' }); } draw(); }
    watch();
  },
};
const actions = {
  aiAgain: async () => { await look(); draw(); },
  aiWhere: (el) => { s.where = el.dataset.to; step('which'); },
  aiProvider(el) {
    if (s.id !== el.dataset.id) Object.assign(s, { id: el.dataset.id, key: '', url: '', models: null, model: '' });
    if (ai.now?.provider === s.id) { s.model = ai.now.model; if (ai.now.url) s.url = ai.now.url; }
    step('access');
  },
  aiStep: (el) => step(el.dataset.to),
  aiWake: () => work('Opening Ollama', async () => { ai = await api.assistantDo('ai-wake'); }),
  aiPull: async (el) => { s.error = ''; await api.assistantDo('ai-pull', { model: el.dataset.id }); await look(); draw(true); watch(); },
  aiStop: async () => { await api.assistantDo('ai-stop'); await look(); if (ai?.pull?.state === 'loading') ai.pull.state = 'stopped'; draw(); },
  aiFind: () => work('Asking for the models', async () => {
    const { models } = await api.assistantDo('ai-find', input());
    s.models = models;
    if (!models.some((m) => m.id === s.model)) s.model = (models.find((m) => m.best) || models[0]).id;
    s.step = 'choose';
  }),
  aiConnect: () => work(s.where === 'local' ? 'Loading the model and testing it. This can take a minute' : 'Testing the connection', async () => {
    s.done = await api.assistantDo('ai-connect', input());
    s.key = '';
    s.step = 'done';
    toast('Connected', 'good');
  }),
};
export const setupActions = actions;
