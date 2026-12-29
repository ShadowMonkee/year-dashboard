// Database layer. One SQLite file, schema defined below.
// The schema is also served at GET /api/schema so tools (and a future local AI)
// can discover every table and field.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { SECTIONS, parseItem, itemKey, mergeQty, guessSection } from '../public/js/grocery.js';
import { nextDue, whoseTurn } from '../public/js/chores.js';
import { KEYS, PEOPLE, OWNERS, setPeople, isPerson, nextPerson } from '../public/js/who.js';
import { isRecurring, occurrenceKey } from '../public/js/lib.js';
import { nameKey, stepsOf, exercisesOf, plannedSets } from '../public/js/rules.js';

export { OWNERS };

// type: text | int | real | json | bool
// Each table also gets: id, created_at, updated_at.
export const TABLES = {
  goals: {
    description: 'Yearly goals. kind=number tracks current_value/target_value. kind=milestones tracks linked one-off tasks. kind=fund tracks a savings fund.',
    columns: {
      title: { type: 'text', required: true },
      area: { type: 'text', description: 'Life area key from settings.areas' },
      owner: { type: 'text', enum: OWNERS, default: 'us' },
      year: { type: 'int' },
      kind: { type: 'text', enum: ['number', 'milestones', 'fund'], default: 'milestones' },
      target_value: { type: 'real' },
      current_value: { type: 'real', default: 0 },
      unit: { type: 'text' },
      fund_id: { type: 'int', ref: 'funds' },
      due_date: { type: 'text', description: 'YYYY-MM-DD' },
      why: { type: 'text', description: 'Why this goal matters' },
      archived: { type: 'bool', default: 0 },
    },
  },
  tasks: {
    description: 'Tasks, optionally linked to a goal. recurrence.freq: none|daily|weekdays|weekly|monthly. weekly uses recurrence.days (1=Mon..7=Sun). For recurring tasks due_date is the start date.',
    columns: {
      title: { type: 'text', required: true },
      goal_id: { type: 'int', ref: 'goals' },
      owner: { type: 'text', enum: OWNERS, default: 'us' },
      due_date: { type: 'text', description: 'YYYY-MM-DD. Empty = anytime.' },
      time: { type: 'text', description: 'HH:MM, optional' },
      recurrence: { type: 'json', default: { freq: 'none' } },
      end_date: { type: 'text', description: 'Last day a recurring task repeats' },
      minutes: { type: 'int', description: 'Rough duration' },
      energy: { type: 'text', enum: ['low', 'normal', 'high'], default: 'normal', description: 'How much energy it takes' },
      steps: { type: 'json', default: [], description: 'Small steps in order: [{title, minutes, done_on}]. Tick one with POST /api/tasks/step.' },
      moves: { type: 'int', default: 0, description: 'How many times the day of a one-off task moved later. The app counts this.' },
      state: { type: 'text', enum: ['open', 'someday', 'dropped'], default: 'open', description: 'someday = parked, hidden from Today while it has no date. dropped = let go, hidden everywhere.' },
      notes: { type: 'text' },
    },
  },
  task_completions: {
    description: 'One row per finished task occurrence. date = occurrence date (one-off tasks use their due_date, or "once").',
    columns: {
      task_id: { type: 'int', ref: 'tasks', required: true },
      date: { type: 'text', required: true },
    },
  },
  habits: {
    description: 'Daily habits. kind=check is done/not done. kind=count counts up to target (e.g. 6 glasses).',
    columns: {
      title: { type: 'text', required: true },
      owner: { type: 'text', enum: OWNERS, default: 'us' },
      kind: { type: 'text', enum: ['check', 'count'], default: 'check' },
      target: { type: 'real', default: 1 },
      unit: { type: 'text' },
      icon: { type: 'text' },
      area: { type: 'text' },
      days: { type: 'json', default: [1, 2, 3, 4, 5, 6, 7], description: 'Days of week the habit applies (1=Mon..7=Sun)' },
      color: { type: 'text', enum: ['', 'peach', 'lavender', 'sage', 'rose', 'sky', 'sand'], default: '', description: 'Tile colour. Empty = picked from the id.' },
      flower: { type: 'text', enum: ['', 'daisy', 'tulip', 'lupine', 'bell', 'poppy', 'aster'], default: '', description: 'Cut of the stone on the dial: daisy = round, tulip = pear, lupine = baguette, bell = emerald cut, poppy = cushion, aster = marquise. Empty = picked from the id.' },
      display: { type: 'text', enum: ['tile', 'water'], default: 'tile', description: 'water = also shown as the big water glass on Today' },
      archived: { type: 'bool', default: 0 },
    },
  },
  habit_logs: {
    description: 'Habit value for one day. Unique per habit_id + date.',
    columns: {
      habit_id: { type: 'int', ref: 'habits', required: true },
      date: { type: 'text', required: true },
      value: { type: 'real', default: 0 },
    },
  },
  events: {
    description: 'Calendar events. recurrence: none|daily|weekly|monthly|yearly.',
    columns: {
      title: { type: 'text', required: true },
      date: { type: 'text', required: true, description: 'YYYY-MM-DD (first occurrence)' },
      start_time: { type: 'text', description: 'HH:MM. Empty = all day.' },
      end_time: { type: 'text' },
      owner: { type: 'text', enum: OWNERS, default: 'us' },
      category: { type: 'text', enum: ['appointment', 'event', 'birthday', 'travel', 'bill', 'other'], default: 'event' },
      location: { type: 'text' },
      recurrence: { type: 'text', enum: ['none', 'daily', 'weekly', 'monthly', 'yearly'], default: 'none' },
      until: { type: 'text', description: 'Last date for a repeating event' },
      notes: { type: 'text' },
      countdown: { type: 'bool', default: 0, description: 'Show a countdown to this event on Today' },
      remind: { type: 'int', min: -1, description: 'Minutes before the start to send a reminder. Empty = the choice of each phone. -1 = never.' },
    },
  },
  funds: {
    description: 'Savings goals (car fund, trip, emergency). Saved amount = sum of fund_contributions.',
    columns: {
      name: { type: 'text', required: true },
      target: { type: 'real', required: true },
      deadline: { type: 'text' },
      owner: { type: 'text', enum: OWNERS, default: 'us' },
      notes: { type: 'text' },
      archived: { type: 'bool', default: 0 },
    },
  },
  fund_contributions: {
    description: 'Money put into (positive) or taken out of (negative) a fund.',
    columns: {
      fund_id: { type: 'int', ref: 'funds', required: true },
      amount: { type: 'real', required: true },
      date: { type: 'text', required: true },
      owner: { type: 'text', enum: OWNERS, default: 'us' },
      note: { type: 'text' },
    },
  },
  regulars: {
    description: 'Fixed income and fixed costs that repeat, such as salary, rent, insurance. date = any one day it is due.',
    columns: {
      title: { type: 'text', required: true },
      kind: { type: 'text', enum: ['cost', 'income'], default: 'cost' },
      amount: { type: 'real', required: true, min: 0 },
      every: { type: 'text', enum: ['week', 'month', 'quarter', 'half', 'year'], default: 'month' },
      date: { type: 'text' },
      until: { type: 'text', description: 'Last day of the contract. Empty = no end.' },
      notes: { type: 'text' },
      archived: { type: 'bool', default: 0 },
    },
  },
  debts: {
    description: 'Loans, credit cards and instalments. balance = what was left on balance_date. The app works out the amount of today.',
    columns: {
      title: { type: 'text', required: true },
      balance: { type: 'real', required: true, min: 0 },
      balance_date: { type: 'text', required: true },
      payment: { type: 'real', required: true, min: 0, description: 'Per month' },
      rate: { type: 'real', default: 0, min: 0, description: 'Interest per year in percent' },
      day: { type: 'int', min: 1, description: 'Day of the month of the payment' },
      notes: { type: 'text' },
      archived: { type: 'bool', default: 0 },
    },
  },
  money_months: {
    description: 'A money month that began with a tap on "Salary is in". month = YYYY-MM, the month it pays for. start = the real day. balance = the bank balance typed at balance_at.',
    columns: {
      month: { type: 'text', required: true },
      start: { type: 'text', required: true },
      balance: { type: 'real' },
      balance_at: { type: 'text' },
    },
  },
  payments: {
    description: 'Money paid for a fixed cost or a debt. logged=0: ticked as paid in that money month. logged=1: one logged payment, such as groceries for Food. It lowers what is still to pay in the money month of its date. Not spending: the fixed costs count already.',
    columns: {
      month: { type: 'text', required: true },
      regular_id: { type: 'int', ref: 'regulars' },
      debt_id: { type: 'int', ref: 'debts' },
      amount: { type: 'real', required: true, min: 0 },
      date: { type: 'text', required: true },
      logged: { type: 'int' },
      note: { type: 'text' },
    },
  },
  budget_categories: {
    description: 'Monthly budget categories. kind=expense has a monthly_limit. kind=income has an expected amount in monthly_limit.',
    columns: {
      name: { type: 'text', required: true },
      kind: { type: 'text', enum: ['expense', 'income'], default: 'expense' },
      monthly_limit: { type: 'real', default: 0 },
      sort: { type: 'int', default: 0 },
    },
  },
  transactions: {
    description: 'Income and spending, entered by hand. amount is always positive. kind says the direction.',
    columns: {
      date: { type: 'text', required: true },
      amount: { type: 'real', required: true },
      kind: { type: 'text', enum: ['expense', 'income'], default: 'expense' },
      category_id: { type: 'int', ref: 'budget_categories' },
      owner: { type: 'text', enum: OWNERS, default: 'us' },
      note: { type: 'text' },
      trip_id: { type: 'int', ref: 'trips', description: 'Set when the money was for a trip' },
    },
  },
  checkins: {
    description: 'Weekly check-in per person. scores maps area key -> 1..10.',
    columns: {
      week_start: { type: 'text', required: true, description: 'Monday, YYYY-MM-DD' },
      owner: { type: 'text', enum: OWNERS, required: true },
      scores: { type: 'json', default: {} },
      wins: { type: 'text' },
      struggles: { type: 'text' },
      focus: { type: 'text', description: 'Focus for next week' },
    },
  },
  journal_entries: {
    description: 'Daily journal per person. Unique per owner + date. Use POST /api/journal_entries/upsert.',
    unique: ['owner', 'date'],
    columns: {
      owner: { type: 'text', enum: OWNERS, required: true },
      date: { type: 'text', required: true },
      mood: { type: 'int', description: '1=rough, 2=low, 3=okay, 4=good, 5=great' },
      energy: { type: 'int', description: '0..100' },
      good: { type: 'json', default: ['', '', ''], description: 'Three good things' },
      note: { type: 'text', description: 'On your mind' },
    },
  },
  body_logs: {
    description: 'Values of a smart scale, one row per person and day. Unique per owner + date. POST /api/body_logs/upsert takes one row or a list. Values that are not sent stay as they were.',
    unique: ['owner', 'date'],
    columns: {
      owner: { type: 'text', enum: OWNERS, required: true },
      date: { type: 'text', required: true },
      time: { type: 'text' },
      weight_kg: { type: 'real', min: 0 },
      bmi: { type: 'real', min: 0 },
      body_fat_pct: { type: 'real', min: 0 },
      body_fat_kg: { type: 'real', min: 0 },
      body_fat_index: { type: 'real', min: 0 },
      muscle_kg: { type: 'real', min: 0 },
      lean_kg: { type: 'real', min: 0 },
      water_pct: { type: 'real', min: 0 },
      protein_pct: { type: 'real', min: 0 },
      bone_kg: { type: 'real', min: 0 },
      visceral_fat: { type: 'real', min: 0 },
      obesity_level: { type: 'real', min: 0 },
      ideal_weight_kg: { type: 'real', min: 0 },
      bmr_kcal: { type: 'real', min: 0 },
      metabolic_age: { type: 'real', min: 0 },
      body_score: { type: 'real', min: 0 },
      body_type: { type: 'text' },
    },
  },
  medicines: {
    description: 'Medicine and supplements that a person takes. Each is ticked once per day. Twice a day = two rows with their own time.',
    columns: {
      owner: { type: 'text', enum: PEOPLE, required: true },
      title: { type: 'text', required: true },
      dose: { type: 'text', description: 'As the person typed it, for example "1 tablet"' },
      time: { type: 'text', description: 'HH:MM of the reminder. Empty = no reminder' },
      days: { type: 'json', default: [], description: '1=Mon..7=Sun. Empty = every day' },
      stopped: { type: 'bool', default: 0 },
    },
  },
  medicine_logs: {
    description: 'One row per medicine and day. Use POST /api/medicine_logs/upsert.',
    unique: ['medicine_id', 'date'],
    columns: {
      medicine_id: { type: 'int', ref: 'medicines', required: true },
      date: { type: 'text', required: true, description: 'YYYY-MM-DD' },
      taken: { type: 'bool', default: 1 },
    },
  },
  sleep_logs: {
    description: 'Hours slept per person per night (date = the morning). Unique per owner + date. Use POST /api/sleep_logs/upsert.',
    unique: ['owner', 'date'],
    columns: {
      owner: { type: 'text', enum: OWNERS, required: true },
      date: { type: 'text', required: true },
      hours: { type: 'real', required: true },
    },
  },
  books: {
    description: 'Reading list. status: want|reading|done.',
    columns: {
      title: { type: 'text', required: true },
      author: { type: 'text' },
      owner: { type: 'text', enum: OWNERS, default: 'us' },
      status: { type: 'text', enum: ['want', 'reading', 'done'], default: 'want' },
      finished_on: { type: 'text', description: 'YYYY-MM-DD' },
      rating: { type: 'int', description: '1..5' },
      color: { type: 'text', description: 'Spine colour, CSS colour' },
      notes: { type: 'text' },
    },
  },
  vision_items: {
    description: 'Vision board cards. image is a URL from POST /api/uploads.',
    columns: {
      title: { type: 'text', required: true },
      image: { type: 'text' },
      owner: { type: 'text', enum: OWNERS, default: 'us' },
      area: { type: 'text' },
      year: { type: 'int' },
      sort: { type: 'int', default: 0 },
    },
  },
  recipes: {
    description: 'Dishes you cook. ingredients is a list of lines such as "400 g pasta".',
    columns: {
      title: { type: 'text', required: true },
      ingredients: { type: 'json', default: [], description: 'Array of strings, one ingredient each, amount first' },
      minutes: { type: 'int' },
      link: { type: 'text', description: 'Web address of the recipe' },
      notes: { type: 'text', description: 'Method or tips' },
    },
  },
  meals: {
    description: 'Planned meals. kind=cook uses recipe_id for the title and the ingredients. leftovers and out need a title.',
    columns: {
      date: { type: 'text', required: true, description: 'YYYY-MM-DD' },
      slot: { type: 'text', enum: ['breakfast', 'lunch', 'dinner'], default: 'dinner' },
      kind: { type: 'text', enum: ['cook', 'leftovers', 'out'], default: 'cook' },
      title: { type: 'text' },
      recipe_id: { type: 'int', ref: 'recipes' },
      owner: { type: 'text', enum: OWNERS, default: 'us' },
      notes: { type: 'text' },
    },
  },
  meal_checks: {
    description: 'Cupboard check answers: one row per meal and ingredient. Use POST /api/meal_checks/decide.',
    unique: ['meal_id', 'item'],
    columns: {
      meal_id: { type: 'int', ref: 'meals', required: true },
      item: { type: 'text', required: true, description: 'Normalised ingredient name' },
      status: { type: 'text', enum: ['have', 'added'], required: true },
    },
  },
  grocery_items: {
    description: 'Shared grocery list. Use POST /api/grocery_items/add, which joins amounts of the same item. archived = bought before, kept to remember its section.',
    columns: {
      title: { type: 'text', required: true },
      qty: { type: 'text' },
      section: { type: 'text', enum: SECTIONS.map(([k]) => k), default: 'other' },
      status: { type: 'text', enum: ['needed', 'bought', 'archived'], default: 'needed' },
      note: { type: 'text', description: 'For example the meal it is for' },
      times_bought: { type: 'int', default: 0 },
    },
  },
  notes: {
    description: 'Quick thoughts and notes. status=inbox is a caught thought that is not sorted yet. status=kept is a note.',
    columns: {
      title: { type: 'text' },
      body: { type: 'text' },
      owner: { type: 'text', enum: OWNERS, default: 'us' },
      status: { type: 'text', enum: ['inbox', 'kept'], default: 'inbox' },
      pinned: { type: 'bool', default: 0 },
      color: { type: 'text', enum: ['', 'peach', 'lavender', 'sage', 'rose', 'sky', 'sand'], default: '' },
    },
  },
  chores: {
    description: 'Repeating work at home. kind=chore is everyday work, kind=upkeep is rare maintenance such as a boiler service. Mark one done with POST /api/chores/done, which also moves next_due and the turn.',
    columns: {
      title: { type: 'text', required: true },
      kind: { type: 'text', enum: ['chore', 'upkeep'], default: 'chore' },
      every: { type: 'int', default: 1, min: 1, description: 'Number of units between two times' },
      unit: { type: 'text', enum: ['day', 'week', 'month', 'year'], default: 'week' },
      repeat: { type: 'text', enum: ['done', 'fixed'], default: 'done', description: 'done = count from the day it was done. fixed = keep to the schedule from start_date.' },
      next_due: { type: 'text', required: true, description: 'YYYY-MM-DD' },
      start_date: { type: 'text', description: 'First day of a fixed schedule. Empty = next_due.' },
      share: { type: 'text', get enum() { return ['alternate', ...OWNERS]; }, default: 'alternate', description: 'alternate = you take turns' },
      turn: { type: 'text', enum: PEOPLE, default: 'me', description: 'Whose turn is next, for share=alternate' },
      minutes: { type: 'int', min: 0, description: 'Rough duration' },
      notes: { type: 'text' },
    },
  },
  chore_logs: {
    description: 'One row each time a chore was done. prev_* hold the state before, so the newest row can be undone with POST /api/chores/undo.',
    columns: {
      chore_id: { type: 'int', ref: 'chores', required: true },
      date: { type: 'text', required: true },
      owner: { type: 'text', enum: OWNERS, default: 'us', description: 'Who did it' },
      prev_due: { type: 'text' },
      prev_start: { type: 'text' },
      prev_turn: { type: 'text' },
    },
  },
  home_records: {
    description: 'Warranties and important documents: when they expire and where they are. Do not store document numbers here.',
    columns: {
      title: { type: 'text', required: true },
      kind: { type: 'text', enum: ['warranty', 'document'], default: 'warranty' },
      owner: { type: 'text', enum: OWNERS, default: 'us' },
      place: { type: 'text', description: 'Where the paper or the thing is' },
      bought_on: { type: 'text', description: 'YYYY-MM-DD' },
      shop: { type: 'text' },
      price: { type: 'real' },
      expires_on: { type: 'text', description: 'YYYY-MM-DD. Empty = never.' },
      remind_days: { type: 'int', default: 30, min: 0, description: 'Start to warn this many days before expires_on' },
      image: { type: 'text', description: 'Picture of the receipt, a URL from POST /api/uploads' },
      notes: { type: 'text' },
    },
  },
  bucket_items: {
    description: 'Things to do together someday. It has a plan when goal_id, event_id, fund_id or trip_id is set. It is done when done_on is set.',
    columns: {
      title: { type: 'text', required: true },
      owner: { type: 'text', enum: OWNERS, default: 'us' },
      size: { type: 'text', enum: ['evening', 'day', 'weekend', 'big'], default: 'day', description: 'How much time it needs. big = a week or more.' },
      cost: { type: 'real', min: 0, description: 'Rough cost' },
      link: { type: 'text' },
      notes: { type: 'text' },
      goal_id: { type: 'int', ref: 'goals' },
      event_id: { type: 'int', ref: 'events' },
      fund_id: { type: 'int', ref: 'funds' },
      trip_id: { type: 'int', ref: 'trips' },
      done_on: { type: 'text', description: 'YYYY-MM-DD' },
      memory: { type: 'text', description: 'What you want to remember about it' },
      image: { type: 'text', description: 'Photo, a URL from POST /api/uploads' },
    },
  },
  trips: {
    description: 'Trips. Without start_date a trip is an idea. A trip with dates shows on the calendar by itself. event_id links an older calendar event that the trip replaces.',
    columns: {
      title: { type: 'text', required: true },
      place: { type: 'text' },
      start_date: { type: 'text', description: 'YYYY-MM-DD' },
      end_date: { type: 'text', description: 'YYYY-MM-DD, the last day' },
      owner: { type: 'text', enum: OWNERS, default: 'us', description: 'Who travels' },
      budget: { type: 'real', min: 0 },
      fund_id: { type: 'int', ref: 'funds', description: 'Savings goal for this trip' },
      event_id: { type: 'int', ref: 'events' },
      image: { type: 'text', description: 'Photo, a URL from POST /api/uploads' },
      notes: { type: 'text' },
    },
  },
  trip_items: {
    description: 'Day plan and bookings of a trip. booking=todo means it still has to be booked. For a stay, date is check-in and end_date is check-out.',
    columns: {
      trip_id: { type: 'int', ref: 'trips', required: true },
      title: { type: 'text', required: true },
      kind: { type: 'text', enum: ['flight', 'train', 'car', 'stay', 'food', 'activity', 'other'], default: 'activity' },
      booking: { type: 'text', enum: ['none', 'todo', 'booked'], default: 'none' },
      date: { type: 'text', description: 'YYYY-MM-DD. Empty = no day yet.' },
      time: { type: 'text', description: 'HH:MM' },
      end_date: { type: 'text' },
      place: { type: 'text' },
      code: { type: 'text', description: 'Booking code' },
      cost: { type: 'real', min: 0 },
      link: { type: 'text' },
      notes: { type: 'text' },
    },
  },
  trip_packing: {
    description: 'Packing list of a trip.',
    columns: {
      trip_id: { type: 'int', ref: 'trips', required: true },
      title: { type: 'text', required: true },
      owner: { type: 'text', enum: OWNERS, default: 'us', description: 'Who packs it' },
      packed: { type: 'bool', default: 0 },
    },
  },
  people: {
    description: 'Family and friends. A birthday shows on the calendar by itself. event_id links an older birthday event that it replaces.',
    columns: {
      name: { type: 'text', required: true },
      circle: { type: 'text', enum: ['family', 'friends', 'other'], default: 'friends' },
      owner: { type: 'text', enum: OWNERS, default: 'us', description: 'Whose contact' },
      birthday: { type: 'text', description: 'YYYY-MM-DD' },
      year_known: { type: 'bool', default: 1, description: 'false = the year in birthday is not the real one' },
      give_gift: { type: 'bool', default: 1, description: 'Remind us of a birthday gift' },
      keep_days: { type: 'int', default: 0, min: 0, description: 'Remind us when we have not talked for this many days. 0 = never.' },
      phone: { type: 'text' },
      likes: { type: 'text', description: 'What they like, sizes, allergies' },
      notes: { type: 'text' },
      event_id: { type: 'int', ref: 'events' },
    },
  },
  person_talks: {
    description: 'Each time you talked to or met a person.',
    columns: {
      person_id: { type: 'int', ref: 'people', required: true },
      date: { type: 'text', required: true },
      owner: { type: 'text', enum: OWNERS, default: 'us' },
      note: { type: 'text', description: 'What it was about' },
    },
  },
  gifts: {
    description: 'Gift ideas per person.',
    columns: {
      person_id: { type: 'int', ref: 'people', required: true },
      title: { type: 'text', required: true },
      status: { type: 'text', enum: ['idea', 'bought', 'given'], default: 'idea' },
      cost: { type: 'real', min: 0 },
      link: { type: 'text' },
      given_on: { type: 'text', description: 'YYYY-MM-DD' },
      notes: { type: 'text' },
    },
  },
  routines: {
    description: 'Ordered checklists, such as a morning routine. A routine of us is done together, with one shared list. Tick a step with POST /api/routines/check.',
    columns: {
      title: { type: 'text', required: true },
      owner: { type: 'text', enum: OWNERS, default: 'us' },
      part: { type: 'text', enum: ['morning', 'day', 'evening'], default: 'morning' },
      days: { type: 'json', default: [1, 2, 3, 4, 5, 6, 7], description: '1=Mon..7=Sun' },
      steps: { type: 'json', default: [], description: 'In order: [{title, minutes}]. minutes is optional. Titles are unique in one routine.' },
    },
  },
  day_plans: {
    description: 'One row per person and day. picks = up to three keys such as "task-12" or "chore-3". minutes = free time that day. closed = the evening look back is done.',
    unique: ['owner', 'date'],
    columns: {
      date: { type: 'text', required: true, description: 'YYYY-MM-DD' },
      owner: { type: 'text', enum: PEOPLE, default: 'me' },
      picks: { type: 'json', default: [] },
      minutes: { type: 'int', min: 0 },
      closed: { type: 'bool', default: 0 },
    },
  },
  week_plans: {
    description: 'One row per week, shared by everyone. week = its Monday. goal = the one thing you want that week. planned = you went through the week plan.',
    unique: ['week'],
    columns: {
      week: { type: 'text', required: true, description: 'YYYY-MM-DD, a Monday' },
      goal: { type: 'text' },
      goal_done: { type: 'bool', default: 0 },
      planned: { type: 'bool', default: 0 },
    },
  },
  routine_logs: {
    description: 'One row per routine and day. done = titles of the ticked steps. finished = every step was ticked. Use POST /api/routines/check.',
    unique: ['routine_id', 'date'],
    columns: {
      routine_id: { type: 'int', ref: 'routines', required: true },
      date: { type: 'text', required: true },
      done: { type: 'json', default: [] },
      finished: { type: 'bool', default: 0 },
    },
  },
  workout_plans: {
    description: 'Training plans. A plan of us can be started by each person, with their own weights. Start one with POST /api/workouts/start.',
    columns: {
      title: { type: 'text', required: true },
      owner: { type: 'text', enum: OWNERS, default: 'us' },
      days: { type: 'json', default: [], description: 'Days to train, 1=Mon..7=Sun. Empty = any day.' },
      exercises: { type: 'json', default: [], description: 'In order: [{title, kind: reps|time|cardio, sets, reps, kg, secs, km}], or text such as "Squat 3x8 40 kg"' },
    },
  },
  workouts: {
    description: 'Training sessions of one person. status=open is running now. Finish it with POST /api/workouts/finish.',
    columns: {
      title: { type: 'text', required: true },
      owner: { type: 'text', enum: PEOPLE, required: true },
      date: { type: 'text', required: true, description: 'YYYY-MM-DD' },
      plan_id: { type: 'int', ref: 'workout_plans' },
      status: { type: 'text', enum: ['open', 'done'], default: 'done' },
      minutes: { type: 'int', min: 0 },
      notes: { type: 'text' },
    },
  },
  workout_sets: {
    description: 'Sets of a workout. kind=reps uses reps and kg, time uses secs, cardio uses km and secs. done=false is planned, not done yet.',
    columns: {
      workout_id: { type: 'int', ref: 'workouts', required: true },
      exercise: { type: 'text', required: true },
      kind: { type: 'text', enum: ['reps', 'time', 'cardio'], default: 'reps' },
      pos: { type: 'int', default: 0, description: 'Order of the exercise in the workout' },
      reps: { type: 'int', min: 0 },
      kg: { type: 'real', min: 0 },
      secs: { type: 'int', min: 0 },
      km: { type: 'real', min: 0 },
      done: { type: 'bool', default: 0 },
    },
  },
  challenges: {
    description: 'Challenges with a fixed number of days. In a challenge of us, each person marks their own days.',
    columns: {
      title: { type: 'text', required: true },
      owner: { type: 'text', enum: OWNERS, default: 'us' },
      start_date: { type: 'text', required: true, description: 'YYYY-MM-DD' },
      days: { type: 'int', default: 30, min: 1, description: 'How many days it takes' },
      skips: { type: 'int', default: 0, min: 0, description: 'Days you may miss and still win' },
      reward: { type: 'text' },
      notes: { type: 'text' },
    },
  },
  challenge_logs: {
    description: 'One row per challenge, day and person. No row = not marked yet. Use POST /api/challenge_logs/upsert.',
    unique: ['challenge_id', 'date', 'owner'],
    columns: {
      challenge_id: { type: 'int', ref: 'challenges', required: true },
      date: { type: 'text', required: true },
      owner: { type: 'text', enum: PEOPLE, required: true },
      status: { type: 'text', enum: ['done', 'missed'], default: 'done' },
    },
  },
};

