import { type RefObject, useLayoutEffect, useRef, useState } from 'react';

/**
 * The first step, from 0 to `last`, at which the content of the element fits
 * its width. The caller draws less at each step. The steps start again when the
 * width, the fonts or `content` change.
 */
export function useFittingStep<T extends HTMLElement>(
  last: number,
  content: string,
): readonly [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  // An object, so that starting again at step 0 measures again.
  const [state, setState] = useState({ step: 0, content });
  if (state.content !== content) setState({ step: 0, content });

  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null || state.step >= last) return;
    if (element.scrollWidth > element.clientWidth) {
      setState({ ...state, step: state.step + 1 });
    }
  }, [state, last]);

  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) return undefined;
    let active = true;
    let width = element.clientWidth;
    const startAgain = () => {
      if (active) setState((previous) => ({ ...previous, step: 0 }));
    };
    const observer = new ResizeObserver(() => {
      if (element.clientWidth === width) return;
      width = element.clientWidth;
      startAgain();
    });
    observer.observe(element);
    void document.fonts?.ready.then(startAgain);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, []);

  return [ref, state.step];
}
