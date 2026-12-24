import { isStoredEncrypted } from '@codaco/network-query/label-reading';
import {
  type NcEntity,
  entitySecureAttributesMeta,
} from '@codaco/shared-consts';

import { getEntityAttributes, getOwn } from './general';

/** What is exported in place of an answer that is stored encrypted. */
export const ENCRYPTED_VALUE = 'ENCRYPTED';

/**
 * Whether an entity's stored value of `attribute` is ciphertext, which is
 * exported as a marker in its place (`isStoredEncrypted`, the test with which
 * the values of dynamic attributes are read too).
 */
export const isEncryptedAttribute = (
  entity: NcEntity,
  attribute: string,
  variable: Readonly<{ encrypted?: boolean }> | undefined,
): boolean =>
  isStoredEncrypted(
    getOwn(getEntityAttributes(entity), attribute),
    variable,
    getOwn(entity[entitySecureAttributesMeta], attribute),
  );
