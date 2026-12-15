'use client';

import { useEffect } from 'react';

import { AppMessage } from '@codaco/app-i18n/react';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { usePassphrase } from './usePassphrase';

/**
 * Stands in for controls that read or save encrypted values while there is no
 * passphrase to use them with. It tells the participant to enter the
 * passphrase, so it also brings up the prompter they enter it in.
 */
export default function PassphraseNotice({
  className,
}: {
  className?: string;
}) {
  const { requirePassphrase, lockedNotice } = usePassphrase();

  useEffect(() => {
    requirePassphrase();
  }, [requirePassphrase]);

  return (
    <output
      className={cx(
        'flex flex-col items-center justify-center p-6 text-center',
        className,
      )}
    >
      <AppMessage message={lockedNotice} />
    </output>
  );
}
