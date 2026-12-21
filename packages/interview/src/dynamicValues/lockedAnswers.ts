'use client';

import { createContext, useContext } from 'react';

import type { StoredEncryptedAttribute } from '../interfaces/Anonymisation/decryptionScope';

/** Told of a stored encrypted answer that text shows without its plaintext. */
export type OnLockedAnswer = (stored: StoredEncryptedAttribute) => void;

const IGNORE: OnLockedAnswer = () => undefined;

/**
 * Where a stage's text tells of the encrypted answers that it shows without
 * plaintext (`DecryptLockedAnswers`). Kept in a module of its own, apart from
 * the passphrase prompt, so that text can be read without the interview's
 * store modules. Without a provider, nothing is decrypted.
 */
export const LockedAnswerContext = createContext<OnLockedAnswer>(IGNORE);

export const useOnLockedAnswer = (): OnLockedAnswer =>
  useContext(LockedAnswerContext);
