// The chat with the assistant. It suggests changes as cards. Only a tap on a card changes something.
import { api, esc, toast, confirmBox } from '../lib.js';
import { icon } from '../icons.js';
import { setup, setupActions } from '../ai-setup.js';
import { character, characterActions } from '../character.js';

const st = { chat: null, sending: '', error: '', draft: '', opened: false }; // one person per page load: another sign-in loads the page again

function words(text) {
  const out = [];
  for (const line of text.split('\n')) {
    const m = /^\s*(\d+)[.)] (.*)/.exec(line);
    const last = out.at(-1);
    if (m) { if (Array.isArray(last)) last.push(m[2]); else out.push([m[2]]); } else if (line.trim()) out.push(line.trim());
  }
  const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  return out.map((x) => (Array.isArray(x) ? `<ol>${x.map((s) => `<li>${rich(s)}</li>`).join('')}</ol>` : `<p>${rich(x)}</p>`)).join('');
}

function card(c) {
  const state = { done: 'Done', dismissed: 'Not changed', undone: 'Undone' }[c.status];
  return `<div class="as-card is-${c.status}${c.danger ? ' is-danger' : ''}">
    <div class="as-what"><b>${esc(c.title)}</b>${c.detail ? `<small>${esc(c.detail)}</small>` : ''}${c.problem ? `<small class="as-bad" role="alert">${esc(c.problem)}</small>` : ''}</div>
    ${c.status === 'open' ? `<div class="as-acts"><button class="btn small ghost" data-action="asNo" data-id="${c.id}">No</button><button class="btn small ${c.danger ? 'danger' : 'primary'}" data-action="asYes" data-id="${c.id}">${c.danger ? 'Delete' : 'Confirm'}</button></div>`
    : `<div class="as-acts"><span class="as-state">${c.status === 'done' ? icon('check', 15) : ''}${state}</span>${c.status === 'done' ? `<button class="link" data-action="asUndo" data-id="${c.id}">Undo</button>` : ''}</div>`}</div>`;
}

function message(m) {
  const open = m.cards.filter((c) => c.status === 'open' && !c.danger);
  return `<div class="as-msg as-${m.role}">${m.text ? `<div class="as-text">${m.role === 'user' ? `<p>${esc(m.text)}</p>` : words(m.text)}</div>` : ''}
    ${m.cards.map(card).join('')}
    ${open.length > 1 ? `<button class="btn small as-all" data-action="asYes" data-id="${open.map((c) => c.id).join(',')}">Confirm all ${open.length}</button>` : ''}
    ${m.steps ? `<button class="btn small as-all" data-action="asSteps" data-id="${m.id}" ${st.sending ? 'disabled' : ''}>${icon('plus', 14)} Turn into cards</button>` : ''}</div>`;
}

const waiting = () => st.sending || st.chat?.busy;
function list() {
  const msgs = st.chat?.messages || [];
  return `${msgs.map(message).join('')}
    ${st.sending && st.sending !== '…' ? `<div class="as-msg as-user"><div class="as-text"><p>${esc(st.sending)}</p></div></div>` : ''}
    ${waiting() ? '<div class="as-msg as-assistant"><div class="as-text as-dots" role="status" aria-label="Thinking"><i></i><i></i><i></i></div></div>' : ''}
    ${st.error ? `<p class="as-error" role="alert">${esc(st.error)}</p>` : ''}
    ${!msgs.length && !waiting() && !st.error ? '<p class="muted center">Write what is on your mind.</p>' : ''}`;
}
function draw(down = true) {
  const el = document.querySelector('.as-list');
  if (!el) return;
  el.innerHTML = list();
  const send = document.querySelector('.as-bar button');
  if (send) send.disabled = !!waiting();
  if (down) window.scrollTo({ top: document.documentElement.scrollHeight });
}

// Runs one request, with the dots while it waits.
async function run(action, body, shown = '…') {
  st.sending = shown;
  st.error = '';
  draw();
  try { st.chat = await api.assistantDo(action, body); return true; } catch (e) { st.error = e.message; return false; } finally { st.sending = ''; draw(); }
}

async function start(ctx) {
  try { st.chat = await api.assistant(); } catch (e) { st.error = e.message; draw(); return; }
  if (!st.chat.ai) { ctx.render(); return; } // not connected: the page now shows the button
  if (ctx.state.aiDrawn !== JSON.stringify([st.chat.ai, st.chat.called])) ctx.render();
  if (st.chat.busy) { draw(); setTimeout(() => { if (document.querySelector('.as-list') && !st.sending) start(ctx); }, 2000); return; }
  if (st.opened) { draw(); return; }
  st.opened = true;
  // An empty chat starts with the assistant. An older one only wakes the model.
  if (!st.chat.messages.length) await run('open'); else { draw(); api.assistantDo('open').catch(() => {}); }
}

