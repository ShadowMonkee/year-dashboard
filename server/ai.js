// The connection to an AI model: on this computer (Ollama, LM Studio) or online (Claude, ChatGPT, Gemini, ...).
// data/ai.json holds the choice and the key. The key never goes back to a browser, into a backup or into the log.
// ask() takes and gives the same shapes for every provider: messages with a role and content, and tool_calls with an object of arguments.
import { readFileSync, writeFileSync, renameSync, mkdirSync, unlinkSync, existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { HttpError } from './db.js';

const OLLAMA = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';
const CTX = 16384;
const KEEP = '30m'; // after this time without a message a local model leaves the memory
const MEMORY_LIMIT = 32e9; // Ollama keeps old prompts and grows. Above this, load the model again.

// style = how the service talks. keep = the models that fit a chat. best = the first one that fits is suggested.
export const PROVIDERS = {
  ollama: { name: 'Ollama', where: 'local', style: 'ollama', url: OLLAMA },
  lmstudio: { name: 'LM Studio', where: 'local', style: 'openai', url: 'http://127.0.0.1:1234/v1', drop: /embed/i },
  claude: { name: 'Claude', by: 'Anthropic', where: 'online', style: 'anthropic', url: 'https://api.anthropic.com/v1', keys: 'https://platform.claude.com/settings/keys', plan: 'Claude Pro or Max', keep: /^claude/, best: [/sonnet/, /opus/] },
  chatgpt: { name: 'ChatGPT', by: 'OpenAI', where: 'online', style: 'responses', url: 'https://api.openai.com/v1', keys: 'https://platform.openai.com/api-keys', plan: 'ChatGPT Plus or Pro', keep: /^gpt-\d/, drop: /audio|image|realtime|transcribe|tts|live|cyber|codex|search|instruct|-pro|-chat|-\d{4}-\d{2}-\d{2}|-\d{4}$/, best: [/-sol$/, /-mini$/] },
  gemini: { name: 'Gemini', by: 'Google', where: 'online', style: 'openai', url: 'https://generativelanguage.googleapis.com/v1beta/openai', keys: 'https://aistudio.google.com/apikey', plan: 'Google AI Pro', keep: /^gemini/, drop: /embed|image|banana|tts|audio|live|transcribe|translate|robotics|computer|veo/, best: [/^gemini-\d+-neon$/, /flash$/, /helium$/] },
  grok: { name: 'Grok', by: 'xAI', where: 'online', style: 'openai', url: 'https://api.x.ai/v1', keys: 'https://console.x.ai', plan: 'SuperGrok', keep: /^grok-\d/, drop: /imagine|image|voice|multi-agent/, best: [/^grok-[\d.]+$/] },
  mistral: { name: 'Mistral', by: 'Mistral AI', where: 'online', style: 'openai', url: 'https://api.mistral.ai/v1', keys: 'https://console.mistral.ai/api-keys', plan: 'Le Chat Pro', drop: /embed|ocr|moderation|voxtral|transcribe|tts/, best: [/^mistral-medium-latest$/, /^mistral-large-latest$/] },
  openrouter: { name: 'OpenRouter', by: 'Many models with one key', where: 'online', style: 'openai', url: 'https://openrouter.ai/api/v1', keys: 'https://openrouter.ai/settings/keys', drop: /:(batch|tee|extended)$|image|audio/, best: [/^anthropic\/claude-sonnet/] },
  other: { name: 'Another service', where: 'any', style: 'openai' },
};
// Downloads for Ollama, checked with this app or from the same family. gb = download, need = memory of the computer.
const DOWNLOADS = [
  { model: 'qwen3.5:4b', gb: 3.3, need: 8, about: 'Small and quick. It misses things now and then' },
  { model: 'qwen3.5:9b', gb: 6.6, need: 16, about: 'Good for short chats and simple changes' },
  { model: 'qwen3.6:35b', gb: 22.6, need: 40, about: 'Understands the most. For a computer with a lot of memory' },
];

const line = (s, n = 180) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const isLocal = (url) => { const h = new URL(url).hostname; return h === 'localhost' || h === '[::1]' || h.endsWith('.local') || /^(127|10)\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(h); };

// Ollama can also pass messages on to its own cloud. Those models do not run at home, so the app does not offer them.
const CLOUD = /[:-]cloud$/i;

export function makeAi({ file, fetcher = fetch }) {
  // ---------- The saved choice ----------
  let conn = null;
  try { conn = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') console.error('ai.json cannot be read:', e.message); }
  if (!PROVIDERS[conn?.provider] || !conn.model) conn = null;
  if (!conn && process.env.ASSISTANT_MODEL) conn = { provider: 'ollama', model: process.env.ASSISTANT_MODEL };
  function save(next) {
    mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    writeFileSync(`${file}.tmp`, JSON.stringify(next, null, 2), { mode: 0o600 });
    renameSync(`${file}.tmp`, file);
    conn = next;
  }
  const base = (c) => (c.provider === 'other' ? c.url : PROVIDERS[c.provider].url);
  const local = (c) => PROVIDERS[c.provider].where === 'local' || (c.provider === 'other' && isLocal(c.url));
  const show = () => conn && { provider: conn.provider, name: conn.provider === 'other' ? new URL(conn.url).host : PROVIDERS[conn.provider].name, model: conn.model, url: conn.provider === 'other' ? conn.url : undefined, local: local(conn), money: local(conn) || !!conn.money, hasKey: !!conn.key };

  // What a person typed becomes a connection. An empty key means the saved one, but only for the same address.
  function wanted({ provider, url, key, model, money }) {
    const p = Object.hasOwn(PROVIDERS, provider || '') && PROVIDERS[provider];
    if (!p) throw new HttpError(400, 'Choose a provider first.');
    const c = { provider };
    if (provider === 'other') {
      let u;
      try { u = new URL(String(url || '').trim()); } catch { throw new HttpError(400, 'Type the full address, for example http://localhost:8080/v1.'); }
      if (!/^https?:$/.test(u.protocol) || u.username || u.password) throw new HttpError(400, 'The address must start with http:// or https://.');
      if (u.protocol === 'http:' && !isLocal(u.href)) throw new HttpError(400, 'An online service needs an address that starts with https://. Without it, others could read your data on the way.');
      c.url = (u.origin + u.pathname).replace(/\/+(chat\/completions\/?)?$/, '');
    }
    const typed = String(key || '').trim();
    if (typed.length > 500 || /[^\x21-\x7e]/.test(typed)) throw new HttpError(400, 'This does not look like a key. Copy it again, without spaces.');
    if (typed) c.key = typed; else if (conn?.key && conn.provider === provider && base(conn) === base(c)) c.key = conn.key;
    if (p.where === 'online' && !c.key) throw new HttpError(400, 'Paste your key first.');
    if (model) c.model = line(model, 200);
    if (provider === 'ollama' && CLOUD.test(c.model || '')) throw new HttpError(400, 'This model runs in the cloud of Ollama, not on your computer. Choose another one.');
    if (money) c.money = true;
    return c;
  }

  // ---------- Requests ----------
  const hide = (text, key) => (key ? String(text).replaceAll(key, '…') : String(text));
  async function http(c, route, body, ms) {
    const p = PROVIDERS[c.provider];
    const headers = { 'Content-Type': 'application/json' };
    if (p.style === 'anthropic') Object.assign(headers, { 'x-api-key': c.key, 'anthropic-version': '2023-06-01' }); else if (c.key) headers.Authorization = `Bearer ${c.key}`;
    const name = c.provider === 'other' ? 'The service' : p.name;
    let r;
    try { r = await fetcher(`${base(c)}/${route}`, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(ms) }); } catch (e) {
      if (e.name === 'TimeoutError') throw new HttpError(504, `${name} took too long. Try again.`);
      throw new HttpError(503, local(c) ? `${name} does not answer. Open it on the computer that runs this app, and switch its server on.` : `I cannot reach ${name}. Check the internet connection, then try again.`);
    }
    const out = await r.json().catch(() => null);
    if (r.ok && out && !out.error) return out;
    const said = line(hide(typeof out?.error === 'string' ? out.error : out?.error?.message || out?.message || out?.detail || '', c.key));
    const err = (status, text, from = r.status) => Object.assign(new HttpError(status, text), { from });
    if (r.status === 401 || r.status === 403 || (r.status === 400 && /api[ _-]?key/i.test(said))) throw err(502, r.status === 403 ? `${name} refuses this key for this. Check what the key is allowed to do.` : `${name} does not accept the key. Copy it again, or make a new one.`, 401);
    if (r.status === 402 || /insufficient_quota|billing|credit balance|exceeded your current quota/i.test(`${out?.error?.code} ${said}`)) throw err(502, `Your account at ${name} has no credit left. Add some on their website, then try again.`, 402);
    if (r.status === 429) throw err(502, `${name} gets too many requests from your account now. Wait a minute, then try again.`);
    if (r.status === 404 && c.model) throw err(502, `${name} does not have the model ${c.model} for you. Choose another one.`);
    if (r.status >= 500) throw err(502, `${name} has a problem at the moment. Try again later.`);
    throw err(502, `${name} could not answer${said ? `: ${said}` : '. Try again.'}`);
  }
  // Models differ in what they accept. When one refuses an extra setting, the request goes again without the extras.
  async function patient(c, route, body, extras, ms) {
    try { return await http(c, route, { ...body, ...extras }, ms); } catch (e) {
      if (e.from !== 400 && e.from !== 422) throw e;
      return http(c, route, body, ms);
    }
  }

  // ---------- The ways to talk ----------
  const args = (a) => { if (a && typeof a === 'object') return a; try { const x = JSON.parse(a || '{}'); return x && typeof x === 'object' ? x : {}; } catch { return {}; } };
  const calls = (list) => list.map((x) => ({ function: { name: x.name, arguments: args(x.arguments) } }));
  const fns = (tools) => tools.map((t) => t.function);
  const ROOM = 6000; // online models think first, and their thoughts count too
  const NO = 'I cannot answer this one. Say it in another way?';
  const talk = {
    async anthropic(c, { messages, tools, ms }) {
      const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
      const out = await patient(c, 'messages', { model: c.model, max_tokens: ROOM, system, messages: messages.filter((m) => m.role !== 'system'), ...(tools && { tools: fns(tools).map((f) => ({ name: f.name, description: f.description, input_schema: f.parameters })) }) }, { output_config: { effort: 'low' } }, ms);
      const parts = out.content || [];
      return { content: out.stop_reason === 'refusal' ? NO : parts.filter((x) => x.type === 'text').map((x) => x.text).join(''), tool_calls: calls(parts.filter((x) => x.type === 'tool_use').map((x) => ({ name: x.name, arguments: x.input }))) };
    },
    async responses(c, { messages, tools, ms }) {
      const instructions = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
      const out = await patient(c, 'responses', { model: c.model, instructions, input: messages.filter((m) => m.role !== 'system'), store: false, max_output_tokens: ROOM, ...(tools && { tools: fns(tools).map((f) => ({ type: 'function', ...f, strict: false })) }) }, { reasoning: { effort: 'low' } }, ms);
      const parts = out.output || [];
      const text = parts.filter((x) => x.type === 'message').flatMap((x) => x.content || []);
      return { content: text.map((x) => x.text || x.refusal || '').join(''), tool_calls: calls(parts.filter((x) => x.type === 'function_call')) };
    },
    async openai(c, { messages, tools, temperature, ms }) {
      const out = await patient(c, 'chat/completions', { model: c.model, messages, stream: false, ...(tools && { tools }) }, { max_tokens: ROOM, ...(local(c) ? { temperature } : { ...(c.provider !== 'mistral' && { reasoning_effort: 'low' }) }) }, ms);
      const m = out.choices?.[0]?.message || {};
      return { content: Array.isArray(m.content) ? m.content.map((x) => (x.type === 'text' ? x.text : '')).join('') : m.content || m.refusal || '', tool_calls: calls((m.tool_calls || []).map((x) => x.function || {})) };
    },
    async ollama(c, { messages, tools, words, temperature, ms }) {
      const m = (await ollama('chat', { model: c.model, think: false, stream: false, keep_alive: KEEP, tools, messages, options: { num_ctx: CTX, num_predict: words, temperature } }, ms)).message || {};
      return { content: m.content || '', tool_calls: calls((m.tool_calls || []).map((x) => x.function || {})) };
    },
  };

  // ---------- Ollama ----------
  // After a restart of the Mac, Ollama may not run yet. Then open it, without a window.
  const canOpen = () => !process.env.OLLAMA_URL && process.platform === 'darwin' && fetcher === fetch;
  async function wake() {
    if (!canOpen()) return false;
    await new Promise((done) => execFile('/usr/bin/open', ['-g', '-j', '-a', 'Ollama'], done));
    for (let i = 0; i < 15; i++) {
      await new Promise((done) => setTimeout(done, 1000));
      if (await version()) return true;
    }
    return false;
  }
  async function version() { try { return (await (await fetcher(`${OLLAMA}/api/version`, { signal: AbortSignal.timeout(1500) })).json()).version || 'yes'; } catch { return null; } }
  async function ollama(route, body, ms = 90000, again = false) {
    let r;
    try { r = await fetcher(`${OLLAMA}/api/${route}`, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), signal: AbortSignal.timeout(ms) }); } catch (e) {
      if (e.name === 'TimeoutError') throw new HttpError(504, 'The assistant took too long. Try again.');
      if (!again && await wake()) return ollama(route, body, ms, true);
      throw new HttpError(503, 'The assistant is asleep: Ollama does not run. Open the Ollama app on the computer that runs this app, then try again.');
    }
    const out = await r.json().catch(() => ({}));
    if (r.status === 404) throw new HttpError(503, `Ollama does not have the model ${body?.model || ''} any more. Choose one in Settings › Assistant.`);
    if (!r.ok || out.error) { console.error('Ollama:', r.status, out.error); throw new HttpError(502, 'The assistant could not answer. Try again.'); }
    return out;
  }
  // When nobody has written for a while: is the model too big by now? Then start it fresh.
  async function slim() {
    if (conn?.provider !== 'ollama') return;
    const { model } = conn;
    try {
      const m = (await ollama('ps', null, 5000)).models?.find((x) => x.name === model);
      if (!m || m.size < MEMORY_LIMIT) return;
      await ollama('generate', { model, keep_alive: 0 });
      await load();
    } catch (e) { console.error('Assistant memory:', e.message); }
  }
  let used = 0;
  let timer = null;
  const need = () => { if (!conn) throw new HttpError(409, 'The assistant is not connected yet. Open the Assistant page to connect it.'); return conn; };
  const load = async () => { if (need().provider === 'ollama') await ollama('generate', { model: conn.model, keep_alive: KEEP, options: { num_ctx: CTX } }); };
  async function ask(messages, { tools, words = 500, temperature, ms = 90000 } = {}, c = need()) {
    used++;
    clearTimeout(timer);
    try { return await talk[PROVIDERS[c.provider].style](c, { messages, tools, words, temperature, ms }); } finally {
      if (!--used) { timer = setTimeout(slim, 90000); timer.unref?.(); }
    }
  }

  // ---------- The download of a model ----------
  let pull = null; // { model, percent, state: 'loading' | 'done' | 'failed' | 'stopped', error }
  let stop = null;
  async function download(model) {
    const mine = { model, percent: 0, state: 'loading' };
    pull = mine;
    stop = new AbortController();
    const parts = new Map();
    try {
      const r = await fetcher(`${OLLAMA}/api/pull`, { method: 'POST', body: JSON.stringify({ model }), signal: stop.signal });
      let rest = '';
      let last = {};
      const decode = new TextDecoder();
      const read = (text) => {
        if (!text.trim()) return;
        last = JSON.parse(text);
        if (last.error) throw new Error(last.error);
        if (last.total) parts.set(last.digest, [last.completed || 0, last.total]);
        const sum = (i) => [...parts.values()].reduce((a, x) => a + x[i], 0);
        if (sum(1)) mine.percent = Math.max(mine.percent, Math.min(99, Math.floor((sum(0) / sum(1)) * 100)));
      };
      for await (const chunk of r.body) { const lines = (rest + decode.decode(chunk, { stream: true })).split('\n'); rest = lines.pop(); lines.forEach(read); }
      read(rest);
      if (last.status !== 'success') throw new Error('The download ended too early.');
      Object.assign(mine, { percent: 100, state: 'done' });
    } catch (e) {
      Object.assign(mine, e.name === 'AbortError' ? { state: 'stopped' } : { state: 'failed', error: `The download did not work: ${line(e.message)}` });
    }
  }

  // ---------- Models ----------
  async function models(c) {
    const p = PROVIDERS[c.provider];
    if (c.provider === 'ollama') {
      const list = (await ollama('tags', null, 8000)).models || [];
      return list.filter((m) => !CLOUD.test(m.name) && !m.remote_host).filter((m) => !m.capabilities || m.capabilities.includes('completion')).map((m) => ({ id: m.name, gb: Math.round(m.size / 1e8) / 10, tools: !m.capabilities || m.capabilities.includes('tools') })).sort((a, b) => b.tools - a.tools || a.gb - b.gb);
    }
    if (c.provider === 'openrouter') await http(c, 'key', null, 15000); // their list is public, so it does not check the key
    const out = await http(c, c.provider === 'claude' ? 'models?limit=100' : 'models', null, 20000);
    const when = (m) => (m.created_at ? Date.parse(m.created_at) / 1000 : Number(m.created) || 0);
    const list = (Array.isArray(out) ? out : out.data || out.models || [])
      .filter((m) => m.capabilities?.function_calling !== false && m.capabilities?.completion_chat !== false && (!m.supported_parameters || m.supported_parameters.includes('tools')))
      .map((m) => ({ id: String(m.id || m.name || '').replace(/^models\//, ''), name: m.display_name || (c.provider === 'openrouter' ? m.name : undefined), when: when(m) }))
      .filter((m) => m.id && (!p.keep || p.keep.test(m.id)) && !p.drop?.test(m.id))
      .sort((a, b) => b.when - a.when || b.id.localeCompare(a.id, 'en', { numeric: true }));
    const seen = new Set();
    const only = list.filter((m) => !seen.has(m.id) && seen.add(m.id));
    const best = (p.best || []).map((x) => only.find((m) => x.test(m.id))).find(Boolean) || only[0];
    return only.map(({ id, name }) => ({ id, name, best: id === best?.id || undefined, tools: true }));
  }

  return {
    ask, load, show,
    // money: may the model see the numbers of the Money page? A local model may. An online one only when somebody said so.
    money: () => !!show()?.money,
    async state() {
      const running = await version();
      const list = running ? await models({ provider: 'ollama' }).catch(() => []) : [];
      const memory = Math.round(os.totalmem() / 2 ** 30);
      const fits = DOWNLOADS.filter((x) => x.need <= memory);
      return {
        now: show(), pull,
        providers: Object.entries(PROVIDERS).map(([id, { name, by, where, keys, plan }]) => ({ id, name, by, where, keys, plan })),
        ollama: { running: !!running, installed: !!running || (canOpen() && existsSync('/Applications/Ollama.app')), models: list, memory, downloads: DOWNLOADS.map((x) => ({ ...x, have: list.some((m) => m.id === x.model), fits: x.need <= memory, best: x === (fits.at(-1) || DOWNLOADS[0]) })) },
      };
    },
    async wake() { if (!(await version()) && !(await wake())) throw new HttpError(503, 'Ollama did not open. Open the app yourself, then come back.'); },
    find: async (input) => { const c = wanted(input); const list = await models(c); if (!list.length) throw new HttpError(502, 'This service shows no model for a chat. Load or download a model there first.'); return { models: list }; },
    pull(model) {
      if (!/^[\w.-]+(\/[\w.-]+)*(:[\w.-]+)?$/.test(model || '') || model.length > 200 || CLOUD.test(model)) throw new HttpError(400, 'This is not a model name. Example: qwen3.5:9b');
      if (pull?.state === 'loading') throw new HttpError(409, `The app already downloads ${pull.model}.`);
      download(model);
      return pull;
    },
    stopPull() { stop?.abort(); },
    // Saves the choice, after a real question to the model. tools = it can make cards.
    async connect(input, tool) {
      const c = wanted(input);
      if (!c.model) throw new HttpError(400, 'Choose a model first.');
      const out = await ask([{ role: 'system', content: 'You turn a message into tool calls for a home app. Call the tool that fits.' }, { role: 'user', content: 'Put milk on the grocery list.' }], { tools: [tool], words: 200, temperature: 0, ms: 240000 }, c);
      if (!out.content && !out.tool_calls.length) throw new HttpError(502, 'The model sent an empty answer. Choose another model.');
      save(c);
      return { now: show(), tools: out.tool_calls.some((x) => x.function.name === tool.function.name) };
    },
    setMoney(on) { save({ ...need(), money: !!on }); return show(); },
    disconnect() { conn = null; if (existsSync(file)) unlinkSync(file); },
  };
}
