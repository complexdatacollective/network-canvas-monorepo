'use client';

import { AppWindow } from 'lucide-react';

import { useProtocol } from '../_shell/ProtocolContext';

/** For a person who has the same draft open for editing in another tab. */
export default function OwnOtherTabNotice() {
  const { readOnlyReason } = useProtocol();
  return (
    <p className="mt-3 flex items-start gap-2 text-sm leading-5">
      <AppWindow aria-hidden className="text-info mt-0.5 size-4 shrink-0" />
      <span className="min-w-0">{readOnlyReason}</span>
    </p>
  );
}
