'use client';

import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  decryptInScope,
  type StoredEncryptedAttribute,
} from '../interfaces/Anonymisation/decryptionScope';
import { useDecryptionScope } from '../interfaces/Anonymisation/useDecryptionScope';
import { usePassphrase } from '../interfaces/Anonymisation/usePassphrase';
import { useReportUnreadable } from '../interfaces/Anonymisation/useReportUnreadable';
import { LockedAnswerContext } from './lockedAnswers';

/** One stored answer, told apart from every other. */
const lockedKey = (stored: StoredEncryptedAttribute): string =>
  stored.status === 'unreadable'
    ? `unreadable:${stored.reason}`
    : JSON.stringify(stored.value);

/**
 * Decrypts the encrypted answers that the text inside shows without
 * plaintext: it asks for the passphrase while none is in force, and reports
 * an answer that can never be read, as `useNodeLabel` does for a Label. An
 * answer that text or logic only reads to choose by whether there is one,
 * or that is only in a version of the text that is not shown, is never told
 * of (see `encryptionOf`). A node type's dynamic attributes may show its
 * encrypted answers wherever the node is on screen, and nothing else there
 * may decrypt them. Answers are told of while text is resolved, during a
 * render, and handled after it, so resolving stays free of effects. Recording an outcome replaces the
 * decryption scope, so the text is read again with the plaintext.
 */
export function DecryptLockedAnswers({ children }: { children: ReactNode }) {
  const scope = useDecryptionScope();
  const { requirePassphrase } = usePassphrase();
  const reportUnreadable = useReportUnreadable();
  const [locked, setLocked] = useState<readonly StoredEncryptedAttribute[]>([]);
  const known = useRef(new Set<string>());

  const onLocked = useCallback((stored: StoredEncryptedAttribute) => {
    const key = lockedKey(stored);
    if (known.current.has(key)) return;
    known.current.add(key);
    // Not during the render that read it.
    queueMicrotask(() => setLocked((previous) => [...previous, stored]));
  }, []);

  useEffect(() => {
    for (const stored of locked) {
      if (stored.status === 'unreadable') {
        reportUnreadable(stored.reason);
      } else if (scope === undefined) {
        requirePassphrase();
      } else {
        void decryptInScope(scope, stored.value);
      }
    }
  }, [locked, scope, requirePassphrase, reportUnreadable]);

  return (
    <LockedAnswerContext.Provider value={onLocked}>
      {children}
    </LockedAnswerContext.Provider>
  );
}
