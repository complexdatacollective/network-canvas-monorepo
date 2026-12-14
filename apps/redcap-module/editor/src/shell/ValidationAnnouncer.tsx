import { useEffect, useRef, useState } from 'react';

import { useSettledValue } from './useSettledValue.ts';

const countMessage = (count: number) =>
  count === 0
    ? 'No validation problems.'
    : count === 1
      ? '1 validation problem.'
      : `${count} validation problems.`;

export default function ValidationAnnouncer({
  problemCount,
}: {
  problemCount: number | undefined;
}) {
  const settled = useSettledValue(problemCount);
  const announced = useRef<number | undefined>(undefined);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (settled === undefined) return;
    const previous = announced.current;
    announced.current = settled;
    if (previous === undefined || previous === settled) return;
    setMessage(countMessage(settled));
  }, [settled]);

  // Always rendered, starting empty: a live region that mounts with text already inside is often not announced.
  return (
    <output aria-live="polite" className="sr-only">
      {message}
    </output>
  );
}
