// Values from a smart scale: the list of metrics, reading the JSON of an import, and the text for the AI. No screen code here.
import { today } from './lib.js';

// key, label, unit, decimals, lowest and highest value that can be real, name on the scale
export const METRICS = [
  ['weight_kg', 'Weight', 'kg', 1, 20, 400, 'Weight'],
  ['body_fat_pct', 'Body fat', '%', 1, 1, 75, 'Body Fat Rate'],
  ['body_fat_kg', 'Fat mass', 'kg', 1, 0.5, 250, 'Body Fat'],
  ['muscle_kg', 'Muscle mass', 'kg', 1, 5, 150, 'Muscle Mass'],
  ['lean_kg', 'Weight without fat', 'kg', 1, 10, 200, 'Weight without Fat'],
  ['bmi', 'BMI', '', 1, 8, 90, 'BMI'],
  ['visceral_fat', 'Visceral fat', '', 1, 0, 60, 'Visceral Fat Index'],
  ['water_pct', 'Body water', '%', 1, 10, 90, 'Body Water'],
  ['protein_pct', 'Protein', '%', 1, 1, 50, 'Protein Rate'],
  ['bone_kg', 'Bone mass', 'kg', 1, 0.3, 15, 'Bone Mass'],
  ['bmr_kcal', 'Resting burn (BMR)', 'kcal', 0, 500, 6000, 'BMR'],
  ['metabolic_age', 'Metabolic age', 'years', 0, 5, 120, 'Metabolic Age'],
  ['body_fat_index', 'Body fat index', '', 1, 0, 60, 'Body Fat Index'],
  ['obesity_level', 'Obesity level', '', 0, 0, 10, 'Obesity Level'],
  ['body_score', 'Body score', '', 1, 0, 100, 'Body Score'],
  ['ideal_weight_kg', 'Ideal weight (scale)', 'kg', 1, 20, 200, 'Ideal weight'],
].map(([key, label, unit, dec, min, max, scale]) => ({ key, label, unit, dec, min, max, scale }));
const BY_KEY = new Map(METRICS.map((m) => [m.key, m]));

export const EXAMPLE = `[
  {
    "date": "2026-01-15",
    "time": "07:30",
    "weight_kg": 80.5,
    "bmi": 24.8,
    "body_fat_pct": 20.0,
    "muscle_kg": 36.2,
    "body_fat_kg": 16.1,
    "body_fat_index": 3,
    "obesity_level": 2,
    "ideal_weight_kg": 72.0,
    "visceral_fat": 7,
    "lean_kg": 64.4,
    "water_pct": 58.1,
    "bone_kg": 3.4,
    "protein_pct": 18.2,
    "bmr_kcal": 1760,
    "metabolic_age": 30,
    "body_type": "Standard Type",
    "body_score": 82.5
  },
  {
    "date": "2026-01-22",
    "time": "07:45",
    "weight_kg": 80.1,
    "body_fat_pct": 19.8
  }
]`;

export const AI_TEXT = `Read the attached screenshots of my smart scale app and give me the values as JSON.

Rules:
- Answer with one JSON list only, in one code block. No other text.
- One object per weighing. Several screenshots with the same date and time are one weighing: join them.
- "date" is YYYY-MM-DD and "time" is HH:MM. Take them from the screenshot, below the big weight. Do not use the clock of the phone.
- Write plain numbers with a point and no unit: 105.7, not "105.70kg".
- Leave out a value that you cannot see or cannot read. Never guess or calculate one.
- Leave out my name, the ratings (Good, High, Low) and "Weight Control".

Names to use:
${METRICS.map((m) => `- "${m.key}" = ${m.scale}${m.unit ? ` (${m.unit})` : ''}`).join('\n')}
- "body_type" = Body Type (text)

Example with two weighings. The numbers are made up, do not copy them:
${EXAMPLE}`;

function toNumber(v, key) {
  if (typeof v === 'number') return v;
  let s = String(v).trim().replace(/\s*(kg|%|kcal|years?(\s*old)?)\s*$/i, '');
  if (key === 'bmr_kcal') s = s.replace(/[.,\s](?=\d{3}$)/, ''); // 2.144 kcal
  return /^\d+([.,]\d+)?$/.test(s) ? Number(s.replace(',', '.')) : NaN;
}
function toDate(v) {
  const s = String(v ?? '').trim();
  const a = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s);
  const b = /^(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(s);
  const [y, m, d] = a ? [a[1], a[2], a[3]] : b ? [b[3], b[2], b[1]] : [];
  if (!y) return '';
  const day = new Date(Number(y), Number(m) - 1, Number(d));
  return day.getMonth() === Number(m) - 1 && day.getDate() === Number(d) ? `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}` : '';
}
const toTime = (v) => { const m = /(?:^|[T\s])([01]?\d|2[0-3]):([0-5]\d)/.exec(String(v ?? '')); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : ''; };

