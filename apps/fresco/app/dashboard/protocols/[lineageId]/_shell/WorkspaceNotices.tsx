import type { ComponentProps } from 'react';

import LostChangeNotice from './LostChangeNotice';
import SignedOutNotice from './SignedOutNotice';

type WorkspaceNoticesProps = ComponentProps<typeof SignedOutNotice> &
  ComponentProps<typeof LostChangeNotice>;

/** The messages that stay above every page of one protocol. */
export default function WorkspaceNotices({
  signedOut,
  lost,
}: WorkspaceNoticesProps) {
  return (
    <div className="pointer-events-none fixed inset-x-4 top-[calc(var(--top-bar-height)+0.5rem)] z-50 flex flex-col items-center gap-2 print:hidden">
      <SignedOutNotice signedOut={signedOut} />
      <LostChangeNotice lost={lost} />
    </div>
  );
}