async function send(ctx, box) {
  const text = box.value.trim();
  if (!text || waiting()) return;
  box.value = '';
  st.draft = '';
  grow(box);
  if (!(await run('say', { text }, text))) {
    st.draft = text;
    const now = document.querySelector('.as-bar textarea');
    if (now && !now.value) { now.value = text; grow(now); }
  }
}
function grow(box) { box.style.height = 'auto'; box.style.height = `${Math.min(box.scrollHeight, 140)}px`; }

// A tap on a card. The rest of the app loads the new data.
async function tap(action, body, ctx) {
  st.chat = await api.assistantDo(action, body);
  draw(false);
  await ctx.refresh();
}

// #/assistant/connect and #/assistant/character are pages of their own.
const part = () => ({ connect: setup, character })[location.hash.split('/')[2]];
const HEAD = { connect: ['Connect an AI', ''], character: ['Create your assistant', 'Answer a few questions. The app writes the text (SOUL.md) that gives your assistant its character.'] };
const intro = () => `<section class="card ai-welcome">${icon('chat', 34)}<h2>Your assistant needs an AI first</h2>
  <p>Ask what fits into today, break down a big task, or say “dentist on Friday at ten”. The assistant suggests the change, and you confirm it with a tap.</p>
  <p class="muted">Choose an AI on this computer, such as Ollama, or an online one, such as Claude, ChatGPT, Gemini or Grok. The app guides you through it.</p>
  <a class="btn primary" href="#/assistant/connect">Connect to an AI</a></section>`;

export default {
  render(ctx) {
    const sub = part();
    if (sub) { const [title, lead] = HEAD[location.hash.split('/')[2]]; return `<header class="page-head"><div><h1>${title}</h1>${lead ? `<p class="lead">${lead}</p>` : ''}</div>${st.chat?.ai ? '<a class="btn small ghost" href="#/assistant">Back to the chat</a>' : ''}</header>${sub.html()}`; }
    const ai = st.chat?.ai;
    if (st.chat && !ai) return `<header class="page-head"><div><h1>Assistant</h1></div></header>${intro()}`;
    ctx.state.aiDrawn = JSON.stringify([ai, st.chat?.called]);
    return `<header class="page-head as-head"><div><p class="eyebrow">Private chat of ${esc(ctx.names[ctx.user])}</p><h1>${esc(st.chat?.called || 'Assistant')}</h1>${ai ? `<p class="as-via">${ai.local ? `${esc(ai.name)}, at home. Nothing goes online` : `Answers come from ${esc(ai.name)}, online`}</p>` : ''}</div><div class="as-tools"><a class="btn small ghost" href="#/assistant/character">Character</a><button class="btn small ghost" data-action="asClear">New chat</button></div></header>
    <section class="as-chat"><div class="as-list" aria-live="polite">${list()}</div>
    <form class="as-bar" data-submit="asSend"><textarea rows="1" maxlength="2000" enterkeyhint="send" placeholder="Write or dictate" aria-label="Message">${esc(st.draft)}</textarea><button class="as-send" aria-label="Send">${icon('arrowUp', 21)}</button></form></section>`;
  },
  mount(root, ctx) {
    const enter = root.classList.contains('enter');
    const sub = part();
    if (sub) { st.opened = false; if (!st.chat?.ai) st.chat = null; sub.mount(root, ctx, enter); return; }
    if (st.chat && !st.chat.ai) { if (enter) start(ctx); return; }
    const box = root.querySelector('.as-bar textarea');
    grow(box);
    box.addEventListener('input', () => { st.draft = box.value; grow(box); });
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(ctx, box); } });
    box.addEventListener('focus', () => setTimeout(() => window.scrollTo({ top: document.documentElement.scrollHeight }), 350)); // after the keyboard came up
    if (matchMedia('(pointer: fine)').matches && root.classList.contains('enter')) box.focus();
    if (!st.sending && (root.classList.contains('enter') || !st.chat)) start(ctx);
  },
  actions: {
    ...setupActions, ...characterActions,
    asSend: (form, ctx) => send(ctx, form.querySelector('textarea')),
    asYes: (el, ctx) => { el.disabled = true; return tap('confirm', { cards: el.dataset.id.split(',') }, ctx); },
    asNo: (el, ctx) => tap('dismiss', { cards: [el.dataset.id] }, ctx),
    asUndo: async (el, ctx) => { await tap('undo', { card: el.dataset.id }, ctx); toast('Undone', 'good'); },
    asSteps: (el) => { if (!waiting()) return run('steps', { message: el.dataset.id }); },
    async asClear() {
      if (waiting()) return;
      if (st.chat?.messages.some((m) => m.cards.some((c) => c.status === 'open')) && !(await confirmBox('Start a new chat? Cards that you did not confirm go away.', 'New chat'))) return;
      st.chat = await api.assistantDo('clear');
      await run('open');
    },
  },
};