// What deleting a row does to rows that point at it.
const CASCADE = {
  goals: [['tasks', 'goal_id', 'null'], ['bucket_items', 'goal_id', 'null']],
  events: [['bucket_items', 'event_id', 'null'], ['trips', 'event_id', 'null'], ['people', 'event_id', 'null']],
  trips: [['trip_items', 'trip_id', 'delete'], ['trip_packing', 'trip_id', 'delete'], ['transactions', 'trip_id', 'null'], ['bucket_items', 'trip_id', 'null']],
  people: [['person_talks', 'person_id', 'delete'], ['gifts', 'person_id', 'delete']],
  medicines: [['medicine_logs', 'medicine_id', 'delete']],
  chores: [['chore_logs', 'chore_id', 'delete']],
  tasks: [['task_completions', 'task_id', 'delete']],
  habits: [['habit_logs', 'habit_id', 'delete']],
  funds: [['fund_contributions', 'fund_id', 'delete'], ['goals', 'fund_id', 'null'], ['bucket_items', 'fund_id', 'null'], ['trips', 'fund_id', 'null']],
  regulars: [['payments', 'regular_id', 'delete']],
  debts: [['payments', 'debt_id', 'delete']],
  budget_categories: [['transactions', 'category_id', 'null']],
  recipes: [['meals', 'recipe_id', 'null']],
  meals: [['meal_checks', 'meal_id', 'delete']],
  routines: [['routine_logs', 'routine_id', 'delete']],
  workout_plans: [['workouts', 'plan_id', 'null']],
  workouts: [['workout_sets', 'workout_id', 'delete']],
  challenges: [['challenge_logs', 'challenge_id', 'delete']],
};

