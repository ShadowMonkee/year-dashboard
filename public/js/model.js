// Derived numbers computed from raw data: progress, streaks, totals.
import { whoseTurn } from './chores.js';
import { nameKey, stepsOf, beats, challengePeople, challengeEnd, challengeNeed } from './rules.js';
import { occasions, tripEnd } from './occasions.js';
import { parseItem, itemKey, mergeQty } from './grocery.js';
import { today, addDays, isoDow, taskOccursOn, occurrenceKey, isRecurring, clamp01, visible, weekStart, expandEvents, daysBetween } from './lib.js';

export const HABIT_COLORS = ['sky', 'peach', 'lavender', 'sage', 'sand', 'rose'];
export const FLOWERS = ['daisy', 'tulip', 'lupine', 'bell', 'poppy', 'aster'];
export const XP = { habit: 10, task: 10, journal: 20, checkin: 30, deposit: 10, book: 25, chore: 10, bucket: 40, routine: 10, workout: 20, challengeDay: 5 };
const levelCost = (l) => 80 + l * 20;
export const STAGES = [
  { at: 1, name: 'Seed' }, { at: 2, name: 'Sprout' }, { at: 4, name: 'Sapling' }, { at: 7, name: 'Young tree' },
  { at: 10, name: 'Blossom' }, { at: 14, name: 'Orchard' }, { at: 19, name: 'Wildwood' }, { at: 25, name: 'Old forest' },
];

