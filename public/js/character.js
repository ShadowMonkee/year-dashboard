// The form that writes the character of the assistant (SOUL.md and the text of the person). It lives at #/assistant/character.
import { api, esc, toast, confirmBox } from './lib.js';
import { icon } from './icons.js';
import { together } from './who.js';

const MOST_FOCUS = 3;
const FOCUS = { day: 'Plan my day', goals: 'Reach my goals', habits: 'Keep my habits', home: 'Run the home', money: 'Watch the money', calm: 'Less stress', family: 'Family and friends' };
let info = null; // styles, and whether the texts were changed before
let a = null; // the answers
let text = { soul: '', person: '' };
let own = { soul: false, person: false }; // written by hand: the answers do not replace it any more
let sample = '', busy = '', error = '', timer = null, ctx = null;

const box = () => document.querySelector('.ch-box');
const opt = (name, value, label, on) => `<label class="seg-opt"><input type="radio" name="${name}" value="${value}" ${on ? 'checked' : ''}><span>${label}</span></label>`;

function html() {
  if (!info) return error ? `<section class="card"><p class="as-error" role="alert">${esc(error)}</p></section>` : '<p class="muted">Loading…</p>';
  const all = together();
  const focus = Object.entries(FOCUS).filter(([k]) => k !== 'money' || ctx.shows('money'));
  return `<form class="card ch-form" data-submit="chSave" autocomplete="off">
      <div class="field"><label for="ch_name">What is its name?</label><input id="ch_name" name="name" maxlength="30" value="${esc(a.name || '')}" placeholder="For example Alma"><small>You can leave this empty.</small></div>
      <fieldset class="field"><legend>How does it treat you?</legend><div class="ch-styles">${info.styles.map((x) => `<label class="ch-style"><input type="radio" name="style" value="${x.id}" ${a.style === x.id ? 'checked' : ''}><span><b>${esc(x.name)}</b><small>${esc(x.about)}</small></span></label>`).join('')}</div>
        ${all ? `<small>Only for ${esc(ctx.names[ctx.user])}. Everyone else chooses their own.</small>` : ''}</fieldset>
      <fieldset class="field"><legend>What should it care about most? Up to ${MOST_FOCUS}</legend><div class="ch-focus">${focus.map(([k, label]) => `<label class="ch-chip"><input type="checkbox" name="focus" value="${k}" ${(a.focus || []).includes(k) ? 'checked' : ''}><span>${label}</span></label>`).join('')}</div></fieldset>
      <fieldset class="field"><legend>How much does it say?</legend><div class="seg">${opt('talk', 'short', 'Short', a.talk !== 'more')}${opt('talk', 'more', 'A little more', a.talk === 'more')}</div></fieldset>
      <div class="field"><label for="ch_lang">Which language?</label><input id="ch_lang" name="language" maxlength="40" value="${esc(a.language || '')}" placeholder="The language you write in"></div>
      <div class="field"><label for="ch_about">What should it know about you?</label><textarea id="ch_about" name="about" rows="3" maxlength="500" placeholder="For example: I work shifts, and mornings are hard for me">${esc(a.about || '')}</textarea>${all ? `<small>${esc(ctx.names[ctx.user])} only, but everyone can read it in Settings.</small>` : ''}</div>
      <div class="field"><label for="ch_never">What should it never do?</label><textarea id="ch_never" name="never" rows="2" maxlength="300" placeholder="For example: Do not mention work on Sundays">${esc(a.never || '')}</textarea></div>
      ${all ? '<p class="muted ai-small">Everyone shares the name, the topics, the length, the language and the last answer.</p>' : ''}
    </form>
    <aside class="ch-side"><section class="card">
      <h2>Try it</h2><p class="muted">You write: “I think I will do the tax form tomorrow.”</p>
      <div class="ch-sample" aria-live="polite">${busy === 'try' ? '<div class="as-text as-dots" role="status" aria-label="Thinking"><i></i><i></i><i></i></div>' : sample ? `<div class="as-text"><p>${esc(sample)}</p></div>` : ''}</div>
      <button type="button" class="btn" data-action="chTry" ${busy ? 'disabled' : ''}>${sample ? 'Hear another answer' : 'Hear an answer'}</button>
      <details class="ch-texts"><summary>Read or change the full text</summary>
        <div class="field"><label for="ch_soul">SOUL.md, ${all ? 'for everyone' : 'its character'}</label><textarea id="ch_soul" rows="12" maxlength="20000" spellcheck="false">${esc(text.soul)}</textarea></div>
        <div class="field"><label for="ch_person">${esc(ctx.names[ctx.user])}, how it talks to you</label><textarea id="ch_person" rows="9" maxlength="20000" spellcheck="false">${esc(text.person)}</textarea></div>
        <p class="ch-own muted ai-small" ${own.soul || own.person ? '' : 'hidden'}>You changed the text by hand, so the answers do not change it any more. <button type="button" class="link" data-action="chAgain">Write it again from my answers</button></p>
      </details>
      <p class="muted ai-small">Whatever you choose, it only suggests changes. Nothing happens without a tap.</p>
      <p class="as-error" role="alert">${esc(error)}</p>
      <div class="ai-foot"><a class="btn ghost" href="#/assistant">Cancel</a><button type="button" class="btn primary" data-action="chSave" ${busy ? 'disabled' : ''}>Save and start talking</button></div>
    </section></aside>`;
}
function draw() {
  const el = box();
  if (!el) return;
  const open = el.querySelector('details')?.open;
  el.innerHTML = html();
  if (open) el.querySelector('details').open = true;
}
async function write() {
  clearTimeout(timer);
  const mine = JSON.stringify(a);
  const d = await api.assistantDo('draft', a);
  if (mine !== JSON.stringify(a)) return; // a newer answer is on its way
  for (const k of ['soul', 'person']) {
    if (own[k]) continue;
    text[k] = d[k];
    const el = document.getElementById(`ch_${k}`);
    if (el) el.value = d[k];
  }
}
const fail = (e) => { error = e.message; const el = box()?.querySelector('.ch-side .as-error'); if (el) el.textContent = error; };