// The data of the Money page. Only the people of that page get it, see ONLY in nav.js.
export const MONEY_TABLES = ['funds', 'fund_contributions', 'budget_categories', 'transactions', 'regulars', 'debts', 'money_months', 'payments'];
export const MONEY_SETTINGS = ['everyday', 'payday'];

export const DEFAULT_SETTINGS = {
  names: { me: 'Me', us: 'Us' }, // more people: p2 to p8, see who.js
  year: new Date().getMonth() === 11 ? new Date().getFullYear() + 1 : new Date().getFullYear(),
  currency: 'EUR',
  numberLocale: 'de-DE',
  title: 'Year Dashboard',
  sleepGoal: 8,
  readingGoal: 12,
  payday: 1, // the money month starts on this day. 0 or 1 = normal calendar months
  everyday: 0, // money for food, fuel, fun per month, while there are no budgets per category
  hiddenPages: [],
  keepAwake: false,
  staples: ['salt', 'pepper', 'water'],
  looks: [], // looks that people made: [{ id: 'own-...', name, colors: { page, cards, text, accent, dial } }], at most 2
  areas: [
    { key: 'work', label: 'Career & work' },
    { key: 'money', label: 'Money' },
    { key: 'health', label: 'Health & body' },
    { key: 'mind', label: 'Mind & calm' },
    { key: 'love', label: 'Love' },
    { key: 'family', label: 'Family & friends' },
    { key: 'home', label: 'Home' },
    { key: 'fun', label: 'Fun & adventure' },
  ],
};

