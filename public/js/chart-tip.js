// Exact values on the graphs: with the mouse, with a finger, or with the arrow keys.
// A graph has data-chart ("line" or "bars"). Each point has data-tip: {"d": "date", "rows": [["label", "value", "color class"]], "note": "text"}.
let layer = null;
let chart = null; // the graph that shows a value now
let shown = null; // its points and its place on the screen
let index = 0;

export const tipAttr = (tip, esc) => `data-tip="${esc(JSON.stringify(tip))}"`;

// All points at the place nearest to x. Two people can have a point on the same day.
export function nearest(points, x) {
  if (!points.length) return [];
  const best = points.reduce((a, p) => (Math.abs(p.x - x) < Math.abs(a.x - x) ? p : a));
  return points.filter((p) => Math.abs(p.x - best.x) < 1);
}

const pointsOf = (el) => [...el.querySelectorAll('[data-tip]')].map((node) => {
  const r = node.getBoundingClientRect();
  return { node, x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top };
});
const add = (parent, tag, cls, text = '') => { const x = document.createElement(tag); x.className = cls; x.textContent = text; parent.append(x); return x; };

export function hideTip() {
  if (!chart) return;
  chart = null;
  layer.classList.remove('in');
  document.querySelectorAll('.ct-on').forEach((x) => x.classList.remove('ct-on'));
}

function show(el, hit) {
  if (!hit.length) return;
  if (!layer) { layer = add(document.body, 'div', 'ct'); }
  document.querySelectorAll('.ct-on').forEach((x) => x.classList.remove('ct-on'));
  const tips = hit.map((p) => JSON.parse(p.node.dataset.tip));
  const rows = tips.flatMap((t) => t.rows);
  const bars = el.dataset.chart === 'bars';
  const box = el.getBoundingClientRect();
  const x = hit[0].x;
  const top = bars ? box.top + 8 : Math.min(...hit.map((p) => p.y));
  layer.replaceChildren();
  if (!bars) {
    const line = add(layer, 'i', 'ct-line');
    line.style.cssText = `left:${x}px;top:${box.top}px;height:${box.height}px`;
    for (const [i, p] of hit.entries()) add(layer, 'i', `ct-ring ${tips[i].rows[0][2] || ''}`).style.cssText = `left:${x}px;top:${p.y}px`;
  }
  const tip = add(layer, 'div', 'ct-tip');
  tip.setAttribute('role', 'status');
  if (rows.length === 1) add(tip, 'b', 'ct-value', rows[0][1]);
  add(tip, 'small', '', tips[0].d);
  if (rows.length > 1) for (const [label, value, cls] of rows) { const r = add(tip, 'p', `ct-row ${cls || ''}`); add(r, 'span', '', label); add(r, 'b', '', value); }
  if (tips.length === 1 && tips[0].note) add(tip, 'small', '', tips[0].note);
  const w = tip.offsetWidth;
  const h = tip.offsetHeight;
  const above = top - h - 16;
  tip.style.left = `${Math.max(8, Math.min(document.documentElement.clientWidth - w - 8, x - w / 2))}px`;
  tip.style.top = `${above > 8 ? above : Math.max(...hit.map((p) => p.y)) + 18}px`;
  for (const p of hit) p.node.classList.add('ct-on');
  layer.classList.add('in');
  const start = chart !== el;
  chart = el;
  shown = { nodes: hit.map((p) => p.node), key: place(el) };
  if (start) requestAnimationFrame(follow);
}

// A card can still slide in, or the page can be drawn again, while a value shows.
const place = (el) => { const r = el.getBoundingClientRect(); return `${r.left} ${r.top} ${r.width}`; };
function follow() {
  if (!chart) return;
  if (!chart.isConnected) return hideTip();
  if (place(chart) !== shown.key) show(chart, pointsOf(chart).filter((p) => shown.nodes.includes(p.node)));
  requestAnimationFrame(follow);
}

export function chartTips() {
  const at = (e) => {
    const el = e.target.closest?.('[data-chart]');
    if (!el) { if (e.type === 'pointerdown' || e.pointerType === 'mouse') hideTip(); return; }
    const points = pointsOf(el);
    const hit = nearest(points, e.clientX);
    index = points.indexOf(hit[0]);
    show(el, hit);
  };
  document.addEventListener('pointermove', at, { passive: true });
  document.addEventListener('pointerdown', at, { passive: true });
  document.addEventListener('pointercancel', hideTip); // the finger scrolls the page
  document.addEventListener('scroll', hideTip, { passive: true, capture: true });
  window.addEventListener('resize', hideTip);
  document.documentElement.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hideTip(); });
  document.addEventListener('focusout', (e) => { if (e.target.matches?.('[data-chart]')) hideTip(); });
  document.addEventListener('keydown', (e) => {
    if (!e.target.matches?.('[data-chart]')) return;
    if (e.key === 'Escape') return hideTip();
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const points = pointsOf(e.target).sort((a, b) => a.x - b.x);
    if (!points.length) return;
    index = chart === e.target ? Math.max(0, Math.min(points.length - 1, index + step)) : points.length - 1;
    show(e.target, nearest(points, points[index].x));
  });
}
