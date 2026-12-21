'use client';

import { useEffect, useMemo, useState } from 'react';
import { shallow } from 'zustand/shallow';

import type { Variable } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  type NcEdge,
  type NcNode,
  type VariableValue,
} from '@codaco/shared-consts';

import {
  decryptInScope,
  type EncryptedValue,
  readCachedOutcome,
  readEncryptedAttribute,
  type UnreadableReason,
} from './decryptionScope';
import { useDecryptionScope } from './useDecryptionScope';
import { usePassphrase } from './usePassphrase';
import { useReportUnreadable } from './useReportUnreadable';

/**
 * Whether a locked question has a stored answer. The form shows a stand-in
 * for an answer that is stored, and nothing for one that is not.
 */
export type LockedAnswer = 'answered' | 'unanswered';

/**
 * The questions of a form whose stored answer cannot be shown or changed until
 * the interview's key is in force, by variable.
 */
export type LockedAnswers = Readonly<Record<string, LockedAnswer>>;

type ProtectedFormValues = {
  /**
   * The values the form starts from, with every encrypted answer decrypted.
   * Locked and unavailable answers are left out.
   */
  values: Record<string, VariableValue>;
  /**
   * The questions whose stored answer can never be shown. Each is left out of
   * `values`, and must be left as it is stored unless the participant gives a
   * new answer.
   */
  unavailable: readonly string[];
  /**
   * The questions whose stored answer cannot be shown or changed yet: the
   * key is not in force, or the answer is still being decrypted. Each must be
   * left exactly as it is stored.
   */
  locked: LockedAnswers;
  /**
   * Whether a question is locked for want of the interview's key, rather
   * than only while its answer is decrypted. Entering the passphrase unlocks
   * it.
   */
  needsPassphrase: boolean;
};

/**
 * Whether a question about `variable` is locked until the interview's key is
 * in force, whatever is stored: only text is encrypted when it is saved, so
 * without the key an encrypted text question's answer can be neither shown
 * nor given.
 */
export const isLockedWithoutKey = (variable: Variable | undefined): boolean =>
  variable?.encrypted === true && variable.type === 'text';

const isNode = (entity: NcNode | NcEdge): entity is NcNode =>
  !('from' in entity);

/**
 * `next`, or the object last returned while it holds the same entries. The
 * values are rebuilt on every render; handing back the same object for the
 * same answers keeps a re-render from looking like a change to anything that
 * memoises on, or reacts to, them.
 */
function useSameWhileUnchanged<T extends object>(next: T): T {
  const [kept, setKept] = useState(next);
  const unchanged = shallow(kept, next);
  if (!unchanged) setKept(next);
  return unchanged ? kept : next;
}

/**
 * The values a form editing `entity` should start from, with every encrypted
 * answer decrypted, and which of its questions are locked. With no `entity`
 * (a form for a new one) there is nothing to decrypt and nothing is locked.
 *
 * Each question is judged on its own. A text question the codebook encrypts
 * is locked until the interview's key is in force, whether or not it has been
 * answered: without the key its stored answer cannot be shown, and a new
 * answer could not be saved. So is an answer stored encrypted under a question the codebook
 * no longer encrypts, until it can be shown, and an answer still being
 * decrypted. An answer that can never be read is left out of the values,
 * named in `unavailable`, and reported.
 *
 * The passphrase is asked for while any question is locked for want of the
 * key; an answer that is only still being decrypted does not ask for it.
 */
export function useProtectedFormValues(
  entity: NcNode | NcEdge | null,
  fields: readonly { variable: string }[],
  variables: Record<string, Variable>,
): ProtectedFormValues {
  const scope = useDecryptionScope();
  const { requirePassphrase } = usePassphrase();
  const reportUnreadable = useReportUnreadable();

  const stored = useMemo(() => {
    if (!entity || !isNode(entity)) return [];
    return fields.flatMap(({ variable }) => {
      const attribute = readEncryptedAttribute(entity, variable, variables);
      return attribute ? [{ variable, attribute }] : [];
    });
  }, [entity, fields, variables]);

  const attributes = entity?.[entityAttributesProperty] ?? {};
  const values: Record<string, VariableValue> = {};
  for (const [key, value] of Object.entries(attributes)) {
    if (value !== null && value !== undefined) {
      Object.defineProperty(values, key, {
        configurable: true,
        enumerable: true,
        value,
        writable: true,
      });
    }
  }

  const locked: Record<string, LockedAnswer> = {};
  const lock = (variable: string) => {
    delete values[variable];
    const value = Object.hasOwn(attributes, variable)
      ? attributes[variable]
      : undefined;
    Object.defineProperty(locked, variable, {
      configurable: true,
      enumerable: true,
      value: value === null || value === undefined ? 'unanswered' : 'answered',
      writable: true,
    });
  };

  // Without the key, a text question the codebook encrypts can be neither
  // shown nor answered. Only text is encrypted when it is saved, so another
  // kind of question the codebook marks is stored, and shown, as it is
  // given. This includes a question whose stored answer can never be read:
  // a new answer to it could not be saved without the key either, so it is
  // shown as unavailable only once the key is in force.
  if (entity !== null && !scope) {
    for (const { variable } of fields) {
      if (isLockedWithoutKey(variables[variable])) lock(variable);
    }
  }

  // Plaintext is read from the key's decryption scope on every render, so it
  // is gone from these values as soon as that key is. Ciphertext never reaches
  // the form as if it were an answer.
  const pending: EncryptedValue[] = [];
  const unreadable = new Set<UnreadableReason>();
  const unavailable: string[] = [];
  const markUnavailable = (variable: string) => {
    if (!unavailable.includes(variable)) unavailable.push(variable);
  };
  for (const { variable, attribute } of stored) {
    delete values[variable];
    // An answer that can never be read is reported whether or not its
    // question is locked.
    if (attribute.status === 'unreadable') {
      unreadable.add(attribute.reason);
      if (!Object.hasOwn(locked, variable)) markUnavailable(variable);
      continue;
    }
    if (Object.hasOwn(locked, variable)) continue;
    if (!scope) {
      lock(variable);
      continue;
    }
    const outcome = readCachedOutcome(scope, attribute.value);
    if (!outcome) {
      // Still being decrypted: shown as locked until it is, so the form
      // around it keeps whatever has been entered in its other questions.
      pending.push(attribute.value);
      lock(variable);
    } else if (outcome.readable) {
      values[variable] = outcome.plaintext;
    } else {
      unreadable.add('decryption-failed');
      markUnavailable(variable);
    }
  }
  const missing = pending.length > 0;
  const needsPassphrase = !scope && Object.keys(locked).length > 0;

  useEffect(() => {
    if (needsPassphrase) requirePassphrase();
  }, [needsPassphrase, requirePassphrase]);

  // Runs after every commit, since outcomes arrive in the scope rather than
  // through props; each reason is reported only once per interview.
  useEffect(() => {
    for (const reason of unreadable) reportUnreadable(reason);
  });

  useEffect(() => {
    if (!scope || !missing) return;
    for (const { attribute } of stored) {
      if (attribute.status === 'encrypted') {
        void decryptInScope(scope, attribute.value);
      }
    }
  }, [scope, missing, stored]);

  const stableValues = useSameWhileUnchanged(values);
  const stableUnavailable = useSameWhileUnchanged(unavailable);
  const stableLocked = useSameWhileUnchanged<LockedAnswers>(locked);

  return {
    values: stableValues,
    unavailable: stableUnavailable,
    locked: stableLocked,
    needsPassphrase,
  };
}
