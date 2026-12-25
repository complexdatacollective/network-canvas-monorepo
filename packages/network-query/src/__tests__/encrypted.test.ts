import { describe, expect, it } from 'vitest';

import { isStoredEncrypted } from '../encrypted.ts';

describe('isStoredEncrypted', () => {
  const encrypted = { encrypted: true };

  it('finds bytes to be ciphertext where the codebook or the entity says that they are encrypted', () => {
    expect(isStoredEncrypted([1, 2], encrypted)).toBe(true);
    expect(isStoredEncrypted([1, 2], undefined, { iv: [], salt: [] })).toBe(
      true,
    );
  });

  it('finds a list of numbers that nothing says is encrypted to be an answer', () => {
    expect(isStoredEncrypted([1, 2], { encrypted: false })).toBe(false);
    expect(isStoredEncrypted([1, 2], undefined)).toBe(false);
  });

  it('finds an answer that was written in the clear to be readable, even with a record', () => {
    expect(isStoredEncrypted('Ada', encrypted, { iv: [], salt: [] })).toBe(
      false,
    );
    expect(isStoredEncrypted(['a', 'b'], encrypted)).toBe(false);
  });
});
