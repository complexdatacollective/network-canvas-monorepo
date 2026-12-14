import { Redacted } from 'effect';
import { describe, expect, it } from 'vitest';

import type { SectionDoc } from '@codaco/studio-sync/apply';
import type { ProtocolSectionId } from '@codaco/studio-sync/taxonomy';

import { type Persist, RedcapProtocolStore } from '../protocolStore.ts';

const store = () =>
  new RedcapProtocolStore(new Map<ProtocolSectionId, SectionDoc>(), 1n, {
    sessionId: 'window',
    userId: 'window',
    displayName: Redacted.make('This window'),
    mode: 'viewing',
  });

const nothing = () => ({ status: 'write' as const, writes: [] });

function heldPersist(): Readonly<{
  persist: Persist<never>;
  release: () => void;
}> {
  let release = () => undefined as void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  return {
    persist: async () => {
      await held;
      return { status: 'stored', sequence: 2n };
    },
    release: () => release(),
  };
}

describe('RedcapProtocolStore.settled', () => {
  it('waits for a write queued while an earlier one is still being saved', async () => {
    const protocol = store();
    const first = heldPersist();
    const second = heldPersist();

    const firstWrite = protocol.write(nothing, first.persist, () => undefined);
    let settled = false;
    const waiting = (async () => {
      await protocol.settled();
      settled = true;
    })();
    const secondWrite = protocol.write(
      nothing,
      second.persist,
      () => undefined,
    );

    first.release();
    await firstWrite;
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(settled).toBe(false);

    second.release();
    await secondWrite;
    await waiting;
    expect(settled).toBe(true);
  });
});