const SQL_TYPE = { text: 'TEXT', int: 'INTEGER', real: 'REAL', json: 'TEXT', bool: 'INTEGER' };

// Before version 1 there were always two people, and the second one had the key "wife". Old data and old backups become "p2".
const WHO_COLUMNS = ['owner', 'turn', 'share', 'prev_turn'];
const newKey = (v) => (v === 'wife' ? 'p2' : v);
function newNames(names) {
  if (!names || !('wife' in names)) return names;
  const { wife, ...rest } = names;
  return { ...rest, p2: rest.p2 || wife || 'Partner' };
}
function modern(data) {
  const out = { ...data };
  if (data.settings) out.settings = { ...data.settings, ...(data.settings.names ? { names: newNames(data.settings.names) } : {}) };
  for (const name of Object.keys(TABLES)) {
    if (Array.isArray(data[name])) out[name] = data[name].map((row) => (WHO_COLUMNS.some((c) => row?.[c] === 'wife') ? { ...row, ...Object.fromEntries(WHO_COLUMNS.filter((c) => c in row).map((c) => [c, newKey(row[c])])) } : row));
  }
  return out;
}
function upgrade(db) {
  if (db.prepare('PRAGMA user_version').get().user_version >= 1) return;
  db.exec('BEGIN');
  try {
    let found = 0;
    for (const [name, def] of Object.entries(TABLES)) for (const col of WHO_COLUMNS) if (def.columns[col]) found += Number(db.prepare(`UPDATE ${name} SET ${col} = 'p2' WHERE ${col} = 'wife'`).run().changes);
    const row = db.prepare("SELECT value FROM settings WHERE key = 'names'").get();
    if (!row && found) db.prepare("INSERT INTO settings (key, value) VALUES ('names', ?)").run(JSON.stringify({ me: 'Me', p2: 'Partner', us: 'Us' }));
    if (row) db.prepare("UPDATE settings SET value = ? WHERE key = 'names'").run(JSON.stringify(newNames(JSON.parse(row.value))));
    db.exec('PRAGMA user_version = 1');
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}
// replace = names from a backup: they count as they are. Otherwise people can be renamed and added, never lost.
function cleanNames(next, old, replace) {
  const out = {};
  for (const k of [...KEYS, 'us']) {
    const name = String(next[k] ?? (replace ? '' : old[k]) ?? '').trim().slice(0, 40);
    if (!name && !replace && old[k] && k !== 'us') throw new HttpError(400, 'Every person needs a name.');
    if (name) out[k] = name;
  }
  const people = KEYS.filter((k) => out[k]).map((k) => out[k].toLowerCase());
  if (!replace && new Set(people).size < people.length) throw new HttpError(400, 'Two people have the same name. Make them different.');
  return { ...out, me: out.me || 'Me', us: out.us || 'Us' };
}

// The looks go into the page as colours, so only real colour codes pass. drop = skip what is wrong (a backup), otherwise say it.
const LOOK_COLORS = ['page', 'cards', 'text', 'accent', 'dial'];
function cleanLooks(list, drop) {
  const good = (x) => /^own-[a-z0-9]{1,16}$/.test(x?.id) && String(x.name ?? '').trim() && LOOK_COLORS.every((k) => /^#[0-9a-f]{6}$/i.test(x.colors?.[k]));
  const looks = Array.isArray(list) ? list : [];
  if (!drop) {
    if (!Array.isArray(list) || !looks.every(good) || new Set(looks.map((x) => x.id)).size < looks.length) throw new HttpError(400, 'A look needs an id like "own-1", a name, and the colours page, cards, text, accent and dial as #rrggbb.');
    if (looks.length > 2) throw new HttpError(400, 'There are already 2 own looks. Delete one first.');
  }
  return looks.filter(good).slice(0, 2).map((x) => ({ id: x.id, name: String(x.name).trim().slice(0, 24), colors: Object.fromEntries(LOOK_COLORS.map((k) => [k, x.colors[k].toLowerCase()])) }));
}

export function openDb(file) {
  mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = OFF;');
  db.exec('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)');
  for (const [name, def] of Object.entries(TABLES)) {
    db.exec(`CREATE TABLE IF NOT EXISTS ${name} (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT, updated_at TEXT)`);
    // Add any column that is missing, so the schema can grow without migrations.
    const have = new Set(db.prepare(`PRAGMA table_info(${name})`).all().map((c) => c.name));
    for (const [col, c] of Object.entries(def.columns)) {
      if (!have.has(col)) db.exec(`ALTER TABLE ${name} ADD COLUMN ${col} ${SQL_TYPE[c.type]}`);
    }
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS ux_task_done ON task_completions(task_id, date)');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS ux_habit_day ON habit_logs(habit_id, date)');
  for (const [name, def] of Object.entries(TABLES)) {
    if (def.unique) db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS ux_${name} ON ${name}(${def.unique.join(', ')})`);
  }
  upgrade(db);
  return db;
}

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');

function coerce(table, col, c, v) {
  if (v === undefined) return undefined;
  if (v === null || v === '') return c.type === 'json' ? JSON.stringify(c.default ?? null) : null;
  switch (c.type) {
    case 'int': {
      const n = Number(v);
      if (!Number.isFinite(n)) throw new HttpError(400, `${table}.${col} must be a number`);
      if (c.min != null && n < c.min) throw new HttpError(400, `${table}.${col} must be ${c.min} or more`);
      return Math.trunc(n);
    }
    case 'real': {
      const n = Number(v);
      if (!Number.isFinite(n)) throw new HttpError(400, `${table}.${col} must be a number`);
      if (c.min != null && n < c.min) throw new HttpError(400, `${table}.${col} must be ${c.min} or more`);
      return n;
    }
    case 'bool': return v ? 1 : 0;
    case 'json': return typeof v === 'string' ? v : JSON.stringify(v);
    default: {
      const s = String(v);
      if (c.enum && !c.enum.includes(s)) throw new HttpError(400, `${table}.${col} must be one of: ${c.enum.join(', ')}`);
      return s;
    }
  }
}

function decode(table, row) {
  if (!row) return row;
  const def = TABLES[table].columns;
  for (const [col, c] of Object.entries(def)) {
    if (c.type === 'json' && typeof row[col] === 'string') {
      try { row[col] = JSON.parse(row[col]); } catch { /* keep raw */ }
    }
    if (c.type === 'json' && row[col] == null) row[col] = structuredClone(c.default ?? null);
    if (c.type === 'bool') row[col] = !!row[col];
  }
  return { ...row };
}

export function makeRepo(db) {
  const table = (name) => {
    const def = TABLES[name];
    if (!def) throw new HttpError(404, `Unknown table: ${name}`);
    return def;
  };

  const now = () => new Date().toISOString();
  // Writes a row exactly as it was, with its own id.
  function insertRow(name, row) {
    const cols = ['id', 'created_at', 'updated_at'];
    const vals = [Number(row.id), row.created_at || now(), row.updated_at || now()];
    for (const [col, c] of Object.entries(table(name).columns)) {
      const v = coerce(name, col, c, row[col]);
      if (v !== undefined) { cols.push(col); vals.push(v); }
    }
    db.prepare(`INSERT INTO ${name} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...vals);
  }

  const repo = {
    // For Undo: put one row back as it was. before = null means the row did not exist.
    putBack(name, id, before) {
      table(name);
      db.prepare(`DELETE FROM ${name} WHERE id = ?`).run(Number(id));
      if (before) insertRow(name, before);
    },
    list(name, filters = {}) {
      const def = table(name);
      const where = [];
      const args = [];
      for (const [k, v] of Object.entries(filters)) {
        if (k === 'id' || def.columns[k]) { where.push(`${k} = ?`); args.push(v); }
      }
      const sql = `SELECT * FROM ${name}${where.length ? ' WHERE ' + where.join(' AND ') : ''} ORDER BY id`;
      return db.prepare(sql).all(...args).map((r) => decode(name, r));
    },
    get(name, id) {
      table(name);
      const row = db.prepare(`SELECT * FROM ${name} WHERE id = ?`).get(Number(id));
      if (!row) throw new HttpError(404, `${name} ${id} not found`);
      return decode(name, row);
    },
    create(name, body) {
      const def = table(name);
      const cols = [];
      const vals = [];
      for (const [col, c] of Object.entries(def.columns)) {
        let v = body[col];
        if ((v === undefined || v === '') && c.default !== undefined) v = c.default;
        if ((v === undefined || v === null || v === '') && c.required) throw new HttpError(400, `${name}.${col} is required`);
        const out = coerce(name, col, c, v);
        if (out !== undefined) { cols.push(col); vals.push(out); }
      }
      cols.push('created_at', 'updated_at');
      vals.push(now(), now());
      const res = db.prepare(`INSERT INTO ${name} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...vals);
      return repo.get(name, res.lastInsertRowid);
    },
    update(name, id, body) {
      const def = table(name);
      const before = repo.get(name, id);
      const sets = [];
      const vals = [];
      // A one-off task that gets a later day was put off once more.
      if (name === 'tasks' && !('moves' in body) && before.due_date && body.due_date > before.due_date && !isRecurring(before) && !isRecurring({ ...before, ...body })) body = { ...body, moves: (before.moves || 0) + 1 };
      for (const [col, c] of Object.entries(def.columns)) {
        if (!(col in body)) continue;
        if ((body[col] === null || body[col] === '') && c.required) throw new HttpError(400, `${name}.${col} is required`);
        sets.push(`${col} = ?`);
        vals.push(coerce(name, col, c, body[col]));
      }
      sets.push('updated_at = ?');
      vals.push(now());
      db.prepare(`UPDATE ${name} SET ${sets.join(', ')} WHERE id = ?`).run(...vals, Number(id));
      if (name === 'routines' && 'steps' in body) repo.recheckRoutine(Number(id));
      if (name === 'tasks' && 'due_date' in body) repo.moveTicks(before);
      return repo.get(name, id);
    },
    remove(name, id) {
      table(name);
      const row = repo.get(name, id);
      // A planned meal takes its title from the dish, so keep the title when the dish goes.
      if (name === 'recipes') db.prepare('UPDATE meals SET title = ? WHERE recipe_id = ?').run(row.title, row.id);
      for (const [child, col, mode] of CASCADE[name] || []) {
        if (mode === 'delete') db.prepare(`DELETE FROM ${child} WHERE ${col} = ?`).run(Number(id));
        else db.prepare(`UPDATE ${child} SET ${col} = NULL WHERE ${col} = ?`).run(Number(id));
      }
      db.prepare(`DELETE FROM ${name} WHERE id = ?`).run(Number(id));
    },
    toggleTask(task_id, date) {
      const task = repo.get('tasks', task_id);
      if (!date) throw new HttpError(400, 'date is required');
      // A one-off task is done once, under its own date, no matter on which day the tick came.
      date = occurrenceKey(task, String(date));
      const existing = db.prepare('SELECT id FROM task_completions WHERE task_id = ? AND date = ?').get(Number(task_id), String(date));
      if (existing) {
        db.prepare('DELETE FROM task_completions WHERE id = ?').run(existing.id);
        return { task_id: Number(task_id), date, done: false };
      }
      repo.create('task_completions', { task_id, date });
      return { task_id: Number(task_id), date, done: true };
    },
    setHabit(habit_id, date, value) {
      repo.get('habits', habit_id);
      if (!date) throw new HttpError(400, 'date is required');
      const v = Math.max(0, Number(value) || 0);
      const existing = db.prepare('SELECT id FROM habit_logs WHERE habit_id = ? AND date = ?').get(Number(habit_id), String(date));
      if (existing) return repo.update('habit_logs', existing.id, { value: v });
      return repo.create('habit_logs', { habit_id, date, value: v });
    },
    // Create or update the row that matches the table's unique columns.
    upsert(name, body) {
      const def = table(name);
      if (!def.unique) throw new HttpError(400, `${name} has no unique key, use POST /api/${name}`);
      for (const k of def.unique) if (body[k] == null || body[k] === '') throw new HttpError(400, `${name}.${k} is required`);
      const existing = db.prepare(`SELECT id FROM ${name} WHERE ${def.unique.map((k) => `${k} = ?`).join(' AND ')}`)
        .get(...def.unique.map((k) => String(body[k])));
      return existing ? repo.update(name, existing.id, body) : repo.create(name, body);
    },
    // Put something on the grocery list. An item that is already there gets a larger amount.
    addGrocery(body) {
      const parsed = body.qty ? { qty: String(body.qty).trim(), name: String(body.title ?? '').trim() } : parseItem(body.title);
      if (!parsed.name) throw new HttpError(400, 'grocery_items.title is required');
      const key = itemKey(parsed.name);
      const same = repo.list('grocery_items').filter((g) => itemKey(g.title) === key);
      const open = same.find((g) => g.status === 'needed');
      if (open) {
        const notes = [...new Set([open.note, body.note].filter(Boolean).flatMap((n) => n.split(', ')))].join(', ');
        return repo.update('grocery_items', open.id, { qty: mergeQty(open.qty, parsed.qty), note: notes, ...(body.section ? { section: body.section } : {}) });
      }
      const old = same.at(-1);
      if (old) return repo.update('grocery_items', old.id, { title: parsed.name, qty: parsed.qty, note: body.note || '', status: 'needed', section: body.section || old.section });
      return repo.create('grocery_items', { title: parsed.name, qty: parsed.qty, note: body.note, section: body.section || guessSection(parsed.name) });
    },
    clearBought() {
      return db.prepare("UPDATE grocery_items SET status = 'archived', times_bought = COALESCE(times_bought, 0) + 1, updated_at = ? WHERE status = 'bought'").run(now()).changes;
    },
    // Cupboard check answer for one ingredient. Safe to send twice: only new answers count.
    decideIngredient({ title, qty, note, meal_ids, status }) {
      if (!['have', 'added'].includes(status)) throw new HttpError(400, 'status must be have or added');
      const item = itemKey(title);
      if (!item || !Array.isArray(meal_ids) || !meal_ids.length) throw new HttpError(400, 'title and meal_ids are required');
      const seen = db.prepare('SELECT id FROM meal_checks WHERE meal_id = ? AND item = ?');
      const fresh = meal_ids.filter((id) => { repo.get('meals', id); return !seen.get(Number(id), item); });
      for (const meal_id of fresh) repo.create('meal_checks', { meal_id, item, status });
      if (fresh.length && status === 'added') return repo.addGrocery({ title, qty, note });
      return null;
    },
    // Someone did a chore. Send `due` (the next_due you saw) so two phones cannot both count the same time.
    doneChore({ chore_id, owner, date, due }) {
      const chore = repo.get('chores', chore_id);
      if (!isDate(date)) throw new HttpError(400, 'date is required, as YYYY-MM-DD');
      if (due && due !== chore.next_due) throw new HttpError(409, 'This chore is already done.');
      const who = owner || whoseTurn(chore);
      const log = repo.create('chore_logs', { chore_id: chore.id, date, owner: who, prev_due: chore.next_due, prev_start: chore.start_date, prev_turn: chore.turn });
      const patch = { next_due: nextDue(chore, date), start_date: chore.start_date || chore.next_due };
      if (chore.share === 'alternate' && who !== 'us') patch.turn = nextPerson(who);
      return { chore: repo.update('chores', chore.id, patch), log };
    },
    undoChore({ log_id }) {
      const log = repo.get('chore_logs', log_id);
      const last = db.prepare('SELECT MAX(id) AS id FROM chore_logs WHERE chore_id = ?').get(log.chore_id).id;
      if (last !== log.id) throw new HttpError(409, 'Only the last time can be undone.');
      const chore = repo.update('chores', log.chore_id, { next_due: log.prev_due, start_date: log.prev_start, turn: log.prev_turn });
      repo.remove('chore_logs', log.id);
      return { chore };
    },
    // The open step was removed from the list: then the newest day may be complete now.
    recheckRoutine(id) {
      const titles = stepsOf(repo.get('routines', id)).map((s) => s.title);
      const log = repo.list('routine_logs', { routine_id: id }).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
      if (log && !log.finished && titles.length && titles.every((t) => log.done.includes(t))) repo.update('routine_logs', log.id, { finished: true });
    },
    // Tick or untick one step. Sending the same thing twice changes nothing, so two phones can work on one list.
    // Tick a small step of a task. A repeating task starts with empty steps each day.
    // A one-off task that gets another day keeps its ticks: the done mark and the small steps.
    moveTicks(before) {
      const task = repo.get('tasks', before.id);
      if (isRecurring(before) || isRecurring(task)) return;
      const from = occurrenceKey(before);
      const to = occurrenceKey(task);
      if (from === to) return;
      db.prepare('DELETE FROM task_completions WHERE task_id = ? AND date = ?').run(task.id, to);
      db.prepare('UPDATE task_completions SET date = ? WHERE task_id = ? AND date = ?').run(to, task.id, from);
      const steps = stepsOf(task);
      if (steps.some((s) => s.done_on === from)) repo.update('tasks', task.id, { steps: steps.map((s) => (s.done_on === from ? { ...s, done_on: to } : s)) });
    },
    taskStep({ task_id, date, step, done }) {
      const task = repo.get('tasks', task_id);
      if (!isDate(date)) throw new HttpError(400, 'date is required, as YYYY-MM-DD');
      const steps = stepsOf(task);
      const hit = steps.find((s) => nameKey(s.title) === nameKey(step));
      if (!hit) throw new HttpError(404, 'This step is not in the task any more.');
      hit.done_on = done === false ? null : occurrenceKey(task, date);
      return repo.update('tasks', task.id, { steps });
    },
    checkStep({ routine_id, date, step, done }) {
      const routine = repo.get('routines', routine_id);
      if (!isDate(date)) throw new HttpError(400, 'date is required, as YYYY-MM-DD');
      const titles = stepsOf(routine).map((s) => s.title);
      const title = titles.find((t) => nameKey(t) === nameKey(step));
      if (!title) throw new HttpError(404, 'This step is not in the routine any more.');
      const [log] = repo.list('routine_logs', { routine_id: routine.id, date });
      const ticked = new Set(log?.done || []);
      if (done === false) ticked.delete(title); else ticked.add(title);
      return repo.upsert('routine_logs', { routine_id: routine.id, date, done: [...ticked], finished: titles.every((t) => ticked.has(t)) });
    },
    // Start a plan, or an empty workout with a title. The weights of last time are filled in.
    startWorkout({ plan_id, owner, date, title }) {
      if (!isPerson(owner)) throw new HttpError(400, `owner must be one of: ${PEOPLE.join(', ')}`);
      if (!isDate(date)) throw new HttpError(400, 'date is required, as YYYY-MM-DD');
      const plan = plan_id ? repo.get('workout_plans', plan_id) : null;
      const [open] = repo.list('workouts', { owner, status: 'open' });
      if (open) {
        if (plan && open.plan_id === plan.id) return open;
        throw new HttpError(409, `“${open.title}” is still running. Finish it first.`);
      }
      const old = db.prepare("SELECT s.*, w.date FROM workout_sets s JOIN workouts w ON w.id = s.workout_id WHERE w.owner = ? AND w.status = 'done' AND s.done = 1 ORDER BY w.date DESC, w.id DESC, s.id").all(owner);
      const lastSets = (name) => { const mine = old.filter((s) => nameKey(s.exercise) === nameKey(name)); return mine.filter((s) => s.workout_id === mine[0].workout_id); };
      const workout = repo.create('workouts', { title: plan?.title || title || 'Workout', owner, date, plan_id: plan?.id, status: 'open' });
      for (const s of plan ? plannedSets(plan, lastSets) : []) repo.create('workout_sets', { ...s, workout_id: workout.id });
      return workout;
    },
    // Close a workout. Sets that were not done go away. The time runs from the start to the last set.
    finishWorkout({ workout_id }) {
      const w = repo.get('workouts', workout_id);
      if (w.status === 'done') return w;
      const done = repo.list('workout_sets', { workout_id: w.id }).filter((s) => s.done);
      if (!done.length) throw new HttpError(400, 'Tick at least one set first, or delete the workout.');
      db.prepare('DELETE FROM workout_sets WHERE workout_id = ? AND done = 0').run(w.id);
      const last = Math.max(...done.map((s) => Date.parse(s.updated_at)));
      return repo.update('workouts', w.id, { status: 'done', minutes: Math.max(1, Math.round((last - Date.parse(w.created_at)) / 60000)) });
    },
    // Rename an exercise in every workout and plan, so its history stays together.
    renameExercise({ from, to }) {
      const title = String(to || '').trim();
      if (!title || !nameKey(from)) throw new HttpError(400, 'from and to are required');
      const sets = repo.list('workout_sets').filter((s) => nameKey(s.exercise) === nameKey(from));
      for (const s of sets) db.prepare('UPDATE workout_sets SET exercise = ? WHERE id = ?').run(title, s.id);
      for (const p of repo.list('workout_plans')) {
        const list = exercisesOf(p);
        if (!list.some((x) => nameKey(x.title) === nameKey(from))) continue;
        const next = list.map((x) => (nameKey(x.title) === nameKey(from) ? { ...x, title } : x));
        repo.update('workout_plans', p.id, { exercises: next.filter((x, i) => next.findIndex((y) => nameKey(y.title) === nameKey(x.title)) === i) });
      }
      return { renamed: sets.length };
    },
    transaction(fn) {
      db.exec('BEGIN');
      try { const out = fn(); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    settings() {
      const out = structuredClone(DEFAULT_SETTINGS);
      for (const { key, value } of db.prepare('SELECT key, value FROM settings').all()) {
        try { out[key] = JSON.parse(value); } catch { /* ignore */ }
      }
      return out;
    },
    saveSettings(patch, { replace = false } = {}) {
      if (patch?.names) patch = { ...patch, names: cleanNames(patch.names, repo.settings().names, replace) };
      if (patch?.looks !== undefined) patch = { ...patch, looks: cleanLooks(patch.looks, replace) };
      const allowed = Object.keys(DEFAULT_SETTINGS);
      const stmt = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
      for (const [k, v] of Object.entries(patch || {})) {
        if (allowed.includes(k)) stmt.run(k, JSON.stringify(v));
      }
      const now = repo.settings();
      setPeople(now.names);
      return now;
    },
    all() {
      const out = { settings: repo.settings() };
      for (const name of Object.keys(TABLES)) out[name] = repo.list(name);
      return out;
    },
    importAll(file) {
      const data = modern(file);
      db.exec('BEGIN');
      try {
        if (data.settings) repo.saveSettings(data.settings, { replace: true }); // first, because the rows belong to these people
        for (const name of Object.keys(TABLES)) {
          if (!Array.isArray(data[name])) continue;
          db.exec(`DELETE FROM ${name}`);
          for (const row of data[name]) insertRow(name, row);
        }
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        setPeople(repo.settings().names);
        throw e;
      }
    },
  };
  setPeople(repo.settings().names);
  return repo;
}
