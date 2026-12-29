// Notes: sort the thoughts you caught, and keep the ones worth keeping.
import { api, esc, visible, chip, linkify, confirmBox, empty, fmtRelative, ds, toast, today } from '../lib.js';
import { icon } from '../icons.js';
import { commonActions } from '../shared.js';
import { noteForm, captureForm, taskForm, eventForm, bucketForm, giftForm } from '../forms.js';

const find = (ctx, el) => ctx.data.notes.find((n) => n.id === Number(el.dataset.id));
const day = (iso) => (iso ? fmtRelative(ds(new Date(iso))) : '');

// First line becomes the title, the rest becomes notes.
function split(n) {
  const [first, ...rest] = String(n.body || '').split('\n');
  return { title: n.title || first.trim(), notes: n.title ? n.body : rest.join('\n').trim() };
}

export default {
  render(ctx) {
    const inbox = ctx.d.inbox(ctx.filter);
    const notes = ctx.data.notes.filter((n) => n.status === 'kept' && visible(n, ctx.filter))
      .sort((a, b) => b.pinned - a.pinned || (b.updated_at || '').localeCompare(a.updated_at || ''));
    const btn = (n, to, ic, label) => `<button class="btn small" data-action="sortThought" data-to="${to}" data-id="${n.id}">${icon(ic, 14)} ${label}</button>`;
    return `<header class="page-head">
      <div><p class="eyebrow">Notes</p><h1>Out of your head</h1><p class="lead">Catch a thought on any page. Decide here what it becomes.</p></div>
      <div class="page-actions"><button class="btn" data-action="capture">Catch a thought</button><button class="btn primary" data-action="addNote">${icon('plus', 15)} New note</button></div>
    </header>
    <div class="bento">
      <section class="card c12">
        <header class="card-head"><div><h2>To sort</h2><p class="sub">${inbox.length ? `${inbox.length} thought${inbox.length === 1 ? '' : 's'} waiting` : 'Nothing waiting'}</p></div></header>
        ${inbox.length ? `<ul class="nt-inbox">${inbox.map((n) => `<li>
          <div class="nt-text"><p>${linkify(n.body)}</p><small>${esc(day(n.created_at))} ${chip(n.owner, ctx.names)}</small></div>
          <div class="nt-sort">${btn(n, 'task', 'check', 'Task')}${btn(n, 'event', 'calendar', 'Event')}${btn(n, 'grocery', 'cart', 'Grocery')}${ctx.shows('bucket') ? btn(n, 'bucket', 'lantern', 'Someday') : ''}${ctx.shows('people') && ctx.data.people.length ? btn(n, 'gift', 'gift', 'Gift') : ''}${btn(n, 'note', 'note', 'Keep')}<button class="icon-btn small" data-action="deleteThought" data-id="${n.id}" aria-label="Delete this thought">${icon('trash', 16)}</button></div>
        </li>`).join('')}</ul>` : '<p class="muted">Your inbox is clear. New thoughts land here.</p>'}
      </section>
    </div>
    ${notes.length ? `<div class="nt-wall">${notes.map((n) => `<article class="nt-note ${n.color ? `c-${esc(n.color)}` : ''}" data-action="editNote" data-id="${n.id}">
        <header>${n.title ? `<h3>${esc(n.title)}</h3>` : '<span class="grow"></span>'}<button class="icon-btn small ${n.pinned ? 'on' : ''}" data-action="pinNote" data-id="${n.id}" aria-pressed="${n.pinned}" aria-label="Pin">${icon('pin', 15)}</button></header>
        ${n.body ? `<p>${linkify(n.body)}</p>` : ''}
        <footer><small>${esc(day(n.updated_at))}</small>${chip(n.owner, ctx.names)}<button class="icon-btn small" data-action="editNote" data-id="${n.id}" aria-label="Edit note">${icon('pen', 15)}</button></footer>
      </article>`).join('')}</div>`
      : empty('No notes yet', 'Door codes, shirt sizes, gift ideas, the name of that restaurant. Keep them here.', '<button class="btn" data-action="addNote">Write a note</button>')}`;
  },
  actions: {
    ...commonActions,
    capture: (el, ctx) => captureForm(ctx),
    addNote: (el, ctx) => noteForm(ctx),
    editNote: (el, ctx) => noteForm(ctx, find(ctx, el)),
    async pinNote(el, ctx) {
      const n = find(ctx, el);
      await api.update('notes', n.id, { pinned: !n.pinned });
      await ctx.refresh();
    },
    async sortThought(el, ctx) {
      const n = find(ctx, el);
      const { title, notes } = split(n);
      const done = async () => { await api.remove('notes', n.id); await ctx.refresh(); };
      switch (el.dataset.to) {
        case 'task': taskForm(ctx, null, { title, notes, owner: n.owner }, done); break;
        case 'event': eventForm(ctx, null, { title, notes, owner: n.owner, date: today() }, done); break;
        case 'gift': giftForm(ctx, null, { title, notes }, done); break;
        case 'bucket': bucketForm(ctx, null, { title, notes, owner: n.owner }, done); break;
        case 'grocery': {
          const items = n.body.split('\n').map((x) => x.trim()).filter(Boolean);
          await api.addGrocery(items.map((t) => ({ title: t })));
          await done();
          toast(items.length === 1 ? 'On the grocery list' : `${items.length} items on the grocery list`, 'good');
          break;
        }
        default:
          await api.update('notes', n.id, { status: 'kept' });
          await ctx.refresh();
          toast('Kept as a note');
      }
    },
    async deleteThought(el, ctx) {
      if (!(await confirmBox('Delete this thought? This cannot be undone.'))) return;
      await api.remove('notes', el.dataset.id);
      await ctx.refresh();
    },
  },
};