// An answer of an AI can have text or a code block around the JSON, or objects without a list around them.
function readJson(text) {
  const s = String(text).replace(/[\u201c\u201d\u201e]/g, '"').replace(/\u00a0/g, ' ');
  const cut = (open, close) => { const a = s.indexOf(open); const b = s.lastIndexOf(close); return a >= 0 && b > a ? s.slice(a, b + 1) : ''; };
  const one = cut('{', '}');
  for (const x of [s, cut('[', ']'), one, one && `[${one.replace(/\}(?:\s|,|```(?:json)?)*\{/g, '},{')}]`]) {
    if (!x) continue;
    try { const v = JSON.parse(x); if (v && typeof v === 'object') return v; } catch { /* try the next way */ }
  }
  return null;
}

// Returns { days: [{ row, warnings, twice }], errors: [text] }. known = the rows that this person has already.
export function parseBody(text, known = [], t = today()) {
  if (!String(text).trim()) return { days: [], errors: [] };
  const json = readJson(text);
  if (!json) return { days: [], errors: ['This is not complete JSON. Copy the whole answer of the AI, from the first [ to the last ].'] };
  const list = Array.isArray(json) ? json : Object.values(json).find((v) => Array.isArray(v)) || [json];
  const errors = [];
  const byDay = new Map();
  list.forEach((x, i) => {
    const where = (d) => (d ? `${d}:` : `Weighing ${i + 1}:`);
    if (!x || typeof x !== 'object' || Array.isArray(x)) return errors.push(`${where()} this is not a weighing.`);
    const date = toDate(x.date);
    if (!date) return errors.push(`${where()} the date is missing or wrong. Write it as 2026-01-15.`);
    if (date > t) return errors.push(`${where(date)} this day is still to come.`);
    const row = { date, time: toTime(x.time) || toTime(x.date) };
    const warnings = [];
    for (const [key, v] of Object.entries(x)) {
      if (v == null || v === '' || key === 'date' || key === 'time') continue;
      if (key === 'body_type') { row.body_type = String(v).trim().slice(0, 40); continue; }
      const m = BY_KEY.get(key);
      if (!m) { warnings.push(`“${key.slice(0, 30)}” is unknown, so it is left out.`); continue; }
      const n = toNumber(v, key);
      if (!Number.isFinite(n) || n < m.min || n > m.max) { warnings.push(`${m.label} ${String(v).slice(0, 15)} cannot be right, so it is left out.`); continue; }
      row[key] = Math.round(n * 100) / 100;
    }
    if (!METRICS.some((m) => row[m.key] != null)) return errors.push(`${where(date)} ${warnings[0] || 'there are no values in it.'}`);
    // Numbers that belong together show when the AI read one of them wrong.
    const { weight_kg: w, body_fat_pct: p, body_fat_kg: f, lean_kg: l } = row;
    if (w && p && f && Math.abs((w * p) / 100 - f) > 1) warnings.push('Weight, body fat % and fat mass do not fit together. Check them.');
    if (w && f && l && Math.abs(w - f - l) > 1) warnings.push('Weight, fat mass and weight without fat do not fit together. Check them.');
    const had = byDay.get(date);
    const twice = !!had;
    if (!had || row.time >= had.row.time) byDay.set(date, { row, warnings, twice }); else had.twice = true;
  });
  const days = [...byDay.values()].sort((a, b) => a.row.date.localeCompare(b.row.date));
  // A big jump against the weighing before it is mostly a wrong digit.
  const all = [...known.filter((k) => !byDay.has(k.date)), ...days.map((d) => d.row)].filter((x) => x.weight_kg).sort((a, b) => a.date.localeCompare(b.date));
  for (const d of days) {
    const before = all[all.indexOf(d.row) - 1];
    if (before && (Date.parse(d.row.date) - Date.parse(before.date)) / 864e5 <= 21 && Math.abs(d.row.weight_kg - before.weight_kg) > 6) d.warnings.push(`Weight is ${Math.abs(d.row.weight_kg - before.weight_kg).toFixed(1)} kg away from ${before.date}. Check it.`);
  }
  return { days, errors };
}

// The newest value of a metric and the one before it. A weighing can miss some values.
export function lastTwo(rows, key) {
  const have = rows.filter((x) => x[key] != null).sort((a, b) => b.date.localeCompare(a.date));
  return { now: have[0] || null, before: have[1] || null };
}
