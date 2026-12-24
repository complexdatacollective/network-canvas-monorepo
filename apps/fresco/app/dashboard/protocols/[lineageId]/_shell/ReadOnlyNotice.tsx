'use client';

import PersonMark from '~/app/dashboard/protocols/_components/status/PersonMark';

import { useProtocol } from './ProtocolContext';

/** Why the draft can only be read. A version says it in the source selector. */
export default function ReadOnlyNotice() {
  const { lease, source, readOnlyReason } = useProtocol();
  const isShown =
    source === 'draft' &&
    (lease.status === 'following' || lease.status === 'free');
  // The region is there before the notice, or a screen reader would not say it.
  return (
    <div role="status">
      {isShown && (
        <p className="mt-3 flex items-start gap-2 text-sm leading-5">
          {lease.status === 'following' && <PersonMark person={lease.editor} />}
          <span dir="auto" className="text-match-parent min-w-0 wrap-anywhere">
            {readOnlyReason}
          </span>
        </p>
      )}
    </div>
  );
}
