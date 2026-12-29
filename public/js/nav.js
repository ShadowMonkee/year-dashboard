// The menu: [route, label, icon, group]. Pages in FIXED cannot be hidden.
export const NAV = [
  ['today', 'Today', 'home', ''],
  ['assistant', 'Assistant', 'chat', ''],
  ['plan', 'Plan', 'lighthouse', 'Plan'], ['calendar', 'Calendar', 'calendar', 'Plan'], ['habits', 'Habits', 'sprout', 'Plan'], ['routines', 'Routines', 'steps', 'Plan'], ['notes', 'Notes', 'note', 'Plan'],
  ['day', 'Day wrapped', 'history', 'Our year'], ['goals', 'Goals', 'target', 'Our year'], ['vision', 'Vision board', 'image', 'Our year'], ['bucket', 'Bucket list', 'lantern', 'Our year'], ['challenges', 'Challenges', 'trophy', 'Our year'],
  ['journal', 'Journal', 'pen', 'Self-care'], ['checkin', 'Check-in', 'heart', 'Self-care'], ['health', 'Health', 'scale', 'Self-care'], ['workouts', 'Workouts', 'dumbbell', 'Self-care'],
  ['meals', 'Meals', 'meal', 'Life'], ['household', 'Household', 'broom', 'Life'],
  ['money', 'Money', 'wallet', 'Life'],
  ['travel', 'Travel', 'plane', 'Life'], ['people', 'People', 'people', 'Life'], ['library', 'Library', 'book', 'Life'],
  ['settings', 'Settings', 'gear', 'App'],
];
export const FIXED = ['today', 'settings'];
// Pages for some people only. The server keeps the data of these pages from the others too.
// The keys are in who.js: 'me' is the first person, 'p2' the second. Money for two: { money: ['me', 'p2'] }. For everyone: {}.
export const ONLY = { money: 'me' };
export const mayUse = (page, user) => !ONLY[page] || [ONLY[page]].flat().includes(user);
export const pagesFor = (settings, user) => NAV.filter(([k]) => mayUse(k, user)).filter(([k]) => FIXED.includes(k) || !(settings.hiddenPages || []).includes(k));
