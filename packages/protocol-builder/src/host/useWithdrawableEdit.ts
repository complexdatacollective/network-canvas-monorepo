import { useCallback, useRef } from 'react';

import type { ProtocolOperation } from '@codaco/protocol-builder-core/operations/types';

import type { EditOutcome, ProtocolEditorHost } from './editorHost.ts';

/**
 * Edits for one editor whose content stays on the screen when an edit fails.
 * The host may send a failed edit again by itself. Each new edit replaces the
 * one before it, so the earlier one is then withdrawn.
 */
export const useWithdrawableEdit = (send: ProtocolEditorHost['edit']) => {
  const newest = useRef(0);
  const withdrawFailed = useRef<(() => void) | undefined>(undefined);

  /** Withdraws the last edit if it has failed. */
  const withdraw = useCallback(() => {
    withdrawFailed.current?.();
    withdrawFailed.current = undefined;
  }, []);

  /** Withdraws the last edit, also when it fails only later. */
  const abandon = useCallback(() => {
    newest.current += 1;
    withdraw();
  }, [withdraw]);

  /** `isNewest`: no later edit was made, and this one was not abandoned. */
  const edit = useCallback(
    async (
      operation: ProtocolOperation,
    ): Promise<Readonly<{ outcome: EditOutcome; isNewest: boolean }>> => {
      abandon();
      const id = newest.current;
      const outcome = await send(operation);
      const isNewest = id === newest.current;
      if (outcome.status === 'failed') {
        if (isNewest) withdrawFailed.current = outcome.withdraw;
        else outcome.withdraw?.();
      }
      return { outcome, isNewest };
    },
    [abandon, send],
  );

  return { edit, withdraw, abandon };
};
