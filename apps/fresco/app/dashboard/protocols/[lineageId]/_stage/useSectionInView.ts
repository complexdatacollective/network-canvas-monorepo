import { useSyncExternalStore } from 'react';

import type { StageSection } from '@codaco/protocol-builder/stage-editor-contract';

const EVENTS = ['scroll', 'resize', 'focusin'] as const;

const subscribe = (onChange: () => void) => {
  const options = { capture: true, passive: true };
  for (const name of EVENTS) window.addEventListener(name, onChange, options);
  return () => {
    for (const name of EVENTS) {
      window.removeEventListener(name, onChange, options);
    }
  };
};

const isInView = (element: Element) => {
  const { top, bottom } = element.getBoundingClientRect();
  return bottom > 0 && top < window.innerHeight;
};

/**
 * The section that a person is at: the one with the focus while it is in view,
 * or else the last one that begins in the upper part of the window.
 */
export const useSectionInView = (
  sections: readonly StageSection[],
): string | undefined =>
  useSyncExternalStore(
    subscribe,
    () => {
      const shown = sections.flatMap(({ id }) => {
        const element = document.getElementById(id);
        return element === null ? [] : [{ id, element }];
      });
      const focused = shown.find(
        ({ element }) =>
          element.contains(document.activeElement) && isInView(element),
      );
      const reached = shown.findLast(
        ({ element }) =>
          element.getBoundingClientRect().top < window.innerHeight * 0.4,
      );
      return (focused ?? reached ?? shown[0])?.id;
    },
    () => undefined,
  );
