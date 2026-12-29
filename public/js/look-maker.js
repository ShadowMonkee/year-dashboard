// The look maker: five colours on one side, a sample page on the other. The page changes while you type.
import { api, esc, toast, confirmBox } from './lib.js';
import { icon } from './icons.js';
import { samplePage } from './sample.js';

export const MOST_LOOKS = 2;
const COLORS = [
  ['page', 'Page', 'Behind everything'],
  ['cards', 'Cards', 'The boxes on the page'],
  ['text', 'Text', 'Words and numbers'],
  ['accent', 'Buttons', 'Buttons, icons and the hand of the dial'],
  ['dial', 'Dial', 'The large watch. It always stays dark'],
];

export function lookMaker(ctx, old) {
  const { look } = window;
  const start = look.START[look.now()] || look.own().find((x) => x.id === look.now())?.colors || look.START.sapphire;
  const colors = { ...(old?.colors || start) };
  const dlg = document.createElement('dialog');
  dlg.className = 'modal lm';
  dlg.innerHTML = `<form class="lm-form" novalidate>
      <header class="modal-head"><h2>${old ? 'Change your look' : 'Make your own look'}</h2><button type="button" class="icon-btn" data-close aria-label="Close">${icon('close', 18)}</button></header>
      <div class="lm-fields">
        <div class="field"><label for="lm_name">Name</label><input id="lm_name" name="name" maxlength="24" value="${esc(old?.name || '')}" placeholder="For example Sunset" autocomplete="off"></div>
        <div class="lm-start"><span>Start from</span>${Object.keys(look.START).map((k) => `<button type="button" class="chip-btn" data-start="${k}">${look.PALETTES[k][0]}</button>`).join('')}</div>
        ${COLORS.map(([k, label, about]) => `<div class="field lm-color"><label for="lm_${k}">${label}</label>
          <div class="lm-pair"><input type="color" name="${k}-pick" aria-label="${label}: choose a colour"><input id="lm_${k}" name="${k}" class="lm-code" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="lm_${k}_about"></div>
          <small id="lm_${k}_about">${about}</small></div>`).join('')}
        <p class="lm-help">Tap a square to choose a colour, or type a code: <code>#1d3a6b</code> or <code>rgb(29, 58, 107)</code>.</p>
      </div>
      <div class="lm-foot">
        <div class="lm-warn" role="status"></div>
        <p class="form-error" role="alert"></p>
        <footer class="modal-actions">${old ? '<button type="button" class="btn ghost danger-text" data-delete>Delete</button>' : ''}<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="submit" class="btn primary">Save look</button></footer>
      </div>
    </form>
    <div class="lm-stage"><iframe title="Sample page in your colours" tabindex="-1"></iframe></div>`;
  document.body.appendChild(dlg);
  const form = dlg.querySelector('form'), stage = dlg.querySelector('.lm-stage'), frame = dlg.querySelector('iframe');
  const warn = dlg.querySelector('.lm-warn'), error = dlg.querySelector('.form-error');
  const about = (k) => dlg.querySelector(`#lm_${k}_about`);

  // Text and buttons must be readable on both surfaces.
  const weak = (k, min) => Math.min(look.contrast(colors[k], colors.page), look.contrast(colors[k], colors.cards)) < min;
  function show() {
    const { base, vars } = look.derive(colors);
    const doc = frame.contentDocument?.documentElement;
    if (doc) look.paint(doc, base, vars);
    const bad = weak('text', 4.5) ? 'text' : weak('accent', 3) ? 'accent' : '';
    warn.innerHTML = bad ? `<span>${bad === 'text' ? 'The text is hard to read on this page or its cards.' : 'The buttons are hard to see on this page or its cards.'}</span><button type="button" class="btn small" data-fix="${bad}">Fix it</button>` : '';
    dlg.classList.toggle('has-warn', !!bad);
  }
  const mark = (k, ok) => {
    const input = form.elements[k];
    input.setAttribute('aria-invalid', !ok);
    about(k).textContent = ok ? COLORS.find((c) => c[0] === k)[2] : 'Not a colour code yet. Example: #1d3a6b';
  };
  const write = (k, hex) => { colors[k] = hex; form.elements[k].value = hex; form.elements[`${k}-pick`].value = hex; mark(k, true); };
  const writeAll = (from) => { for (const [k] of COLORS) write(k, from[k]); show(); };

  form.addEventListener('input', (e) => {
    const { name, value } = e.target;
    error.textContent = '';
    if (name.endsWith('-pick')) { write(name.slice(0, -5), value); show(); return; }
    if (!(name in colors)) return;
    const hex = look.parse(value);
    if (!hex) return; // still typing: the sample keeps the last good colour
    colors[name] = hex;
    form.elements[`${name}-pick`].value = hex;
    mark(name, true);
    show();
  });
  form.addEventListener('change', (e) => { if (e.target.name in colors) mark(e.target.name, !!look.parse(e.target.value)); });

  // The sample is as wide as a real screen, and gets smaller to fit.
  const fit = () => {
    const w = stage.clientWidth, wide = w > 560 ? 1240 : 540;
    const scale = w / wide;
    frame.style.width = `${wide}px`;
    frame.style.height = `${Math.ceil(stage.clientHeight / scale)}px`;
    frame.style.transform = `scale(${scale})`;
  };
  const watch = new ResizeObserver(fit);
  watch.observe(stage);
  frame.addEventListener('load', () => { show(); stage.classList.add('ready'); });
  frame.srcdoc = samplePage(ctx);

  const close = () => { watch.disconnect(); dlg.close(); dlg.remove(); };
  dlg.addEventListener('cancel', (e) => { if (e.target !== dlg) return; e.preventDefault(); close(); });
  // Another person may have saved a look in the meantime, so start from the newest list.
  const save = async (change) => {
    const { settings } = await api.all();
    await api.saveSettings({ looks: change(settings.looks || []) });
  };
  dlg.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('close' in b.dataset) close();
    if (b.dataset.start) writeAll(look.START[b.dataset.start]);
    if (b.dataset.fix) { write(b.dataset.fix, look.readable(colors[b.dataset.fix], [colors.page, colors.cards], b.dataset.fix === 'text' ? 7 : 3)); show(); }
    if ('delete' in b.dataset) {
      if (!(await confirmBox(`Delete the look "${old.name}"? Devices that use it go back to Sapphire.`))) return;
      try { await save((list) => list.filter((x) => x.id !== old.id)); close(); await ctx.refresh(); toast('Look deleted'); } catch (err) { error.textContent = err.message; }
    }
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const wrong = COLORS.find(([k]) => !look.parse(form.elements[k].value));
    if (wrong) { mark(wrong[0], false); form.elements[wrong[0]].focus(); return; }
    if (weak('text', 3)) { error.textContent = 'Nobody could read this text. Tap Fix it, or choose another text colour.'; return; }
    const name = form.elements.name.value.trim();
    if (!name) { error.textContent = 'Give your look a name.'; form.elements.name.focus(); return; }
    const mine = { id: old?.id || `own-${Date.now().toString(36)}`, name, colors: { ...colors } };
    const btn = form.querySelector('[type=submit]');
    btn.disabled = true;
    try {
      await save((list) => (list.some((x) => x.id === mine.id) ? list.map((x) => (x.id === mine.id ? mine : x)) : [...list, mine]));
      close();
      await ctx.refresh();
      if (!old) { look.choose(mine.id); ctx.render(); }
      toast(old ? 'Look saved' : `This device now uses ${name}`, 'good');
    } catch (err) { error.textContent = err.message; btn.disabled = false; }
  });

  writeAll(colors);
  dlg.showModal();
  fit();
}
