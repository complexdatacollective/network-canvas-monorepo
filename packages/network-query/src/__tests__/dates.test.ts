import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  calendarDayOf,
  completedYears,
  localCalendarDate,
  localToday,
  storedInstant,
} from '../dates.ts';

const yearsBetween = (from: string, to: string) => {
  const start = calendarDayOf(from);
  const end = calendarDayOf(to);
  if (start === undefined || end === undefined) {
    throw new Error('Expected two dates on the calendar');
  }
  return completedYears(start, end);
};

describe('calendarDayOf', () => {
  it('reads a day, and a year or a month as its first day', () => {
    expect(calendarDayOf('2024-03-05')).toEqual({
      year: 2024,
      month: 3,
      day: 5,
    });
    expect(calendarDayOf('2024-03')).toEqual({ year: 2024, month: 3, day: 1 });
    expect(calendarDayOf('2024')).toEqual({ year: 2024, month: 1, day: 1 });
    expect(calendarDayOf('0050')).toEqual({ year: 50, month: 1, day: 1 });
  });

  it('reads a date and time as the day that it is in the device’s time zone', () => {
    const instant = new Date(2024, 2, 5, 23, 30);
    expect(calendarDayOf(instant.toISOString())).toEqual({
      year: 2024,
      month: 3,
      day: 5,
    });
  });

  it.each([
    '2024-02-30',
    '2023-02-29',
    '2024-13',
    '0000-01-01',
    '2024-1',
    'yesterday',
    '',
    2024,
    undefined,
    ['2024-03-05'],
  ])('reads nothing from %j', (value) => {
    expect(calendarDayOf(value)).toBeUndefined();
  });

  it('reads no instant from a time that is not on the clock', () => {
    expect(storedInstant('2024-03-05T25:00:00Z')).toBeUndefined();
  });
});

describe('localCalendarDate', () => {
  it('gives the day in the device’s time zone, up to and after midnight', () => {
    expect(localCalendarDate(new Date(2026, 0, 9, 23, 59, 59))).toBe(
      '2026-01-09',
    );
    expect(localCalendarDate(new Date(2026, 0, 10, 0, 0, 0))).toBe(
      '2026-01-10',
    );
    expect(
      localCalendarDate(new Date(2026, 11, 31, 23, 59).toISOString()),
    ).toBe('2026-12-31');
  });

  it('gives nothing for what is not a date', () => {
    expect(localCalendarDate('not a date')).toBeUndefined();
  });
});

describe('localToday', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives the day in the device’s time zone, up to and after midnight', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 0, 9, 23, 59, 59));
    expect(localToday()).toBe('2026-01-09');
    vi.setSystemTime(new Date(2026, 0, 10, 0, 0, 0));
    expect(localToday()).toBe('2026-01-10');
  });
});

describe('completedYears', () => {
  it('completes a year on the anniversary, not the day before', () => {
    expect(yearsBetween('1990-06-15', '2026-06-14')).toBe(35);
    expect(yearsBetween('1990-06-15', '2026-06-15')).toBe(36);
    expect(yearsBetween('1990-06-15', '2026-06-16')).toBe(36);
    // A later month with an earlier day.
    expect(yearsBetween('1990-06-15', '2026-07-01')).toBe(36);
  });

  it('completes a year from 29 February on 1 March in a common year', () => {
    expect(yearsBetween('2004-02-29', '2025-02-28')).toBe(20);
    expect(yearsBetween('2004-02-29', '2025-03-01')).toBe(21);
    expect(yearsBetween('2004-02-29', '2028-02-29')).toBe(24);
  });

  it('counts none on the first day, and gives nothing for a later date', () => {
    expect(yearsBetween('2026-06-15', '2026-06-15')).toBe(0);
    expect(yearsBetween('2026-06-16', '2026-06-15')).toBeUndefined();
    expect(yearsBetween('2030', '2026-06-15')).toBeUndefined();
  });
});
