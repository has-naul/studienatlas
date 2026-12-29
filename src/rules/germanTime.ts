// Time in Germany. Every function takes the moment it should judge by, so nothing here reads the device clock.
import { DEFAULT_CLOSING_TIME, DEFAULT_TIME_ZONE } from '../data/schema';
import type { IsoDate, MonthDay } from '../data/schema';

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string | undefined): Intl.DateTimeFormat {
  const key = timeZone ?? '';
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

export interface LocalMoment {
  date: IsoDate;
  /** "HH:MM", 24 hours. */
  time: string;
}

/** The date and time that clocks in a time zone show. `undefined` is the zone of the student's device. */
export function momentIn(timeZone: string | undefined, moment: Date): LocalMoment {
  const part: Record<string, string> = {};
  for (const { type, value } of formatterFor(timeZone).formatToParts(moment)) part[type] = value;
  return { date: `${part.year}-${part.month}-${part.day}`, time: `${part.hour}:${part.minute}` };
}

/** Date and time in Germany, summer time included. */
export function germanMoment(moment: Date): LocalMoment {
  return momentIn(DEFAULT_TIME_ZONE, moment);
}

/** The moment at which clocks in a time zone show this date and time. */
export function toInstant(date: IsoDate, time: string, timeZone: string = DEFAULT_TIME_ZONE): Date {
  const wanted = Date.parse(`${date}T${time}:00Z`);
  let instant = wanted;
  // The second round corrects the offset when the first guess fell on the other side of a clock change.
  for (let round = 0; round < 2; round++) {
    const shown = momentIn(timeZone, new Date(instant));
    instant += wanted - Date.parse(`${shown.date}T${shown.time}:00Z`);
  }
  return new Date(instant);
}

/**
 * True once a deadline can no longer be met.
 * 23:59 means the whole day counts, so it passes at midnight. Any other time passes on the minute.
 */
export function hasPassed(closesAt: Date, closingTime: string, now: Date): boolean {
  const grace = closingTime === DEFAULT_CLOSING_TIME ? 60_000 : 0;
  return now.getTime() >= closesAt.getTime() + grace;
}

/** Whole days from one date to another. */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

/** A day and month in a given year. 29 February becomes 28 February in other years, the safe side. */
export function dateInYear(year: number, day: MonthDay): IsoDate {
  const leap = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;
  return `${year}-${day === '02-29' && !leap ? '02-28' : day}`;
}
