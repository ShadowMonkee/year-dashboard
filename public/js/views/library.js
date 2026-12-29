// Library: what you are reading, what you finished this year, and what is next.
import { esc, visible, api, today, fmtDate, empty, chip } from '../lib.js';
import { icon } from '../icons.js';
import { commonActions, celebrate, xpFloat } from '../shared.js';
import { spine } from '../widgets.js';
import { XP } from '../model.js';

export default {
  render(ctx) {
    const s = ctx.data.settings;
    const books = ctx.data.books.filter((b) => visible(b, ctx.filter));
    const reading = books.filter((b) => b.status === 'reading');
    const year = ctx.d.bookYear();
    const doneYear = ctx.d.booksDoneIn(year, ctx.filter);
    const doneAll = books.filter((b) => b.status === 'done').sort((a, b) => (b.finished_on || '').localeCompare(a.finished_on || ''));
    const want = books.filter((b) => b.status === 'want');
    const goal = Number(s.readingGoal) || 12;
    const head = `<header class="page-head">
      <div><p class="eyebrow">Library</p><h1>Your shelf</h1><p class="lead">${doneYear.length} of ${goal} books read in ${year}. Change the goal in Settings.</p></div>
      <div class="page-actions"><button class="btn primary" data-action="addBook">${icon('plus', 15)} Add a book</button></div>
    </header>`;
    if (!books.length) return head + empty('No books yet', 'Add the book on your nightstand, then a few you want to read next.', '<button class="btn primary" data-action="addBook" data-status="reading">Add a book</button>');
    const shelf = (list, title, note) => `<section class="card shelf-card big c12">
      <header class="card-head"><div><h2>${title}</h2><p class="sub">${note}</p></div></header>
      <div class="shelf"><div class="shelf-books">${list.length ? list.map(spine).join('') : '<p class="shelf-empty">Nothing here yet.</p>'}</div><div class="shelf-board"></div></div>
    </section>`;
    return head + `<div class="bento">
      ${shelf(reading, 'Reading now', reading.length ? 'Tap a spine to edit. Use “Finished” below when you are done.' : 'Move a book here from your list.')}
      <section class="card c6">
        <header class="card-head"><div><h2>Reading now</h2><p class="sub">${reading.length} book${reading.length === 1 ? '' : 's'}</p></div></header>
        <ul class="book-list">${reading.map((b) => row(b, ctx, `<button class="btn small primary" data-action="finishBook" data-id="${b.id}">${icon('check', 14)} Finished</button>`)).join('') || '<li class="muted">Nothing on the go.</li>'}</ul>
      </section>
      <section class="card c6">
        <header class="card-head"><div><h2>Want to read</h2><p class="sub">${want.length} on the list</p></div><button class="icon-btn round" data-action="addBook" aria-label="Add">${icon('plus', 16)}</button></header>
        <ul class="book-list">${want.map((b) => row(b, ctx, `<button class="btn small" data-action="startBook" data-id="${b.id}">Start</button>`)).join('') || '<li class="muted">Add books you want to read next.</li>'}</ul>
      </section>
      ${shelf(doneAll, `Finished`, `${doneYear.length} in ${year} · ${doneAll.length} in total`)}
    </div>`;
  },
  actions: {
    ...commonActions,
    async finishBook(el, ctx) {
      xpFloat(el, XP.book);
      await api.update('books', el.dataset.id, { status: 'done', finished_on: today() });
      await ctx.refresh();
      celebrate('Another book on the shelf.');
    },
    async startBook(el, ctx) {
      await api.update('books', el.dataset.id, { status: 'reading' });
      await ctx.refresh();
    },
  },
};

function row(b, ctx, action) {
  return `<li><span class="book-dot" style="background:${esc(b.color || '#5b4a7a')}"></span>
    <button class="book-main" data-action="editBook" data-id="${b.id}"><b>${esc(b.title)}</b><small>${esc(b.author || '')}${b.finished_on ? ` · ${fmtDate(b.finished_on)}` : ''}${b.rating ? ` · ${'★'.repeat(b.rating)}` : ''}</small></button>
    ${chip(b.owner, ctx.names)}${action}</li>`;
}
