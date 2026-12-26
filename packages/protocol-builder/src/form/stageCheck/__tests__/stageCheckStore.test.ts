import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ProtocolValidationResult } from '@codaco/protocol-validation';

import {
  type StageCheckResult,
  type StageCheckVerdict,
  UNCHECKED,
} from '../checkStageDraft.ts';
import {
  STAGE_CHECK_DELAY_MS,
  type StageCheckReading,
  StageCheckStore,
} from '../stageCheckStore.ts';

/**
 * How the editor's one check is scheduled: debounced, one at a time, never
 * applied over a newer result, and answering `settle` for exactly the draft
 * on screen.
 */

type Deferred<T> = Readonly<{
  promise: Promise<T>;
  resolve: (value: T) => void;
}>;

const deferred = <T>(): Deferred<T> => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

const VALID: ProtocolValidationResult = {
  success: true,
  // The protocol is never read by these checks.
  data: { schemaVersion: 9 } as never,
};

const verdict = (accepted: boolean): StageCheckVerdict => ({
  ...UNCHECKED,
  status: 'checked',
  accepted,
  whole: accepted ? [] : ['Refused.'],
});

/**
 * An editor whose draft is `draft.value` and whose verdict on a draft is the
 * one `verdicts` holds for it; every validation is a promise the test
 * resolves (or one that resolves at once, by default).
 */
