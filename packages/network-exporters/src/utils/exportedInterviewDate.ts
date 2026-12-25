import {
  sessionFinishTimeProperty,
  sessionStartTimeProperty,
} from '@codaco/shared-consts';

import type { SessionVariables } from '../input';

/**
 * The date of an interview, as a calendar date in UTC (`2025-01-02`): the day
 * on which it finished, or on which it started if it has not finished. It is
 * what Today's date is in everything that an export works out, so a node's
 * Label and an exported dynamic attribute never disagree.
 *
 * A session records only the instants, as ISO strings, not the participant's
 * time zone, so the date is the one in UTC, which every host that runs the
 * export writes the same. It is never the date of the export. Undefined where
 * the time is missing or is not one.
 *
 * During the interview Today's date is another date, the one in the device's
 * time zone (`interviewDate` in @codaco/interview).
 */
export const exportedInterviewDate = ({
  [sessionStartTimeProperty]: start,
  [sessionFinishTimeProperty]: finish,
}: Pick<
  SessionVariables,
  typeof sessionStartTimeProperty | typeof sessionFinishTimeProperty
>): string | undefined => {
  const instant = finish ?? start;
  if (instant === undefined) return undefined;
  const date = new Date(instant);
  return Number.isNaN(date.getTime())
    ? undefined
    : date.toISOString().slice(0, 10);
};
