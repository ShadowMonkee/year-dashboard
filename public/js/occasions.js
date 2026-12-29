// Trips and birthdays as calendar events. Shared by the browser and the .ics export.
// A trip or a person can be linked to an older event (event_id). It then replaces that event, so nothing shows twice.
export function occasions({ trips = [], people = [], hiddenPages = [] }) {
  const items = [];
  const taken = new Set();
  if (!hiddenPages.includes('travel')) {
    for (const t of trips) {
      if (!t.start_date) continue;
      if (t.event_id) taken.add(t.event_id);
      items.push({ id: `trip-${t.id}`, title: t.title, date: t.start_date, end_date: tripEnd(t), owner: t.owner, category: 'travel', recurrence: 'none', location: t.place, countdown: true, href: `#/travel/${t.id}` });
    }
  }
  if (!hiddenPages.includes('people')) {
    for (const p of people) {
      if (!p.birthday) continue;
      if (p.event_id) taken.add(p.event_id);
      items.push({ id: `birthday-${p.id}`, title: `Birthday: ${p.name}`, name: p.name, born: p.year_known ? Number(p.birthday.slice(0, 4)) : null, date: p.year_known ? p.birthday : `2000${p.birthday.slice(4)}`, owner: p.owner, category: 'birthday', recurrence: 'yearly', countdown: false, href: `#/people/${p.id}` });
    }
  }
  return { items, taken };
}
export const tripEnd = (t) => (t.end_date && t.end_date > t.start_date ? t.end_date : t.start_date);
