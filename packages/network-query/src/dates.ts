/**
 * Dates as the interview stores and compares them. A date picker stores a day
 * (`2024-03-05`), a month (`2024-03`) or a year (`2024`): calendar dates, which
 * are the same in every time zone. The one reading of a stored date, which
 * text, functions and dynamic attributes share.
 */

const DATE_ONLY = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;
const ISO_INSTANT =
  /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?$/;

/**
 * The UTC day a stored year, month and day name, or undefined when they name
 * none: a day that is not on the calendar (`2024-02-31`) would roll over into
 * another, and year 0 is before the first a date picker offers.
 */
const calendarDate = (
  year: string,
  month = '01',
  day = '01',
): Date | undefined => {
  // Date.UTC reads years 0-99 as 1900-1999; setUTCFullYear takes the year as
  // written.
  const date = new Date(0);
  date.setUTCFullYear(Number(year), Number(month) - 1, Number(day));
  return Number(year) >= 1 &&
    date.getUTCMonth() === Number(month) - 1 &&
    date.getUTCDate() === Number(day)
    ? date
    : undefined;
};

/** How much of a date is stored. */
export type DatePrecision = 'year' | 'month' | 'day';

/**
 * A stored day, month or year, as its first day in UTC with its precision.
 * `date` is undefined where it is written as a date but is not on the
 * calendar; the whole is undefined for anything else.
 */
export const storedCalendarDate = (
  value: string,
):
  | Readonly<{ date: Date | undefined; precision: DatePrecision }>
  | undefined => {
  const match = DATE_ONLY.exec(value);
  if (match === null) return undefined;
  const [, year = '', month, day] = match;
  return {
    date: calendarDate(year, month, day),
    precision:
      day !== undefined ? 'day' : month !== undefined ? 'month' : 'year',
  };
};

/**
 * The instant that a stored date and time names. Only a full ISO date and time
 * on the calendar is read as one: the engine's own parser accepts other text
 * (`2024-1`) and invents the parts it lacks, and rolls an impossible day over
 * into another.
 */
export const storedInstant = (value: string): Date | undefined => {
  const match = ISO_INSTANT.exec(value);
  if (match === null) return undefined;
  if (calendarDate(match[1] ?? '', match[2], match[3]) === undefined) {
    return undefined;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

/** A day on the calendar, with its month from 1 to 12. */
export type CalendarDay = Readonly<{
  year: number;
  month: number;
  day: number;
}>;

/**
 * The day that a stored date names, or undefined where it names none. A year or
 * a month counts from its first day. A date and time names the day that it is
 * in the device's time zone, which is the day that text shows for it.
 */
export const calendarDayOf = (value: unknown): CalendarDay | undefined => {
  if (typeof value !== 'string') return undefined;
  const date = storedCalendarDate(value)?.date;
  if (date !== undefined) {
    return {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
    };
  }
  const instant = storedInstant(value);
  return instant === undefined
    ? undefined
    : {
        year: instant.getFullYear(),
        month: instant.getMonth() + 1,
        day: instant.getDate(),
      };
};

const padded = (value: number, length: number): string =>
  String(value).padStart(length, '0');

/**
 * The date of `instant` in the device's time zone, as `YYYY-MM-DD`, or
 * undefined where it is not a date.
 */
export const localCalendarDate = (
  instant: Date | string,
): string | undefined => {
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) return undefined;
  return `${padded(date.getFullYear(), 4)}-${padded(date.getMonth() + 1, 2)}-${padded(date.getDate(), 2)}`;
};

/**
 * How many whole years are completed from `from` to `to`, or undefined where
 * `from` is the later of the two. Someone born on 29 February completes a year
 * on 1 March in a year without that day.
 */
export const completedYears = (
  from: CalendarDay,
  to: CalendarDay,
): number | undefined => {
  const beforeAnniversary =
    to.month < from.month || (to.month === from.month && to.day < from.day);
  const years = to.year - from.year - (beforeAnniversary ? 1 : 0);
  return years < 0 ? undefined : years;
};
