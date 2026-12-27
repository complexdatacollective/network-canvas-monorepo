import { Redacted } from 'effect';
import { describe, expect, it } from 'vitest';

import { readMessage } from '../../testing/i18n.ts';
import {
  describeEditFailure,
  describeReadOnly,
  saveRefusal,
} from '../describeEditFailure.ts';

describe('why an edit was not saved', () => {
  it.each([
    [
      { kind: 'person', displayName: Redacted.make('Example Person') },
      'Nothing was saved, because Example Person is editing this protocol.',
    ],
    [
      { kind: 'leaseLost' },
      'Nothing was saved, because you are no longer editing this protocol.',
    ],
    [
      { kind: 'leaseLost', displayName: Redacted.make('Example Person') },
      'Nothing was saved, because Example Person is now editing this protocol.',
    ],
    [
      { kind: 'publishedVersion', versionNumber: 3 },
      'Nothing was saved, because published version 3 of the protocol cannot be changed.',
    ],
    [
      { kind: 'olderSchema', schemaVersion: 8 },
      'Nothing was saved, because this protocol uses version 8 of the protocol format, which is too old to edit here.',
    ],
  ] as const)('says who or what prevents it: %o', (reason, sentence) => {
    expect(readMessage(describeReadOnly(reason))).toBe(sentence);
  });

  it('suggests another attempt only when one can help', () => {
    const said = (retryable: boolean) =>
      readMessage(describeEditFailure({ status: 'failed', retryable }) ?? '');
    expect(said(true)).toMatch(/Try again\.$/);
    expect(said(false)).not.toMatch(/Try again/);
  });

  it('refuses a save until the editor knows that it may write', () => {
    expect(saveRefusal({ state: 'editing' })).toBeNull();
    expect(readMessage(saveRefusal({ state: 'pending' }) ?? '')).toBe(
      'Nothing was saved, because this protocol cannot be edited at the moment.',
    );
  });
});
