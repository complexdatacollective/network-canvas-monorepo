import { useEffect, useRef, useState } from 'react';

import { useSettledValue } from './useSettledValue.ts';

const messages = {
  heldByAnother: (name: string) =>
    `${name} is read-only, because the protocol was saved in another window.`,
  lost: (name: string) =>
    `You can no longer edit ${name}. It is now read-only.`,
  regained: (name: string) => `You can edit ${name} again.`,
};

export default function LockAnnouncer({
  name,
  access,
}: {
  name: string;
  access: 'pending' | 'editing' | 'readOnly' | undefined;
}) {
  const settled = useSettledValue(access);
  const known = useRef<'editing' | 'readOnly' | undefined>(undefined);
  // Set even if editing never settled: tells a lock taken away from a screen held elsewhere at open.
  const wasEditing = useRef(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (access === 'editing') wasEditing.current = true;
  }, [access]);

  useEffect(() => {
    if (settled === undefined || settled === 'pending') return;
    const previous = known.current;
    known.current = settled;
    if (previous === settled) return;
    if (settled === 'readOnly') {
      setMessage(
        wasEditing.current ? messages.lost(name) : messages.heldByAnother(name),
      );
    } else if (previous === 'readOnly') {
      setMessage(messages.regained(name));
    }
  }, [name, settled]);

  // Always rendered, starting empty: a live region that mounts with text already inside is often not announced.
  return (
    <output aria-live="polite" className="sr-only">
      {message}
    </output>
  );
}
