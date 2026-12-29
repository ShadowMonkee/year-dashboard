// Vision board: pictures of where you want to be, grouped by life area.
import { esc, visible, empty } from '../lib.js';
import { icon } from '../icons.js';
import { commonActions } from '../shared.js';
import { polaroid } from '../widgets.js';

export default {
  render(ctx) {
    const s = ctx.data.settings;
    const items = ctx.data.vision_items.filter((v) => visible(v, ctx.filter)).sort((a, b) => (a.sort || 0) - (b.sort || 0) || a.id - b.id);
    const head = `<header class="page-head">
      <div><p class="eyebrow">Vision board · ${s.year}</p><h1>Where you’re headed</h1><p class="lead">Pictures of the life you are building. Tap one to edit it.</p></div>
      <div class="page-actions"><button class="btn primary" data-action="addVision">${icon('plus', 15)} Add a picture</button></div>
    </header>`;
    if (!items.length) return head + empty('Your board is empty', 'Add a picture of a place, a home, a feeling. Photos from your phone work. Without one, the card gets a painted placeholder.', '<button class="btn primary" data-action="addVision">Add the first picture</button>');
    return head + `<div class="polaroids wall">${items.map((v, i) => polaroid(v, i)).join('')}</div>`;
  },
  actions: { ...commonActions },
};
