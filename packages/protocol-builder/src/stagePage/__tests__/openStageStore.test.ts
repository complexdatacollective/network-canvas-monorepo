import { describe, expect, it, vi } from 'vitest';

import type { CurrentProtocol } from '@codaco/protocol-validation';

import { fixtureProtocol } from '../../testing/protocolFixture.ts';
import { createOpenStageStore } from '../openStageStore.ts';

const protocol = fixtureProtocol();
const [first, second] = protocol.stages;
if (first === undefined || second === undefined) {
  throw new Error('The fixture needs two stages');
}

const relabelled = (stageId: string): CurrentProtocol => ({
  ...protocol,
  stages: protocol.stages.map((stage) =>
    stage.id === stageId ? { ...stage, label: 'Changed' } : stage,
  ),
});

describe('createOpenStageStore', () => {
  it('announces what the editor holds, and that it closed', () => {
    const store = createOpenStageStore();
    const closed = store.getSnapshot();
    const listener = vi.fn();
    const stop = store.subscribe(listener);

    const draft = { ...closed, open: true, editing: true, stage: first };
    store.publish(draft);
    expect(store.getSnapshot()).toBe(draft);
    store.close();
    expect(store.getSnapshot()).toBe(closed);
    expect(listener).toHaveBeenCalledTimes(2);

    stop();
    store.publish(draft);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('carries a change into the registered stage, and no other change', () => {
    const store = createOpenStageStore();
    const carry = vi.fn();
    const unregister = store.registerStage(first.id, carry);

    store.carryIntoOpenStage(protocol, relabelled(second.id));
    expect(carry).not.toHaveBeenCalled();
    store.carryIntoOpenStage(protocol, relabelled(first.id));
    expect(carry).toHaveBeenCalledTimes(1);

    unregister();
    store.carryIntoOpenStage(protocol, relabelled(first.id));
    expect(carry).toHaveBeenCalledTimes(1);
  });

  it('keeps the stage that was registered last when an earlier one leaves', () => {
    const store = createOpenStageStore();
    const carry = vi.fn();
    const leave = store.registerStage(first.id, vi.fn());
    store.registerStage(second.id, carry);
    leave();
    store.carryIntoOpenStage(protocol, relabelled(second.id));
    expect(carry).toHaveBeenCalledTimes(1);
  });
});
