import { useEffect, useRef } from 'react';

/**
 * Hands focus back to a list's search box as a step drawn in the list's
 * place (a function's settings, the type of a new attribute) goes back to the
 * list: the step's Back button had focus, and goes with the step. Put
 * `container` round the list and the step, and call `back` as the step's Back
 * is pressed; `inStep` is whether the step is drawn.
 */
export function useBackToSearch(inStep: boolean) {
  const container = useRef<HTMLDivElement>(null);
  const returning = useRef(false);
  useEffect(() => {
    if (inStep || !returning.current) return;
    returning.current = false;
    container.current?.querySelector<HTMLElement>('input')?.focus();
  }, [inStep]);
  return {
    container,
    back: () => {
      returning.current = true;
    },
  };
}
