import { DateTime } from 'luxon';

import { type IntlShape, defineMessages } from '@codaco/app-i18n/messages';

const messages = defineMessages({
  justNow: {
    id: 'architect.library.metadata.justNow',
    defaultMessage: '< 1 min ago',
    description:
      'Time shown on a protocol row of the start screen for a change made less than a minute ago. The less-than sign is part of the text.',
  },
});

const RELATIVE_CUTOFF_DAYS = 7;

/**
 * A time as the start screen shows it: relative for a week, then a date, with
 * the year unless it is the current one.
 */
export const formatTimestamp = (millis: number, intl: IntlShape): string => {
  const dt = DateTime.fromMillis(millis).setLocale(intl.locale);
  const secondsAgo = -dt.diffNow('seconds').seconds;
  if (secondsAgo < 60) {
    return intl.formatMessage(messages.justNow);
  }
  const absolute = dt.toLocaleString({
    month: 'short',
    day: 'numeric',
    year: dt.hasSame(DateTime.now(), 'year') ? undefined : 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  if (secondsAgo < RELATIVE_CUTOFF_DAYS * 86400) {
    return dt.toRelative() ?? absolute;
  }
  return absolute;
};
