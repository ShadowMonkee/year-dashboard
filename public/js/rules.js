// Rules for routines, workouts and challenges. Shared by the browser and the server, like chores.js.
import { PEOPLE } from './who.js';
import { addDays } from './lib.js';

const num = (s) => Number(String(s).replace(',', '.'));
const lines = (text) => String(text || '').split('\n').map((x) => x.trim()).filter(Boolean);
export const nameKey = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
function noDoubles(list) {
  const seen = new Set();
  for (const { title } of list) {
    if (seen.has(nameKey(title))) throw new Error(`“${title}” is in the list twice.`);
    seen.add(nameKey(title));
  }
  return list;
}

// ---------- Routines ----------
export const PARTS = [['morning', 'Morning'], ['day', 'During the day'], ['evening', 'Evening']];
export const partNow = (h = new Date().getHours()) => (h >= 4 && h < 12 ? 'morning' : h >= 12 && h < 17 ? 'day' : 'evening');
// "Stretch 5 min" = {title: "Stretch", minutes: 5}
export function parseStep(line) {
  const m = /^(.+?)[\s,:-]+(\d+)\s*min(?:s|utes?)?\.?$/i.exec(line.trim());
  return m && Number(m[2]) > 0 ? { title: m[1].trim(), minutes: Number(m[2]) } : { title: line.trim(), minutes: null };
}
export const stepLine = (s) => (s.minutes ? `${s.title} ${s.minutes} min` : s.title);
export const parseSteps = (text) => noDoubles(lines(text).map(parseStep));
// Steps may be plain text when another tool wrote them.
export const stepsOf = (r) => (Array.isArray(r?.steps) ? r.steps : []).map((s) => (typeof s === 'string' ? parseStep(s) : s)).filter((s) => s?.title);

// ---------- Workouts ----------
// kind: reps (with or without kg), time (secs), cardio (km, secs)
// "Squat 3x8 40 kg", "Plank 3x30 s", "Run 5 km 30 min"
export function parseExercise(line) {
  let rest = ` ${line.trim()} `;
  const take = (re) => { const m = re.exec(rest); if (m) rest = rest.replace(m[0], ' '); return m; };
  const secsOf = (n, unit) => Math.round(num(n) * (/^m/i.test(unit) ? 60 : 1));
  const N = '(\\d+(?:[.,]\\d+)?)';
  const T = '(s|secs?|seconds?|min|mins|minutes?)';
  const km = take(new RegExp(`\\s${N}\\s*km\\b`, 'i'));
  const kg = take(new RegExp(`\\s(?:@\\s*)?${N}\\s*kg\\b`, 'i'));
  const by = take(new RegExp(`\\s(\\d+)\\s*[x×*]\\s*(\\d+)(?:\\s*[-–]\\s*\\d+)?(?:\\s*${T}\\b)?(?:\\s*reps?\\b)?`, 'i'));
  const time = by?.[3] ? null : take(new RegExp(`\\s${N}\\s*${T}\\b`, 'i'));
  const reps = by || time || km ? null : take(/\s(\d+)\s*reps?\b/i);
  const secs = by?.[3] ? secsOf(by[2], by[3]) : time ? secsOf(time[1], time[2]) : null;
  return {
    title: rest.replace(/\s+/g, ' ').trim().replace(/[\s,;:–-]+$/, ''),
    kind: km ? 'cardio' : secs ? 'time' : 'reps',
    sets: Math.min(20, Math.max(1, by ? Number(by[1]) : 1)),
    reps: by && !by[3] ? Number(by[2]) : reps ? Number(reps[1]) : null,
    kg: kg ? num(kg[1]) : null, secs, km: km ? num(km[1]) : null,
  };
}
export function parseExercises(text) {
  const list = lines(text).map(parseExercise);
  if (list.some((x) => !x.title)) throw new Error('Each line needs the name of an exercise.');
  return noDoubles(list);
}
export const exercisesOf = (plan) => (Array.isArray(plan?.exercises) ? plan.exercises : []).map((x) => (typeof x === 'string' ? parseExercise(x) : { kind: 'reps', sets: 1, ...x })).filter((x) => x?.title);
export const secsText = (s) => (s >= 60 ? `${+(s / 60).toFixed(1)} min` : `${s} s`);
const secsExact = (s) => (s >= 60 && s % 30 === 0 ? `${s / 60} min` : `${s} s`); // can be read back without loss
export function exerciseTarget(x) {
  if (x.kind === 'cardio') return [x.km ? `${x.km} km` : '', x.secs ? secsExact(x.secs) : ''].filter(Boolean).join(' ');
  const amount = x.kind === 'time' ? (x.secs ? secsExact(x.secs) : '') : x.reps ? String(x.reps) : '';
  const sets = amount ? (x.sets > 1 || x.kind === 'reps' ? `${x.sets}x${amount}` : amount) : '';
  return [sets, x.kg ? `${x.kg} kg` : ''].filter(Boolean).join(' ');
}
export const exerciseLine = (x) => `${x.title} ${exerciseTarget(x)}`.trim();
export function setText(s) {
  if (s.kind === 'cardio') return [s.km ? `${s.km} km` : '', s.secs ? secsText(s.secs) : ''].filter(Boolean).join(' in ') || '–';
  if (s.kind === 'time') return s.secs ? secsText(s.secs) : '–';
  return s.kg ? `${s.kg} kg × ${s.reps ?? '–'}` : `${s.reps ?? '–'}`;
}
// Is set a better than set b? More weight first, then more reps. Longer or further for the other kinds.
export function beats(a, b) {
  if (a.kind === 'cardio') return (a.km || 0) > (b.km || 0);
  if (a.kind === 'time') return (a.secs || 0) > (b.secs || 0);
  return (a.kg || 0) !== (b.kg || 0) ? (a.kg || 0) > (b.kg || 0) : (a.reps || 0) > (b.reps || 0);
}
// The sets to start with: the plan, with the weight of last time.
export function plannedSets(plan, lastSets) {
  return exercisesOf(plan).flatMap((x, pos) => {
    const before = lastSets(x.title);
    return Array.from({ length: x.sets || 1 }, (_, i) => {
      const old = before[i] || before.at(-1);
      return { exercise: x.title, kind: x.kind, pos, reps: x.reps ?? old?.reps ?? null, kg: old?.kg ?? x.kg ?? null, secs: x.secs ?? old?.secs ?? null, km: x.km ?? old?.km ?? null };
    });
  });
}

// ---------- Challenges ----------
export const challengePeople = (c) => (c.owner === 'us' ? [...PEOPLE] : [c.owner]);
export const challengeEnd = (c) => addDays(c.start_date, Math.max(1, c.days || 1) - 1);
export const challengeNeed = (c) => Math.max(1, (c.days || 1) - (c.skips || 0));
