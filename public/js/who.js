// Who uses this dashboard: one person, or up to eight. The browser and the server share this file.
// The first person has the key "me", the others "p2" to "p8". "us" is a thing of everyone together.
// PEOPLE and OWNERS follow the names in the settings. They stay the same arrays, so every place that holds them is up to date.
export const KEYS = ['me', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];
export const PEOPLE = ['me'];
export const OWNERS = ['me', 'us'];
export function setPeople(names = {}) {
  PEOPLE.splice(0, PEOPLE.length, 'me', ...KEYS.slice(1).filter((k) => names[k]));
  OWNERS.splice(0, OWNERS.length, ...PEOPLE, 'us');
}
export const isPerson = (key) => PEOPLE.includes(key);
export const together = () => PEOPLE.length > 1; // false: one person, so nothing asks "who?"
export const nextPerson = (key) => PEOPLE[(PEOPLE.indexOf(key) + 1) % PEOPLE.length];
export const allOfYou = () => ['you', 'both of you'][PEOPLE.length - 1] || 'all of you';
export const inWords = (list, and = '&') => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} ${and} ${list.at(-1)}`);
export const everyName = (names, and) => inWords(PEOPLE.map((k) => names[k]), and);
