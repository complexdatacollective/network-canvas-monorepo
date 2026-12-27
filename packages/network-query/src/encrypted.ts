import type { ValuesVariable } from '@codaco/protocol-validation';

/**
 * Whether the stored `value` of an attribute is ciphertext, which is an answer
 * that cannot be read as it is.
 *
 * Encryption stores bytes, so only bytes can be ciphertext. They are when the
 * entity records how the attribute was encrypted (`secureMeta`), whatever the
 * codebook says, and when the codebook encrypts the attribute, though that
 * record is missing. Any other value was written in the clear, such as a name
 * from a roster, and is read as it is stored, even with a record: an earlier
 * runtime left the record in place when a plaintext answer replaced an
 * encrypted one.
 */
export const isStoredEncrypted = (
  value: unknown,
  variable: Pick<ValuesVariable, 'encrypted'> | undefined,
  secureMeta?: unknown,
): boolean =>
  Array.isArray(value) &&
  value.every((item) => typeof item === 'number') &&
  (secureMeta !== undefined || variable?.encrypted === true);