function harness({
  reporting = true,
  reading = 'read',
}: Readonly<{ reporting?: boolean; reading?: StageCheckReading }> = {}) {
  const draft = { value: 'a', reading };
  const verdicts = new Map<string, boolean>();
  const validations: {
    key: string;
    done: Deferred<ProtocolValidationResult>;
  }[] = [];
  let manual = false;
  const validate = vi.fn((protocol: unknown) => {
    const done = deferred<ProtocolValidationResult>();
    validations.push({ key: String(protocol), done });
    if (!manual) done.resolve(VALID);
    return done.promise;
  });
  const applied: {
    result: StageCheckResult;
    reporting: boolean;
    refused: boolean;
  }[] = [];
  const reveal = vi.fn();
  const store = new StageCheckStore({
    reporting,
    validate,
    source: {
      reading: () => draft.reading,
      prepare: (exactly) => {
        const named = exactly?.fields.key;
        const key = typeof named === 'string' ? named : draft.value;
        return {
          key,
          run: async (check) => {
            await check(key);
            return verdict(verdicts.get(key) ?? true);
          },
        };
      },
      apply: (result, listing, refused) => {
        applied.push({ result, reporting: listing, refused });
      },
      reveal,
    },
  });
  return {
    store,
    draft,
    verdicts,
    validate,
    validations,
    applied,
    reveal,
    manually: () => {
      manual = true;
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('a change to the draft', () => {
  it('is checked once, a moment after the last of a burst of changes', async () => {
    const { store, draft, validate } = harness();
    for (const value of ['b', 'c', 'd']) {
      draft.value = value;
      store.changed();
      await vi.advanceTimersByTimeAsync(STAGE_CHECK_DELAY_MS / 2);
    }
    expect(validate).not.toHaveBeenCalled();
    expect(store.getSnapshot().stale).toBe(true);

    await vi.advanceTimersByTimeAsync(STAGE_CHECK_DELAY_MS);

    expect(validate).toHaveBeenCalledTimes(1);
    expect(validate).toHaveBeenCalledWith('d');
    expect(store.getSnapshot().result?.inputKey).toBe('d');
    expect(store.getSnapshot().stale).toBe(false);
  });

  it('is not validated again when the draft has not changed', async () => {
    const { store, validate, applied } = harness();
    store.changed();
    await vi.advanceTimersByTimeAsync(STAGE_CHECK_DELAY_MS);
    const first = store.getSnapshot();

    // Showing a field's error changes the form, and not the draft.
    store.changed();
    await vi.advanceTimersByTimeAsync(STAGE_CHECK_DELAY_MS);

    expect(validate).toHaveBeenCalledTimes(1);
    expect(applied).toHaveLength(1);
    expect(store.getSnapshot().result).toBe(first.result);
  });

  it('is checked again on `recheck`, although it has not changed', async () => {
    const { store, verdicts, applied } = harness();
    store.changed();
    await vi.advanceTimersByTimeAsync(STAGE_CHECK_DELAY_MS);
    expect(store.getSnapshot().result?.accepted).toBe(true);

    // A rule's input outside the form changed its verdict.
    verdicts.set('a', false);
    store.recheck();
    await vi.advanceTimersByTimeAsync(STAGE_CHECK_DELAY_MS);

    expect(store.getSnapshot().result?.accepted).toBe(false);
    expect(applied).toHaveLength(2);
  });
});

describe('two checks in flight', () => {
  it('run one after the other, and the older result never replaces the newer', async () => {
    const { store, draft, validations, manually } = harness();
    manually();

    draft.value = 'a';
    const first = store.settle();
    await vi.advanceTimersByTimeAsync(0);
    draft.value = 'b';
    const second = store.settle();
    await vi.advanceTimersByTimeAsync(0);

    // One at a time: the second has not started while the first runs.
    expect(validations.map(({ key }) => key)).toEqual(['a']);
    validations[0]?.done.resolve(VALID);
    await first;
    await vi.advanceTimersByTimeAsync(0);
    expect(validations.map(({ key }) => key)).toEqual(['a', 'b']);
    validations[1]?.done.resolve(VALID);
    await second;

    expect(store.getSnapshot().result?.inputKey).toBe('b');
  });

  it('are ordered by when each read its draft, not by when each was asked for', async () => {
    const { store, draft, validations, manually } = harness();
    manually();

    // A check of `a` is in flight for longer than the delay.
    const first = store.settle();
    await vi.advanceTimersByTimeAsync(0);
    // The researcher types: a debounced check is queued behind it, which
    // reads the draft only when it starts.
    draft.value = 'b';
    store.changed();
    await vi.advanceTimersByTimeAsync(STAGE_CHECK_DELAY_MS);
    // Preview is pressed: `settle` reads `b` at once, and is queued after
    // the debounced check.
    const pressed = store.settle();
    await vi.advanceTimersByTimeAsync(0);
    // The researcher types again before the debounced check starts.
    draft.value = 'c';
    store.changed();
    await vi.advanceTimersByTimeAsync(STAGE_CHECK_DELAY_MS);

    for (let index = 0; index < 3; index += 1) {
      validations[index]?.done.resolve(VALID);
      await vi.advanceTimersByTimeAsync(0);
    }
    await first;
    expect((await pressed).inputKey).toBe('b');
    await vi.advanceTimersByTimeAsync(STAGE_CHECK_DELAY_MS);

    // The debounced check read `c`, the newest draft, so the result for `b`
    // that finished after it is not put over it.
    expect(validations.map(({ key }) => key)).toEqual(['a', 'c', 'b']);
    expect(store.getSnapshot().result?.inputKey).toBe('c');
    expect(store.getSnapshot().stale).toBe(false);
  });
});

describe('settle', () => {
  it('checks at once, without waiting for a pending change', async () => {
    const { store, draft, validate } = harness();
    draft.value = 'b';
    store.changed();

    const result = await store.settle();

    expect(result.inputKey).toBe('b');
    expect(validate).toHaveBeenCalledTimes(1);
    // The pending change is covered, so it does not check again.
    await vi.advanceTimersByTimeAsync(STAGE_CHECK_DELAY_MS);
    expect(validate).toHaveBeenCalledTimes(1);
  });

  it('shares the validation of a check of the same draft that is in flight', async () => {
    const { store, validate, validations, manually } = harness();
    manually();
    store.changed();
    await vi.advanceTimersByTimeAsync(STAGE_CHECK_DELAY_MS);
    expect(validate).toHaveBeenCalledTimes(1);

    const settled = store.settle();
    validations[0]?.done.resolve(VALID);

    expect((await settled).inputKey).toBe('a');
    expect(validate).toHaveBeenCalledTimes(1);
  });

  it('checks again for a different draft', async () => {
    const { store, draft, validate } = harness();
    await store.settle();
    draft.value = 'b';

    expect((await store.settle()).inputKey).toBe('b');
    expect(validate).toHaveBeenCalledTimes(2);
  });

  it('waits for the protocol to be read', async () => {
    const { store, draft, validate } = harness({ reading: 'reading' });
    let answered: StageCheckResult | undefined;
    const settled = store.settle().then((result) => {
      answered = result;
      return result;
    });
    await vi.advanceTimersByTimeAsync(STAGE_CHECK_DELAY_MS);
    expect(answered).toBeUndefined();
    expect(validate).not.toHaveBeenCalled();

    draft.reading = 'read';
    store.readingChanged();
    await settled;

    expect(answered?.status).toBe('checked');
  });

  it('answers that nothing was checked when the protocol cannot be read', async () => {
    const { store, draft, validate } = harness({ reading: 'reading' });
    const settled = store.settle();
    draft.reading = 'unreadable';
    store.readingChanged();

    const result = await settled;

    expect(result.status).toBe('unchecked');
    expect(result.accepted).toBe(false);
    expect(result.uncheckedReason).toBeDefined();
    expect(validate).not.toHaveBeenCalled();
  });

  it('lists a refused result and reveals it, when asked to', async () => {
    const { store, verdicts, applied, reveal } = harness({ reporting: false });
    verdicts.set('a', false);

    await store.settle({ reveal: true });

    expect(reveal).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().reporting).toBe(true);
    expect(applied.at(-1)?.reporting).toBe(true);
  });
});

describe('the first check', () => {
  it('is made as soon as the protocol is read, without waiting', async () => {
    const { store, draft, validate } = harness({ reading: 'reading' });
    store.readingChanged();
    expect(validate).not.toHaveBeenCalled();

    draft.reading = 'read';
    store.readingChanged();
    await vi.advanceTimersByTimeAsync(0);

    expect(validate).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().result?.inputKey).toBe('a');
  });
});

describe('reporting', () => {
  it('stays on after a check finds nothing wrong, so a later refusal is listed', async () => {
    const { store, draft, verdicts, applied } = harness({ reporting: true });
    await store.settle();
    expect(store.getSnapshot().result?.accepted).toBe(true);
    expect(store.getSnapshot().reporting).toBe(true);

    draft.value = 'b';
    verdicts.set('b', false);
    store.changed();
    await vi.advanceTimersByTimeAsync(STAGE_CHECK_DELAY_MS);

    expect(store.getSnapshot().result?.accepted).toBe(false);
    expect(store.getSnapshot().reporting).toBe(true);
    expect(applied.at(-1)?.reporting).toBe(true);
  });

  it('starts when a field refuses a save before the check is asked', async () => {
    const { store, verdicts, applied } = harness({ reporting: false });
    verdicts.set('a', false);
    await store.settle();
    expect(store.getSnapshot().reporting).toBe(false);

    store.saveRefused();

    expect(store.getSnapshot().reporting).toBe(true);
    expect(applied.at(-1)?.reporting).toBe(true);
    await vi.advanceTimersByTimeAsync(STAGE_CHECK_DELAY_MS);
    expect(store.getSnapshot().reporting).toBe(true);
  });

  // A stage that the protocol already contains lists its omissions from the
  // start, which is not the same as a save having been refused: the editor
  // shows the error of an empty field only after a refusal.
  it('says that a save was refused only once one has been', async () => {
    const { store, draft, verdicts, applied } = harness({ reporting: true });
    verdicts.set('a', false);
    await store.settle();
    expect(applied.at(-1)).toMatchObject({ reporting: true, refused: false });

    store.saveRefused();
    expect(applied.at(-1)).toMatchObject({ reporting: true, refused: true });

    // And from then on, for every later draft.
    draft.value = 'b';
    verdicts.set('b', false);
    await store.settle();
    expect(applied.at(-1)).toMatchObject({ reporting: true, refused: true });
  });

  it('starts when an exact check is refused', async () => {
    const { store, verdicts } = harness({ reporting: false });
    verdicts.set('saved', false);

    const result = await store.checkExactly({
      fields: { key: 'saved' },
      wording: [],
    });

    expect(result.accepted).toBe(false);
    expect(result.inputKey).toBe('saved');
    expect(store.getSnapshot().reporting).toBe(true);
  });
});

describe('an editor that is mounted again', () => {
  it('goes on checking once it is attached again (React StrictMode)', async () => {
    const { store, draft, verdicts, applied } = harness();
    const detach = store.attach();
    detach();
    store.attach();

    draft.value = 'b';
    verdicts.set('b', false);
    store.changed();
    await vi.advanceTimersByTimeAsync(STAGE_CHECK_DELAY_MS);

    expect(store.getSnapshot().result?.inputKey).toBe('b');
    expect(applied.at(-1)?.result.inputKey).toBe('b');
  });

  it('asks again for a check that stopping it cancelled', async () => {
    const { store, draft, applied } = harness();
    const detach = store.attach();
    draft.value = 'b';
    store.changed();
    detach();
    store.attach();

    await vi.advanceTimersByTimeAsync(STAGE_CHECK_DELAY_MS);

    expect(applied.at(-1)?.result.inputKey).toBe('b');
  });

  it('checks nothing once it is stopped', async () => {
    const { store, applied } = harness();
    const detach = store.attach();
    detach();

    store.changed();
    await vi.advanceTimersByTimeAsync(STAGE_CHECK_DELAY_MS);

    expect(applied).toEqual([]);
  });
});
