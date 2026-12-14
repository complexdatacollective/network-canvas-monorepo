import { useEffect, useState } from 'react';

const SETTLE_MS = 600;

export function useSettledValue<T>(value: T, delayMs: number = SETTLE_MS): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}