export function derive(data) {
  // Tasks that were let go stay in the database, but no page counts them.
  data.dropped ||= data.tasks.filter((t) => t.state === 'dropped');
  data.tasks = data.tasks.filter((t) => t.state !== 'dropped');
  for (const t of ['journal_entries', 'sleep_logs', 'body_logs', 'medicines', 'medicine_logs', 'books', 'vision_items', 'recipes', 'meals', 'meal_checks', 'grocery_items', 'notes', 'chores', 'chore_logs', 'home_records', 'bucket_items', 'trips', 'trip_items', 'trip_packing', 'people', 'person_talks', 'gifts', 'routines', 'routine_logs', 'day_plans', 'week_plans', 'workout_plans', 'workouts', 'workout_sets', 'challenges', 'challenge_logs', 'regulars', 'debts', 'money_months', 'payments']) data[t] ||= [];
  const doneSet = new Set(data.task_completions.map((c) => `${c.task_id}|${c.date}`));
  const fundSavedMap = new Map();
  for (const c of data.fund_contributions) fundSavedMap.set(c.fund_id, (fundSavedMap.get(c.fund_id) || 0) + c.amount);
  const habitLog = new Map(data.habit_logs.map((l) => [`${l.habit_id}|${l.date}`, l.value]));
  const tasksByGoal = new Map();
  for (const t of data.tasks) {
    if (t.goal_id == null) continue;
    if (!tasksByGoal.has(t.goal_id)) tasksByGoal.set(t.goal_id, []);
    tasksByGoal.get(t.goal_id).push(t);
  }

  const extra = occasions({ trips: data.trips, people: data.people, hiddenPages: data.settings.hiddenPages });
  const recipeById = new Map(data.recipes.map((r) => [r.id, r]));
  const checkByKey = new Map(data.meal_checks.map((c) => [`${c.meal_id}|${c.item}`, c]));

  const routineLog = new Map(data.routine_logs.map((l) => [`${l.routine_id}|${l.date}`, l]));
  const challengeLog = new Map(data.challenge_logs.map((l) => [`${l.challenge_id}|${l.date}|${l.owner}`, l]));
  const workoutById = new Map(data.workouts.map((w) => [w.id, w]));

  const dayPlan = new Map(data.day_plans.map((p) => [`${p.owner}|${p.date}`, p]));

  const d = {
    hidden: data.settings.hiddenPages || [],
    weekPlan: (monday) => data.week_plans.find((p) => p.week === monday),
    dayPlan: (owner, date) => dayPlan.get(`${owner}|${date}`),
    // Small steps of a task on one day.
    taskSteps: (t, date) => stepsOf(t).map((s) => ({ ...s, done: !!s.done_on && s.done_on === occurrenceKey(t, date) })),
    fundSaved: (id) => fundSavedMap.get(id) || 0,
    fund: (id) => data.funds.find((f) => f.id === id),
    goal: (id) => data.goals.find((g) => g.id === id),
    category: (id) => data.budget_categories.find((c) => c.id === id),
    tasksForGoal: (id) => tasksByGoal.get(id) || [],
    isDone: (t, date) => doneSet.has(`${t.id}|${occurrenceKey(t, date)}`),
    isDoneOnce: (t) => doneSet.has(`${t.id}|${t.due_date || 'once'}`),
    habitValue: (id, date) => habitLog.get(`${id}|${date}`) || 0,

    goalProgress(g) {
      if (g.kind === 'fund') {
        const f = d.fund(g.fund_id);
        return f && f.target ? clamp01(d.fundSaved(f.id) / f.target) : 0;
      }
      if (g.kind === 'number') return g.target_value ? clamp01((g.current_value || 0) / g.target_value) : 0;
      const steps = d.tasksForGoal(g.id).filter((t) => !isRecurring(t));
      if (!steps.length) return 0;
      return steps.filter((t) => d.isDoneOnce(t)).length / steps.length;
    },

    goalsForYear(filter, y = data.settings.year) {
      return data.goals.filter((g) => !g.archived && (!g.year || g.year === y) && visible(g, filter));
    },

    yearProgress(filter) {
      const goals = d.goalsForYear(filter);
      if (!goals.length) return 0;
      return goals.reduce((s, g) => s + d.goalProgress(g), 0) / goals.length;
    },

    // Tasks to show for a given day: occurrences on that day.
    // For today, also overdue and undated one-off tasks that are still open.
    // Undated steps of a goal: only the first open one shows (the "next step").
    tasksOn(date, filter) {
      const isToday = date === today();
      const nextStep = new Map();
      for (const t of data.tasks) {
        if (t.goal_id == null || t.due_date || isRecurring(t) || t.state === 'someday' || d.isDoneOnce(t)) continue;
        if (!nextStep.has(t.goal_id)) nextStep.set(t.goal_id, t.id);
      }
      return data.tasks.filter((t) => {
        if (!visible(t, filter)) return false;
        if (taskOccursOn(t, date)) return true;
        if (!isToday || isRecurring(t)) return false;
        if (d.isDoneOnce(t)) return false;
        if (!t.due_date && t.state === 'someday') return false;
        if (!t.due_date) return t.goal_id == null || nextStep.get(t.goal_id) === t.id;
        return t.due_date < date;
      }).sort((a, b) => (a.time || '99').localeCompare(b.time || '99') || a.title.localeCompare(b.title));
    },

    habitAppliesOn: (h, date) => (h.days && h.days.length ? h.days : [1, 2, 3, 4, 5, 6, 7]).includes(isoDow(date)),
    habitMet: (h, date) => d.habitValue(h.id, date) >= (h.kind === 'count' ? h.target || 1 : 1),

    habitStreak(h) {
      let date = today();
      if (!d.habitMet(h, date)) date = addDays(date, -1);
      let n = 0;
      for (let i = 0; i < 1000; i++) {
        if (!d.habitAppliesOn(h, date)) { date = addDays(date, -1); continue; }
        if (!d.habitMet(h, date)) break;
        n++;
        date = addDays(date, -1);
      }
      return n;
    },

    tasksDoneThisWeek(filter) {
      const ws = weekStart(today());
      const ids = new Set(data.tasks.filter((t) => visible(t, filter)).map((t) => t.id));
      return data.task_completions.filter((c) => ids.has(c.task_id) && (c.created_at || '').slice(0, 10) >= ws).length;
    },

    // ---------- Garden, XP and daily logs ----------
    habitColor: (h) => h.color || HABIT_COLORS[(h.id - 1) % HABIT_COLORS.length],
    habitFlower: (h) => h.flower || FLOWERS[(h.id * 7 + 3) % FLOWERS.length],
    habitsOn(date, filter) {
      return data.habits.filter((h) => !h.archived && visible(h, filter) && d.habitAppliesOn(h, date) && (h.created_at || '').slice(0, 10) <= date);
    },
    // Share of habits met on a day, or null when no habit applied.
    consistency(date, filter) {
      const hs = d.habitsOn(date, filter);
      if (!hs.length) return null;
      return hs.filter((h) => d.habitMet(h, date)).length / hs.length;
    },
    // Days in a row where at least one habit was met (today counts once something is done).
    dayStreak(filter) {
      let date = today();
      if (!(d.consistency(date, filter) > 0)) date = addDays(date, -1);
      let n = 0;
      while (n < 2000 && d.consistency(date, filter) > 0) { n++; date = addDays(date, -1); }
      return n;
    },
    xp(filter) {
      const owners = (o) => visible({ owner: o }, filter);
      const habitById = new Map(data.habits.map((h) => [h.id, h]));
      const taskById = new Map(data.tasks.map((t) => [t.id, t]));
      let xp = 0;
      for (const l of data.habit_logs) {
        const h = habitById.get(l.habit_id);
        if (h && owners(h.owner) && l.value >= (h.kind === 'count' ? h.target || 1 : 1)) xp += XP.habit;
      }
      for (const c of data.task_completions) { const t = taskById.get(c.task_id); if (t && owners(t.owner)) xp += XP.task; }
      xp += data.journal_entries.filter((j) => owners(j.owner)).length * XP.journal;
      xp += data.checkins.filter((c) => owners(c.owner)).length * XP.checkin;
      xp += data.fund_contributions.filter((c) => c.amount > 0 && owners(c.owner)).length * XP.deposit;
      xp += data.books.filter((b) => b.status === 'done' && owners(b.owner)).length * XP.book;
      xp += data.chore_logs.filter((l) => owners(l.owner)).length * XP.chore;
      xp += data.bucket_items.filter((b) => b.done_on && owners(b.owner)).length * XP.bucket;
      const routineById = new Map(data.routines.map((r) => [r.id, r]));
      xp += data.routine_logs.filter((l) => l.finished && owners(routineById.get(l.routine_id)?.owner)).length * XP.routine;
      xp += data.workouts.filter((w) => w.status === 'done' && owners(w.owner)).length * XP.workout;
      xp += data.challenge_logs.filter((l) => l.status === 'done' && owners(l.owner)).length * XP.challengeDay;
      return xp;
    },
    level(filter) {
      const xp = d.xp(filter);
      let level = 1;
      let floor = 0;
      while (xp >= floor + levelCost(level)) { floor += levelCost(level); level++; }
      const cost = levelCost(level);
      const stage = STAGES.filter((s) => s.at <= level).pop();
      const next = STAGES.find((s) => s.at > level);
      let toNext = 0;
      if (next) { let f = floor; for (let l = level; l < next.at; l++) f += levelCost(l); toNext = f - xp; }
      return { xp, level, into: xp - floor, cost, frac: (xp - floor) / cost, stage: stage.name, next: next?.name, toNext };
    },
    journal: (owner, date) => data.journal_entries.find((j) => j.owner === owner && j.date === date),
    sleep: (owner, date) => data.sleep_logs.find((x) => x.owner === owner && x.date === date)?.hours ?? null,
    // In December people already plan the next year, but the books they finish still belong to this one.
    bookYear: () => Math.min(Number(data.settings.year) || Infinity, Number(today().slice(0, 4))),
    booksDoneIn: (year, filter) => data.books.filter((b) => b.status === 'done' && visible(b, filter) && (b.finished_on || '').startsWith(String(year))),

    // ---------- Meals and groceries ----------
    recipe: (id) => recipeById.get(id),
    recipeByTitle: (title) => { const k = String(title || '').trim().toLowerCase(); return data.recipes.find((r) => r.title.trim().toLowerCase() === k); },
    mealTitle: (m) => (m.kind === 'cook' && recipeById.get(m.recipe_id)?.title) || m.title || (m.kind === 'out' ? 'Eating out' : m.kind === 'leftovers' ? 'Leftovers' : 'A meal'),
    mealsOn: (date, slot, filter = 'all') => data.meals.filter((m) => m.date === date && (!slot || m.slot === slot) && visible(m, filter)),
    lastCooked: (id) => data.meals.filter((m) => m.recipe_id === id && m.date <= today()).reduce((a, m) => (m.date > a ? m.date : a), ''),
    // Ingredients of the meals still to cook in this week. ask = not answered yet, have = you said it is at home.
    cupboard(ws) {
      const from = ws > today() ? ws : today();
      const to = addDays(ws, 6);
      const staples = new Set((data.settings.staples || []).map(itemKey));
      const ask = new Map();
      const have = new Map();
      const meals = data.meals.filter((m) => m.kind === 'cook' && m.date >= from && m.date <= to).sort((a, b) => a.date.localeCompare(b.date));
      for (const m of meals) {
        for (const line of recipeById.get(m.recipe_id)?.ingredients || []) {
          const { qty, name } = parseItem(line);
          const key = itemKey(name);
          if (!key || staples.has(key)) continue;
          const check = checkByKey.get(`${m.id}|${key}`);
          if (check?.status === 'added') continue;
          const group = check ? have : ask;
          if (!group.has(key)) group.set(key, { key, title: name, qtys: [], meals: [], checks: [] });
          const g = group.get(key);
          g.qtys.push(qty);
          if (!g.meals.includes(m)) g.meals.push(m);
          if (check && !g.checks.includes(check.id)) g.checks.push(check.id);
        }
      }
      const finish = (map) => [...map.values()].map((g) => ({ ...g, qty: mergeQty(...g.qtys) }));
      return { ask: finish(ask), have: finish(have), meals: meals.length };
    },
    groceries: (status) => data.grocery_items.filter((g) => g.status === status),
    inbox: (filter = 'all') => data.notes.filter((n) => n.status === 'inbox' && visible(n, filter)).sort((a, b) => b.id - a.id),

    // ---------- Household ----------
    turn: whoseTurn,
    chores: (filter = 'all') => data.chores.filter((c) => visible({ owner: whoseTurn(c) }, filter)).sort((a, b) => a.next_due.localeCompare(b.next_due) || a.id - b.id),
    choresDue: (filter) => d.chores(filter).filter((c) => c.next_due <= today()),
    // How many chores of today are done. The windows of the house show it.
    homeLight() { const done = d.choreLogsOn(today()).length; const due = d.choresDue().length; return due ? done / (done + due) : 1; },
    choreLogsOn: (date, filter = 'all') => data.chore_logs.filter((l) => l.date === date && visible(l, filter)),
    lastDone: (id) => data.chore_logs.filter((l) => l.chore_id === id).at(-1),
    records: (filter = 'all') => data.home_records.filter((r) => visible(r, filter)).sort((a, b) => (a.expires_on || '9999').localeCompare(b.expires_on || '9999') || a.title.localeCompare(b.title)),
    // ok | soon | expired
    recordState(r) {
      if (!r.expires_on) return 'ok';
      if (r.expires_on < today()) return 'expired';
      return r.expires_on <= addDays(today(), r.remind_days ?? 30) ? 'soon' : 'ok';
    },

    // ---------- Bucket list ----------
    bucketState: (b) => (b.done_on ? 'done' : b.goal_id || b.event_id || b.fund_id || b.trip_id ? 'planned' : 'someday'),
    bucket: (state, filter = 'all') => data.bucket_items.filter((b) => visible(b, filter) && (!state || d.bucketState(b) === state)),

    // ---------- Calendar: your events plus trips and birthdays ----------
    events: (filter = 'all') => [...data.events.filter((e) => !extra.taken.has(e.id)), ...extra.items].filter((e) => visible(e, filter)),

    // ---------- Travel ----------
    trip: (id) => data.trips.find((t) => t.id === Number(id)),
    tripState(t) {
      if (!t.start_date) return 'idea';
      if (t.start_date > today()) return 'next';
      return tripEnd(t) >= today() ? 'now' : 'past';
    },
    trips: (state, filter = 'all') => data.trips.filter((t) => visible(t, filter) && d.tripState(t) === state).sort((a, b) => (a.start_date || '').localeCompare(b.start_date || '') || a.id - b.id),
    tripItems: (id) => data.trip_items.filter((i) => i.trip_id === id).sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || (a.time || '99').localeCompare(b.time || '99') || a.id - b.id),
    packing: (id) => data.trip_packing.filter((p) => p.trip_id === id),
    packedShare(id) { const list = d.packing(id); return list.length ? list.filter((p) => p.packed).length / list.length : 0; },
    tripMoney(id) {
      const paid = data.transactions.filter((x) => x.trip_id === id);
      return { planned: d.tripItems(id).reduce((s, i) => s + (i.cost || 0), 0), spent: paid.reduce((s, x) => s + (x.kind === 'income' ? -x.amount : x.amount), 0), rows: paid.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id) };
    },

    // ---------- People ----------
    person: (id) => data.people.find((p) => p.id === Number(id)),
    people: (filter = 'all') => data.people.filter((p) => visible(p, filter)).sort((a, b) => a.name.localeCompare(b.name)),
    birthday(p) {
      if (!p.birthday) return null;
      const [ev] = expandEvents([{ date: p.year_known ? p.birthday : `2000${p.birthday.slice(4)}`, recurrence: 'yearly' }], today(), addDays(today(), 366));
      if (!ev) return null;
      return { on: ev.on, days: daysBetween(today(), ev.on), turns: p.year_known ? Number(ev.on.slice(0, 4)) - Number(p.birthday.slice(0, 4)) : null };
    },
    talks: (id) => data.person_talks.filter((x) => x.person_id === id).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id),
    // Days over the time you wanted, or 0. Counts from the day the person was added when you have not talked yet.
    talkLate(p) {
      if (!p.keep_days) return 0;
      const since = d.talks(p.id)[0]?.date || (p.created_at || '').slice(0, 10) || today();
      return Math.max(0, daysBetween(since, today()) - p.keep_days + 1);
    },
    gifts: (id) => data.gifts.filter((g) => g.person_id === id),
    // A birthday in the next three weeks without a gift that is bought.
    giftMissing(p) {
      const b = p.give_gift && d.birthday(p);
      return !!b && b.days <= 21 && !d.gifts(p.id).some((g) => g.status === 'bought' || (g.status === 'given' && g.given_on >= addDays(today(), -30)));
    },

    // ---------- Routines ----------
    routine: (id) => data.routines.find((r) => r.id === Number(id)),
    routines: (filter = 'all') => data.routines.filter((r) => visible(r, filter)),
    routineOn: (r, date) => (r.days?.length ? r.days : [1, 2, 3, 4, 5, 6, 7]).includes(isoDow(date)),
    routinesOn: (date, filter = 'all') => {
      const order = ['morning', 'day', 'evening'];
      return d.routines(filter).filter((r) => stepsOf(r).length && d.routineOn(r, date)).sort((a, b) => order.indexOf(a.part) - order.indexOf(b.part) || a.id - b.id);
    },
    stepDone: (r, date, title) => !!routineLog.get(`${r.id}|${date}`)?.done.includes(title),
    routineSteps(r, date) { const steps = stepsOf(r); return { steps, done: steps.filter((s) => d.stepDone(r, date, s.title)).length }; },
    routineDone(r, date) {
      if (routineLog.get(`${r.id}|${date}`)?.finished) return true;
      const { steps, done } = d.routineSteps(r, date);
      return steps.length > 0 && done === steps.length;
    },
    routineStreak(r) {
      let date = today();
      if (!d.routineDone(r, date)) date = addDays(date, -1);
      let n = 0;
      for (let i = 0; i < 1000; i++, date = addDays(date, -1)) {
        if (d.routineDone(r, date)) n++;
        else if (d.routineOn(r, date)) break;
      }
      return n;
    },

    // ---------- Workouts ----------
    workout: (id) => workoutById.get(Number(id)),
    plan: (id) => data.workout_plans.find((p) => p.id === Number(id)),
    plans: (filter = 'all') => data.workout_plans.filter((p) => visible(p, filter)),
    openWorkouts: (filter = 'all') => data.workouts.filter((w) => w.status === 'open' && visible(w, filter)),
    workouts: (filter = 'all') => data.workouts.filter((w) => w.status === 'done' && visible(w, filter)).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id),
    sets: (id) => data.workout_sets.filter((s) => s.workout_id === id).sort((a, b) => a.pos - b.pos || a.id - b.id),
    // Every done set of one exercise by one person, oldest first. before = leave out this workout and later ones.
    history(owner, exercise, before = null) {
      const key = nameKey(exercise);
      return data.workout_sets.filter((s) => {
        const w = workoutById.get(s.workout_id);
        return s.done && w?.owner === owner && nameKey(s.exercise) === key && (!before || (w.id !== before.id && (w.date < before.date || (w.date === before.date && w.id < before.id))));
      }).map((s) => ({ ...s, date: workoutById.get(s.workout_id).date })).sort((a, b) => a.date.localeCompare(b.date) || a.workout_id - b.workout_id || a.id - b.id);
    },
    lastTime(w, exercise) { const all = d.history(w.owner, exercise, w); const last = all.at(-1); return last ? all.filter((s) => s.workout_id === last.workout_id) : []; },
    best: (sets) => sets.reduce((a, s) => (!a || beats(s, a) ? s : a), null),
    // Names of all exercises that were done, the most used first.
    exerciseNames(filter = 'all') {
      const n = new Map();
      for (const s of data.workout_sets) {
        if (!s.done || !visible(workoutById.get(s.workout_id) || {}, filter)) continue;
        const k = nameKey(s.exercise);
        const e = n.get(k) || { title: s.exercise, count: 0 };
        e.title = s.exercise; e.count++;
        n.set(k, e);
      }
      return [...n.values()].sort((a, b) => b.count - a.count || a.title.localeCompare(b.title)).map((e) => e.title);
    },
    plansOn: (date, filter = 'all') => d.plans(filter).filter((p) => p.days?.includes(isoDow(date))),

    // ---------- Challenges ----------
    challenge: (id) => data.challenges.find((c) => c.id === Number(id)),
    challengeState: (c) => (c.start_date > today() ? 'next' : challengeEnd(c) < today() ? 'past' : 'now'),
    challenges: (state, filter = 'all') => data.challenges.filter((c) => visible(c, filter) && (!state || d.challengeState(c) === state)).sort((a, b) => challengeEnd(a).localeCompare(challengeEnd(b)) || a.id - b.id),
    challengeDay: (c) => Math.min(c.days, Math.max(0, daysBetween(c.start_date, today()) + 1)),
    challengeMark: (c, date, who) => challengeLog.get(`${c.id}|${date}|${who}`),
    challengeCount: (c, who) => data.challenge_logs.filter((l) => l.challenge_id === c.id && l.owner === who && l.status === 'done' && l.date >= c.start_date && l.date <= challengeEnd(c)).length,
    challengeWon: (c, who) => d.challengeCount(c, who) >= challengeNeed(c),
    challengeStreak(c, who) {
      const done = (date) => date >= c.start_date && d.challengeMark(c, date, who)?.status === 'done';
      let date = challengeEnd(c) < today() ? challengeEnd(c) : today();
      if (!done(date)) date = addDays(date, -1);
      let n = 0;
      while (done(date)) { n++; date = addDays(date, -1); }
      return n;
    },
    // Days of today that still wait for a mark.
    challengesWaiting: (filter = 'all') => d.challenges('now', filter).flatMap((c) => challengePeople(c).filter((who) => !d.challengeMark(c, today(), who)).map((who) => ({ c, who }))),

    latestCheckin(owner) {
      return data.checkins.filter((c) => c.owner === owner).sort((a, b) => b.week_start.localeCompare(a.week_start))[0];
    },
  };
  return d;
}
