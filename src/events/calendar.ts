export interface CalendarEntry { uid: string; title: string; start: number; end: number; allDay: boolean; note: string }

const escape = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');
const stamp = (s: number) => new Date(s * 1000).toISOString().replace(/[-:]|\.\d+/g, '');
/** A content line, folded at 75 bytes as RFC 5545 asks. */
function fold(line: string): string {
  const out: string[] = [];
  let cur = '', size = 0;
  for (const c of line) {
    const n = new TextEncoder().encode(c).length;
    if (size + n > 74) { out.push(cur); cur = ' '; size = 1; }
    cur += c; size += n;
  }
  return [...out, cur].join('\r\n');
}

/** One event as an .ics file, with a reminder: a day before an estimate, an hour before a real date. */
export function ics(e: CalendarEntry, nowS: number): string {
  const times = e.allDay
    ? [`DTSTART;VALUE=DATE:${stamp(e.start).slice(0, 8)}`, `DTEND;VALUE=DATE:${stamp(Math.max(e.end, e.start + 86400)).slice(0, 8)}`]
    : [`DTSTART:${stamp(e.start)}`, `DTEND:${stamp(e.end)}`];
  return `${[
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FGO 3T Solver//Events//EN', 'BEGIN:VEVENT', `UID:${e.uid}@fgo.rontaro.com`, `DTSTAMP:${stamp(nowS)}`,
    ...times, `SUMMARY:${escape(e.title)}`, `DESCRIPTION:${escape(e.note)}`, 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escape(e.title)}`, `TRIGGER:${e.allDay ? '-P1D' : '-PT1H'}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR',
  ].map(fold).join('\r\n')}\r\n`;
}

export function downloadIcs(e: CalendarEntry) {
  const url = URL.createObjectURL(new Blob([ics(e, Date.now() / 1000)], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = `${e.uid}.ics`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
