import { DateTime } from 'luxon';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';

import { formatTimestamp } from '../formatTimestamp';

const at = (iso: string) => DateTime.fromISO(iso).toMillis();
const format = (iso: string, locale = 'en') =>
  // Some versions of ICU put a narrow no-break space before AM and PM.
  formatTimestamp(at(iso), createAppIntl({ locale })).replaceAll('\u202f', ' ');

describe('formatTimestamp', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: at('2026-07-15T12:00:00') });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is relative to now for a week', () => {
    expect(format('2026-07-15T11:59:30')).toBe('< 1 min ago');
    expect(format('2026-07-13T12:00:00')).toBe('2 days ago');
  });

  it('leaves out the current year', () => {
    expect(format('2026-03-03T09:05:00')).toBe('Mar 3, 9:05 AM');
  });

  it('tells the same day in different years apart', () => {
    expect(format('2025-03-03T09:05:00')).toBe('Mar 3, 2025, 9:05 AM');
    expect(format('2024-03-03T09:05:00')).toBe('Mar 3, 2024, 9:05 AM');
    expect(format('2025-03-03T09:05:00', 'de')).toContain('2025');
  });

  it('shows the year of a date shortly before the new year', () => {
    vi.setSystemTime(at('2027-01-10T12:00:00'));
    expect(format('2026-12-31T09:05:00')).toBe('Dec 31, 2026, 9:05 AM');
  });
});
