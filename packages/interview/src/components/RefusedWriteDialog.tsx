'use client';

import { useEffect, useRef } from 'react';

import useUnexpectedErrorDialog from '../hooks/useUnexpectedErrorDialog';
import { useOnWriteRefused } from '../store/WritesInFlightContext';

/**
 * Tells the participant when the interview refuses to save an answer. A
 * stage never offers a change that it knows would be refused: an answer that
 * the passphrase protects cannot be given until the passphrase is entered.
 * A refused save is therefore an error in the interview itself, and it is
 * reported here, for every stage, rather than by the stage that asked for it.
 *
 * Writes refused together, such as the people of one drop, open one dialog.
 */
export default function RefusedWriteDialog() {
  const onWriteRefused = useOnWriteRefused();
  const showError = useUnexpectedErrorDialog();
  const open = useRef(false);

  useEffect(
    () =>
      onWriteRefused((reason) => {
        // oxlint-disable-next-line no-console -- the reason is the only record of what went wrong
        console.error('A session write was refused', reason);
        if (open.current) return;
        open.current = true;
        void showError().finally(() => {
          open.current = false;
        });
      }),
    [onWriteRefused, showError],
  );

  return null;
}
