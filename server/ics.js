// Builds an iCalendar (.ics) file from events and dated one-off tasks.
import { together } from '../public/js/who.js';
const esc = (s = '') => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const d8 = (date) => date.replace(/-/g, '');
const t6 = (time) => time.replace(':', '') + '00';
const RRULE = { daily: 'DAILY', weekly: 'WEEKLY', monthly: 'MONTHLY', yearly: 'YEARLY' };

function nextDay(date) {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  return dt.toISOString().slice(0, 10);
}

// Fold lines longer than 75 octets, as RFC 5545 requires.
function fold(line) {
  const out = [];
  let s = line;
  while (Buffer.byteLength(s) > 75) {
    let cut = 75;
    while (Buffer.byteLength(s.slice(0, cut)) > 75) cut--;
    out.push(s.slice(0, cut));
    s = ' ' + s.slice(cut);
  }
  out.push(s);
  return out.join('\r\n');
}

export function buildIcs({ events, tasks, settings }) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const names = settings.names || {};
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Year Dashboard//Dashboard//EN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${esc(settings.title || 'Year Dashboard')}`,
  ];

  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:event-${e.id}@year-dashboard`, `DTSTAMP:${stamp}`);
    if (e.start_time) {
      lines.push(`DTSTART:${d8(e.date)}T${t6(e.start_time)}`);
      if (e.end_time) lines.push(`DTEND:${d8(e.date)}T${t6(e.end_time)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${d8(e.date)}`, `DTEND;VALUE=DATE:${d8(nextDay(e.end_date || e.date))}`);
    }
    const who = together() && names[e.owner] ? ` (${names[e.owner]})` : '';
    lines.push(`SUMMARY:${esc(e.title + who)}`);
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
    if (e.notes) lines.push(`DESCRIPTION:${esc(e.notes)}`);
    if (RRULE[e.recurrence]) {
      lines.push(`RRULE:FREQ=${RRULE[e.recurrence]}${e.until ? `;UNTIL=${d8(e.until)}` : ''}`);
    }
    lines.push('END:VEVENT');
  }

  for (const t of tasks) {
    if (!t.due_date || (t.recurrence && t.recurrence.freq && t.recurrence.freq !== 'none')) continue;
    lines.push(
      'BEGIN:VEVENT',
      `UID:task-${t.id}@year-dashboard`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${d8(t.due_date)}`,
      `DTEND;VALUE=DATE:${d8(nextDay(t.due_date))}`,
      `SUMMARY:${esc('☐ ' + t.title)}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    );
  }

  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