export const character = {
  html: () => `<div class="ch-box">${html()}</div>`,
  async mount(root, c, entering) {
    ctx = c;
    const el = root.querySelector('.ch-box');
    el.addEventListener('input', (e) => {
      const { name, id, value } = e.target;
      if (id === 'ch_soul' || id === 'ch_person') { const k = id.slice(3); text[k] = value; own[k] = true; el.querySelector('.ch-own').hidden = false; return; }
      if (name === 'focus') {
        const on = [...el.querySelectorAll('[name=focus]:checked')];
        if (on.length > MOST_FOCUS) { e.target.checked = false; toast(`Choose up to ${MOST_FOCUS}`); return; }
        a.focus = on.map((x) => x.value);
      } else if (name) a[name] = value; else return;
      clearTimeout(timer);
      timer = setTimeout(() => write().catch(fail), 300);
    });
    if (!entering && info) return;
    [info, sample, busy, error, own] = [null, '', '', '', { soul: false, person: false }];
    draw();
    try {
      const got = await api.assistantCharacter();
      a = { style: 'warm', talk: 'short', focus: [], ...Object.fromEntries(Object.entries(got.answers).filter(([, v]) => v != null)) };
      info = got;
      await write();
    } catch (e) { error = e.message; }
    draw();
  },
};
async function save() {
  if (busy) return;
  clearTimeout(timer);
  await write();
  if (info.changed && !(await confirmBox(`This replaces the text that the assistant uses now${together() ? ', also the part for everyone' : ''}. Changes you made by hand go away.`, 'Replace'))) return;
  busy = 'save';
  try { await api.assistantDo('character', { answers: a, ...text }); } catch (e) { fail(e); return; } finally { busy = ''; }
  toast('Saved', 'good');
  location.hash = '#/assistant';
}
export const characterActions = {
  chSave: save,
  async chTry() {
    clearTimeout(timer);
    busy = 'try'; error = '';
    draw();
    try { await write(); sample = (await api.assistantDo('try', text)).text; } catch (e) { error = e.message; }
    busy = '';
    draw();
  },
  async chAgain() { own = { soul: false, person: false }; await write(); draw(); },
};
