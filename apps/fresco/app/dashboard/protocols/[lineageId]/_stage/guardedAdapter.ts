import {
  NotLockHolder,
  SectionsLocked,
} from '@codaco/protocol-builder-core/contract/errors';
import type { ProtocolEditorHost } from '@codaco/protocol-builder/host/editorHost';

type Adapter = ProtocolEditorHost['adapter'];

const isHeld = (answer: unknown) =>
  typeof answer === 'object' &&
  answer !== null &&
  'lock' in answer &&
  answer.lock === 'held';

/**
 * The adapter for an editor whose text has to outlive the right to edit.
 *
 * The editor empties its form when the server says that a save came after the
 * lease was lost. Here such a save is refused as one that another person's
 * lease blocks, and the form keeps everything.
 *
 * While `isHeldBack`, the editor goes on waiting for the stage although this tab
 * may edit it: the stage has changed since the editor read it, and a save would
 * overwrite that change. The page gives the editor another adapter afterwards.
 */
export function guardedAdapter(adapter: Adapter, isHeldBack: boolean): Adapter {
  return {
    ...adapter,
    rpcCall: async (tag, payload, signal) => {
      try {
        const answer = await adapter.rpcCall(tag, payload, signal);
        return isHeldBack && tag === 'AcquireLock' && isHeld(answer)
          ? new Promise<never>(() => undefined)
          : answer;
      } catch (error) {
        if (tag !== 'Submit' || !(error instanceof NotLockHolder)) throw error;
        const { sectionId, holder } = error;
        throw new SectionsLocked({
          blocked: [{ sectionId, ...(holder === undefined ? {} : { holder }) }],
        });
      }
    },
  };
}
