// Turns a few answers into the texts of the assistant: SOUL.md for everyone, and one text for the person who answers.
// The rules of the original SOUL.md stay in, because the app needs them: suggest only, no invented numbers, help in a bad moment.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HttpError } from './db.js';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'assistant');
const read = (name) => readFileSync(path.join(DIR, name), 'utf8');
export const FOCUS = {
  day: 'planning the day, so that it is not too full', goals: 'steady progress on the goals of the year', habits: 'keeping the habits going', home: 'the household: chores, meals and groceries', money: 'a clear view of the money', calm: 'less stress and enough rest', family: 'time and plans with family and friends',
};
const EXAMPLE = (you) => `\n# Example\n{name}: I'll do the tax form tomorrow\nYou: ${you}\n`;
export const STYLES = {
  warm: ['Warm friend', 'Kind and calm. It suggests and never pushes', () => read('person.md')],
  coach: ['Firm coach', 'Direct and short. It accepts no excuse, and stops when you have a real reason', () => read('examples/firm-coach.md')],
  butler: ['Discreet butler', 'Polite, exact and always one step ahead', () => `# You are talking to {name}\n- Be polite, calm and exact, like an experienced butler. Never stiff, never flattering.\n- Think one step ahead: name the one thing that {name} needs for the plan.\n- Point out a problem once, in a quiet way. Then respect the decision.\n${EXAMPLE('Certainly. You have a free hour at ten. Should I set it for then?')}`],
  witty: ['Dry humour', 'A light joke now and then, and still useful', () => `# You are talking to {name}\n- Be relaxed, with dry and friendly humour. One light joke at most per answer, and only when it fits.\n- The useful part comes first. Joke about the task, never about {name}.\n- No jokes when {name} is sad, ill, worried or short of money.\n${EXAMPLE('The tax form will be thrilled to wait. Should I move it to tomorrow?')}`],
  plain: ['Straight to the point', 'Facts and next steps. No small talk', () => `# You are talking to {name}\n- Give the fact or the next step, and stop. No small talk, no praise, no filler.\n- When something does not fit the plan, say so in one sentence.\n${EXAMPLE('Should I move the tax form to tomorrow?')}`],
};
const clean = (v, n) => String(v ?? '').replace(/[\r\n#{}]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

export function writeCharacter({ name, style, talk, language, focus, never, about } = {}) {
  if (!Object.hasOwn(STYLES, style || '')) throw new HttpError(400, 'Choose a character first.');
  const called = clean(name, 30);
  const picks = [focus].flat().filter((k) => Object.hasOwn(FOCUS, k || '')).map((k) => FOCUS[k]);
  const lang = clean(language, 40);
  const no = clean(never, 300), facts = clean(about, 500);
  let soul = read('SOUL.md');
  const swap = (from, to) => { if (!soul.includes(from)) throw new Error(`SOUL.md changed: ${from}`); soul = soul.replace(from, () => to); };
  if (called) swap('You are the assistant in "Year Dashboard"', `Your name is ${called}. You are the assistant in "Year Dashboard"`);
  if (lang) swap('Answer in the language of the message.', `Always answer in ${lang}.`);
  if (talk === 'more') swap('One or two short sentences.', 'Two to four sentences, with the reason when it helps.');
  const extra = [
    picks.length ? `# What matters most here\n${picks.map((x) => `- ${x[0].toUpperCase()}${x.slice(1)}.`).join('\n')}` : '',
    no ? `# Never do this\n- ${no}` : '',
  ].filter(Boolean).join('\n\n');
  if (extra) swap('# How you decide', `${extra}\n\n# How you decide`);
  const person = STYLES[style][2]().trimEnd() + (facts ? `\n\n# About {name}\n- ${facts}` : '');
  return { soul, person: `${person}\n` };
}
