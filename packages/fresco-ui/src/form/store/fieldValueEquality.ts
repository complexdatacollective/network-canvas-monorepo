import { isEqual } from 'es-toolkit';

import { isBlankValue } from '@codaco/shared-consts';

/**
 * Whether two values of a field are the same to the person editing it. A field
 * registered without an `initialValue` holds `undefined`; typing into it and
 * then clearing it leaves `''` (or `[]`), which is no change.
 */
export const isSameFieldValue = (one: unknown, other: unknown): boolean =>
  (isBlankValue(one) && isBlankValue(other)) || isEqual(one, other);
