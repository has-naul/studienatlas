// Writes one event as an iCalendar file (RFC 5545), for Google Calendar, Apple Calendar and Outlook.

export interface CalendarEvent {
  /** Calendar apps replace an event with the same uid instead of adding a second one. */
  uid: string;
  at: Date;
  title: string;
  description: string;
  url: string;
  /** Days before the event. */
  reminders: number[];
}

/** "20270715T215900Z". UTC needs no time zone rules, so every app shows the right moment. */
const utcStamp = (moment: Date) => `${moment.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;

const escapeText = (text: string) =>
  text
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ')
    .replace(/[\\;,]/g, '\\$&')
    .replace(/\n/g, '\\n');

/** Lines may have at most 75 bytes. The rest goes on new lines that start with a space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  let folded = '';
  let bytes = 0;
  // Goes by whole characters, so that "ü" is never cut in two.
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 75) {
      folded += '\r\n ';
      bytes = 1;
    }
    folded += char;
    bytes += size;
  }
  return folded;
}

/** `now` is the moment the file is made. */
export function icsText({ uid, at, title, description, url, reminders }: CalendarEvent, now: Date): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Studienatlas//Deadlines//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${utcStamp(now)}`,
    // Without an end, the event is the closing moment itself.
    `DTSTART:${utcStamp(at)}`,
    `SUMMARY:${escapeText(title)}`,
    `DESCRIPTION:${escapeText(description)}`,
    `URL:${url.replace(/\s/g, '%20')}`,
    'TRANSP:TRANSPARENT',
    ...reminders.flatMap((days) => [
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeText(title)}`,
      `TRIGGER:-P${days}D`,
      'END:VALARM',
    ]),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map((line) => `${fold(line)}\r\n`).join('');
}
