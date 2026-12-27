import { withoutSuppliedWording } from '@codaco/interview/supplied-wording';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { withoutVersionsForCodebookChange } from './removedOptionVersions.ts';

/**
 * `next`, a change made to `previous` by any means, as every host stores it.
 * The text loses the versions written for options that the change deleted
 * (see `withoutVersionsForCodebookChange`), and of the wording that Network
 * Canvas supplies, only what the researcher changed is kept (see
 * `withoutSuppliedWording`).
 */
export const normalizeAfterChange = (
  previous: CurrentProtocol,
  next: CurrentProtocol,
): CurrentProtocol =>
  withoutSuppliedWording(withoutVersionsForCodebookChange(previous, next));
