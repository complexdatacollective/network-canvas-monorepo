import { configureStore } from '@reduxjs/toolkit';
import { Redacted } from 'effect';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { fixtureStageId } from '@codaco/protocol-builder/testing/protocolFixture';
import { CurrentProtocolSchema } from '@codaco/protocol-validation';
import allInterfaces from '@codaco/protocols/e2e/all-interfaces/protocol.json';
import { posthog } from '~/analytics';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';

import { createArchitectClient } from '../client.ts';

vi.mock('~/analytics', () => ({ posthog: { capture: vi.fn() } }));

const PROTOCOL_ID = 'protocol-1';
const INFORMATION = sectionId({
  kind: 'stage',
  stageId: fixtureStageId('information-1'),
});

const openProtocol = () => {
  const store = configureStore({ reducer: rootReducer });
  store.dispatch(setActiveProtocolId(PROTOCOL_ID));
  store.dispatch(setActiveProtocol(CurrentProtocolSchema.parse(allInterfaces)));
  const { adapter, runtime } = createArchitectClient(store, 'Another tab');
  onTestFinished(() => runtime.dispose());
  return adapter.rpcCall;
};

const NEW_STAGE = {
  type: 'Information',
  label: 'New',
  content: { 'en-US': 'Hello' },
};

describe('the stage_added event', () => {
  beforeEach(() => vi.mocked(posthog.capture).mockClear());

  it.each([3, undefined])(
    'is captured once for a new stage, with the position %s that was asked for',
    async (position) => {
      const call = openProtocol();
      const create = {
        protocolId: PROTOCOL_ID,
        requestId: 'create-1',
        kind: 'stage' as const,
        document: Redacted.make(NEW_STAGE),
        ...(position === undefined ? {} : { position }),
      };

      const created = await call('Create', create);
      // A repeated request is answered with the stage it already made.
      expect(await call('Create', create)).toEqual(created);

      expect(vi.mocked(posthog.capture).mock.calls).toEqual([
        ['stage_added', { stage_type: 'Information', stage_index: position }],
      ]);
    },
  );

  it('is not captured for a refused stage, another kind of section or a saved stage', async () => {
    const call = openProtocol();
    await expect(
      call('Create', {
        protocolId: PROTOCOL_ID,
        requestId: 'create-1',
        kind: 'stage',
        document: Redacted.make({ ...NEW_STAGE, label: 42 }),
      }),
    ).rejects.toMatchObject({ _tag: 'InvalidShape' });
    await call('Create', {
      protocolId: PROTOCOL_ID,
      requestId: 'create-2',
      kind: 'codebookLayout',
      document: Redacted.make({ name: 'seating' }),
    });
    const section = { protocolId: PROTOCOL_ID, sectionId: INFORMATION };
    const { document, revision } = await call('AcquireLock', section);
    await call('Submit', {
      ...section,
      requestId: 'submit-1',
      document: Redacted.make({ ...Redacted.value(document), label: 'Saved' }),
      revision,
    });

    expect(posthog.capture).not.toHaveBeenCalled();
  });
});
