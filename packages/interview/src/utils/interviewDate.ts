import { localCalendarDate, localToday } from '@codaco/network-query';

/**
 * The date that an interview reads as today's (`YYYY-MM-DD`, in the device's
 * time zone): the date on which it finished, or the device's date now for one
 * that has not finished (no finish time), or whose finish is being undone
 * (`null`). So a review of a finished interview has the same route and shows
 * the same text on every day that it is opened.
 */
export const interviewDate = (finishTime?: string | null): string => {
  const finished =
    finishTime === null || finishTime === undefined
      ? undefined
      : localCalendarDate(finishTime);
  return finished ?? localToday();
};
