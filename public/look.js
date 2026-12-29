// The look of the app on this device. It runs before the page is drawn, so the colours do not flash.
(() => {
  const BUILT_IN = {
    sapphire: ['Sapphire', 'Blue enamel and platinum', '#0a1222'],
    emerald: ['Emerald', 'Green lacquer and gold', '#071c17'],
    porcelain: ['Porcelain', 'White porcelain and oxblood', '#e9ebec'],
  };
  const KEY = 'year-dashboard-look';
  const OWN = 'year-dashboard-looks'; // a copy of the people's own looks, for the moment before the data arrives
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode: it lasts until the page closes */ } } };

  // ---------- Colours ----------
  // "#1d3a6b", "1d3a6b", "#abc", "rgb(29, 58, 107)" or "29 58 107" become "#1d3a6b". Anything else becomes null.
  function parse(text) {
    const t = String(text ?? '').trim().toLowerCase();
    const hex = t.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/);
    if (hex) return `#${hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join('') : hex[1]}`;
    const rgb = t.match(/^(?:rgb\s*\(\s*)?(\d{1,3})(?:\s*,\s*|\s+)(\d{1,3})(?:\s*,\s*|\s+)(\d{1,3})\s*\)?$/);
    return rgb && rgb.slice(1).every((n) => n <= 255) ? toHex(rgb.slice(1).map(Number)) : null;
  }
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const toHex = (c) => `#${c.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;
  const mix = (a, b, part) => { const x = rgb(a), y = rgb(b); return toHex(x.map((n, i) => n + (y[i] - n) * part)); }; // part = how much of b
  const light = (hex) => { const [r, g, b] = rgb(hex).map((n) => { n /= 255; return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const worst = (c, on) => Math.min(...on.map((b) => contrast(c, b)));
  // Moves a colour towards white or black, only as far as needed to read it on all these surfaces.
  function readable(c, on, min) {
    const to = worst('#ffffff', on) > worst('#000000', on) ? '#ffffff' : '#000000';
    for (let part = 0; part < 1; part += 0.04) { const x = mix(c, to, part); if (worst(x, on) >= min) return x; }
    return to;
  }
  // A little darker and a little stronger, so a pale pink becomes a deep rose and not a brown.
  const deeper = (hex) => { const c = rgb(hex), top = Math.max(...c); return toHex(c.map((n) => Math.max(0, top - (top - n) * 1.09) * 0.95)); };
  function hue(hex) {
    const [r, g, b] = rgb(hex), top = Math.max(r, g, b), span = top - Math.min(r, g, b);
    if (span < 14) return null; // a grey
    const h = top === r ? ((g - b) / span) % 6 : top === g ? (b - r) / span + 2 : (r - g) / span + 4;
    return (h * 60 + 360) % 360;
  }

  // The colours that mean something: good, bad, and one per person. They only get lighter or darker, so that they stay readable.
  const FIXED = {
    dark: { good: '#97c9b8', bad: '#ee9aa1', lavender: '#b3b0e0', peach: '#dba98f', rose: '#d99fb4', sage: '#97c9b8', sky: '#92bbe6', sand: '#d7c598', lime: '#c6cf86', teal: '#7accd0', orchid: '#d59fdb' },
    light: { good: '#2f6b50', bad: '#a8322f', lavender: '#69578f', peach: '#9c5531', rose: '#97374e', sage: '#3a7055', sky: '#356684', sand: '#84621f', lime: '#5f6a16', teal: '#1d6d72', orchid: '#8e3a83' },
  };
  // Five colours become a full look: { base, vars }. base = the built-in look whose pictures fit best.
  function derive({ page, cards, text, accent, dial }) {
    const day = light(page) > 0.25;
    const on = [page, cards];
    const h = hue(dial) ?? hue(page) ?? hue(accent);
    const v = {
      bg: page, 'bg-2': day ? mix(page, '#000000', 0.035) : mix(page, cards, 0.45), panel: cards, 'panel-solid': mix(cards, '#ffffff', day ? 0.6 : 0.03),
      text, muted: readable(mix(text, cards, 0.32), on, 4.5), faint: readable(mix(text, cards, 0.45), on, 4.5),
      metal: accent, 'metal-2': mix(accent, '#ffffff', day ? 0.14 : 0.4), 'metal-rgb': rgb(accent).join(' '),
      'on-metal': [mix(accent, '#ffffff', 0.93), mix(accent, '#000000', 0.86)].sort((a, b) => contrast(b, accent) - contrast(a, accent))[0],
      hi: rgb(text).join(' '), sh: rgb(day ? text : mix(page, '#000000', 0.7)).join(' '), danger: day ? '#8d2f2a' : '#8c2f41',
    };
    for (const [k, c] of Object.entries(FIXED[day ? 'light' : 'dark'])) v[k] = readable(c, on, 4.5);
    // The dial and the night stay dark in every look, because their numbers are light.
    let deep = dial;
    while (contrast('#ffffff', deep) < 8) deep = deeper(deep);
    const metal = readable(accent, [deep], 4.5);
    Object.assign(v, {
      deep: mix(deep, '#000000', 0.68), 'deep-2': deep, 'deep-text': mix(deep, '#ffffff', 0.94), 'deep-muted': readable(mix(deep, '#ffffff', 0.62), [deep], 4.5),
      'deep-metal': metal, 'deep-metal-2': mix(metal, '#ffffff', 0.45), 'deep-metal-rgb': rgb(metal).join(' '), 'deep-on': mix(metal, '#000000', 0.86),
    });
    if (day) v['s-line'] = readable(accent, ['#dce8ee', '#fbd3b4'], 4.5);
    return { base: day ? 'porcelain' : h != null && h >= 20 && h < 185 ? 'emerald' : 'sapphire', vars: v };
  }
  // The five colours of the built-in looks: a new look starts from one of them.
  const START = {
    sapphire: { page: '#0a1222', cards: '#121e35', text: '#eef1f6', accent: '#c3ccda', dial: '#17315f' },
    emerald: { page: '#071c17', cards: '#0e2a23', text: '#f3eee2', accent: '#cfae6d', dial: '#0c3a2e' },
    porcelain: { page: '#e9ebec', cards: '#f9fafa', text: '#251a1d', accent: '#6e1a2b', dial: '#7d2639' },
  };

  // ---------- The looks ----------
  let own = [];
  const PALETTES = {};
  const whole = (x) => x && /^own-[a-z0-9]{1,16}$/.test(x.id) && Object.keys(START.sapphire).every((k) => parse(x.colors?.[k]) === x.colors?.[k]);
  function fill(list) {
    own = (Array.isArray(list) ? list : []).filter(whole);
    for (const k of Object.keys(PALETTES)) delete PALETTES[k];
    Object.assign(PALETTES, BUILT_IN);
    for (const x of own) PALETTES[x.id] = [x.name, 'Made by you', x.colors.page, derive(x.colors).vars['deep-2'], x.colors.accent];
  }
  // Paints a page, this one or the sample in the look maker.
  function paint(root, base, vars = {}) {
    root.dataset.palette = base;
    for (const name of [...root.style].filter((n) => n.startsWith('--') && !['--kb', '--room'].includes(n))) root.style.removeProperty(name);
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(`--${k}`, v);
  }
  let now = 'sapphire';
  function set(key) {
    now = PALETTES[key] ? key : 'sapphire';
    const mine = own.find((x) => x.id === now);
    const { base, vars } = mine ? derive(mine.colors) : { base: now };
    paint(document.documentElement, base, vars);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PALETTES[now][2]);
  }
  const cached = () => { try { return JSON.parse(store.get(OWN)); } catch { return []; } };
  const load = () => { fill(cached()); set(store.get(KEY)); };
  load();
  window.look = {
    PALETTES, START, parse, derive, contrast, readable, paint,
    now: () => now,
    own: () => own,
    choose(key) { set(key); store.set(KEY, now); },
    // The data arrived: somebody may have added, changed or deleted a look.
    setOwn(list = []) {
      if (JSON.stringify(list) === JSON.stringify(own)) return;
      fill(list);
      store.set(OWN, JSON.stringify(own));
      set(store.get(KEY) ?? now);
    },
  };
  window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === OWN) load(); });
})();
