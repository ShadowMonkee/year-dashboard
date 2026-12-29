// The stones: one per habit. A stone is cut from an outline and a smaller one inside it, with facets between them.
export const GEMS = { sky: '#2f78d8', peach: '#e07a3c', lavender: '#8d5bd0', sage: '#1fa06a', sand: '#e0aa2e', rose: '#cf2f55' };

// Points of each cut around 0,0, about 20 units wide. The keys are the values in the database.
const round = (n, rx, ry, turn = 0) => Array.from({ length: n }, (_, i) => { const a = ((i + turn) / n) * Math.PI * 2 - Math.PI / 2; return [Math.cos(a) * rx, Math.sin(a) * ry]; });
const CUTS = {
  daisy: round(12, 10, 10, 0.5),
  bell: [[-6, -10], [6, -10], [9.5, -6.5], [9.5, 6.5], [6, 10], [-6, 10], [-9.5, 6.5], [-9.5, -6.5]],
  aster: [[0, -12], [4.6, -7], [6.4, 0], [4.6, 7], [0, 12], [-4.6, 7], [-6.4, 0], [-4.6, -7]],
  tulip: [[0, -12], [4.2, -5.5], [7.6, 1], [7.2, 6], [3.8, 9.6], [-3.8, 9.6], [-7.2, 6], [-7.6, 1], [-4.2, -5.5]],
  poppy: [[-5.5, -9.5], [5.5, -9.5], [9, -7.5], [9.8, 0], [9, 7.5], [5.5, 9.5], [-5.5, 9.5], [-9, 7.5], [-9.8, 0], [-9, -7.5]],
  lupine: [[-5.5, -11], [5.5, -11], [5.5, 11], [-5.5, 11]],
};
const path = (pts) => `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;

// Drawn around 0,0. A stone that is not lit is only an empty setting.
export function gemShape(cut, color, lit) {
  const out = CUTS[cut] || CUTS.daisy;
  const table = out.map(([x, y]) => [x * 0.56, y * 0.56]);
  if (!lit) return `<g class="gem-empty" fill="none" stroke="currentColor"><path d="${path(out)}"/><path d="${path(table)}" stroke-opacity=".5"/></g>`;
  const c = GEMS[color] || GEMS.sage;
  const facets = out.map((p, i) => {
    const q = out[(i + 1) % out.length];
    const face = Math.atan2((p[1] + q[1]) / 2, (p[0] + q[0]) / 2); // the light comes from the top left
    const shine = Math.cos(face + Math.PI * 0.72) * 0.5 + (i % 2 ? 0.16 : -0.08);
    const mix = shine > 0 ? `white ${Math.round(shine * 95)}%` : `black ${Math.round(-shine * 95)}%`;
    return `<path d="${path([p, q, table[(i + 1) % out.length], table[i]])}" style="fill:color-mix(in oklab, ${c}, ${mix})"/>`;
  }).join('');
  const top = Math.floor(table.length / 2);
  return `<g class="gem-lit">${facets}<path d="${path(table)}" style="fill:color-mix(in oklab, ${c}, white 14%)"/><path d="${path([...table.slice(0, 2), table[top], table.at(-1)])}" fill="#fff" fill-opacity=".26"/></g>`;
}

export function gem(cut, color, lit = true, size = 26) {
  return `<svg class="gem ${lit ? 'on' : ''}" width="${size}" height="${size}" viewBox="-13 -13 26 26" aria-hidden="true">${gemShape(cut, color, lit)}</svg>`;
}
