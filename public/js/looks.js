// The looks, as small dials. The choice belongs to this device.
import { esc } from './lib.js';

export const lookPicks = (big = false) => `<div class="looks ${big ? 'big' : ''}" role="radiogroup" aria-label="Look of the app">${Object.entries(window.look.PALETTES).map(([k, [name, about, , c1, c2]]) =>
  `<button type="button" role="radio" class="look" data-global="look" data-look="${esc(k)}" aria-checked="${window.look.now() === k}" title="${esc(name)}" ${c1 ? `style="--c1:${esc(c1)};--c2:${esc(c2)}"` : ''}><i></i>${big ? `<span><b>${esc(name)}</b><small>${esc(about)}</small></span>` : `<span class="sr">${esc(name)}</span>`}</button>`).join('')}</div>`;
export const showLook = () => document.querySelectorAll('[data-look]').forEach((b) => b.setAttribute('aria-checked', window.look.now() === b.dataset.look));
