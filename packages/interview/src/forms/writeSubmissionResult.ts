import type { FormSubmissionResult } from '@codaco/fresco-ui/form/store/types';

/** The settled action a dispatched network-write thunk resolves to. */
type WriteResult = {
  meta: { requestStatus: 'fulfilled' | 'rejected' };
};

/**
 * Whether a dispatched network write was stored. A write that was not is
 * reported to the participant by the interview itself (see
 * `RefusedWriteDialog`), so a caller only decides what to do next.
 */
export const writeSucceeded = (result: WriteResult): boolean =>
  result.meta.requestStatus === 'fulfilled';

/**
 * A form submission outcome for a write, so a refused write keeps the form
 * open with its values rather than reporting success. The form shows no error
 * of its own: the refusal is reported by the interview.
 */
export function writeSubmissionResult(
  result: WriteResult,
): FormSubmissionResult {
  return writeSucceeded(result) ? { success: true } : { success: false };
}
