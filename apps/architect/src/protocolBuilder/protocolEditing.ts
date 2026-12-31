import type { ReadOnlyReason } from '@codaco/protocol-builder-core/contract/schemas';
import { applyProtocolOperation } from '@codaco/protocol-builder-core/operations/applyProtocolOperation';
import type { ProtocolOperation } from '@codaco/protocol-builder-core/operations/types';
import type {
  EditorAccess,
  EditOutcome,
  ProtocolEditorHost,
  ProtocolSnapshot,
  Readable,
} from '@codaco/protocol-builder/host/editorHost';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { protocolOperationApplied } from '~/ducks/modules/activeProtocol';
import {
  getActiveProtocolId,
  getProtocolLockState,
  type ProtocolLockState,
} from '~/ducks/modules/app';
import { getProtocol } from '~/selectors/protocol';
import { refusedCommitError } from '~/utils/protocolLockMessages';

import type { ArchitectStore } from './architectStore.ts';
import { reportCallFailure } from './callFailures.ts';

const OPEN_IN_OTHER_TAB: ReadOnlyReason = { kind: 'ownOtherTab' };
const EDITING: EditorAccess = { state: 'editing' };

const readOnlyFor = (lockState: ProtocolLockState): EditorAccess => ({
  state: 'readOnly',
  reason: OPEN_IN_OTHER_TAB,
  saveRefusal: refusedCommitError(lockState, 'nested-editor') ?? undefined,
});
const ACCESS: Record<ProtocolLockState, EditorAccess> = {
  'owned': EDITING,
  'open-elsewhere': readOnlyFor('open-elsewhere'),
  'reclaim-blocked': readOnlyFor('reclaim-blocked'),
};

let protocolsSeen = 0;
const revisions = new WeakMap<CurrentProtocol, string>();

/**
 * Every host in this tab gives one protocol object the same revision and no two
 * objects share one, so a revision that was read on one page is still correct
 * on the next.
 */
const revisionOf = (protocol: CurrentProtocol): string => {
  const known = revisions.get(protocol);
  if (known !== undefined) return known;
  protocolsSeen += 1;
  const revision = String(protocolsSeen);
  revisions.set(protocol, revision);
  return revision;
};

const readProtocol = (store: ArchitectStore): Readable<ProtocolSnapshot> => {
  const read = (last?: ProtocolSnapshot): ProtocolSnapshot => {
    const state = store.getState();
    const protocol = getProtocol(state);
    if (protocol === null) {
      // The protocol closes before the page that shows it does.
      if (last === undefined) throw new Error('No protocol is open');
      return last;
    }
    const protocolId = getActiveProtocolId(state) ?? '';
    const access = ACCESS[getProtocolLockState(state)];
    return last !== undefined &&
      last.protocol === protocol &&
      last.protocolId === protocolId &&
      last.access === access
      ? last
      : { protocolId, revision: revisionOf(protocol), protocol, access };
  };
  let snapshot = read();
  return {
    subscribe: store.subscribe,
    getSnapshot: () => {
      snapshot = read(snapshot);
      return snapshot;
    },
  };
};

type ProtocolEditing = Pick<ProtocolEditorHost, 'protocol' | 'edit'> &
  Readonly<{
    /** `edit` at once. `inPreviousStep`: Undo takes it back with the change before it. */
    apply: (
      operation: ProtocolOperation,
      options: Readonly<{ inPreviousStep: boolean }>,
    ) => EditOutcome;
  }>;

/** The open protocol of this tab's store, and the way to change it. */
export function createProtocolEditing(store: ArchitectStore): ProtocolEditing {
  const protocol = readProtocol(store);

  const apply = (
    operation: ProtocolOperation,
    { inPreviousStep }: Readonly<{ inPreviousStep: boolean }>,
  ): EditOutcome => {
    const before = protocol.getSnapshot();
    if (before.access.state !== 'editing') {
      return { status: 'readOnly', reason: OPEN_IN_OTHER_TAB };
    }
    const startedAt = performance.now();
    try {
      const result = applyProtocolOperation(before.protocol, operation, {
        revision: before.revision,
      });
      if (result.status === 'refused') return result;
      if (result.status === 'changed') {
        const applied = protocolOperationApplied(result.protocol);
        store.dispatch(
          inPreviousStep
            ? { ...applied, meta: { skipTimeline: true } }
            : applied,
        );
      }
      const after = protocol.getSnapshot();
      return {
        status: result.status === 'changed' ? 'saved' : 'unchanged',
        protocol: after.protocol,
        revision: after.revision,
      };
    } catch (error) {
      // The name that the contract has for a change to a whole protocol.
      reportCallFailure('Apply', error, performance.now() - startedAt);
      return { status: 'failed', retryable: false };
    }
  };

  return {
    protocol,
    apply,
    edit: (operation) =>
      Promise.resolve(apply(operation, { inPreviousStep: false })),
  };
}
