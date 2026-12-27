import { useEffect } from 'react';

import { focusStageSection } from '../form/stageSections.ts';
import type { StageSection } from '../stage-editor-contract.ts';
import { SKIP_LOGIC_PART } from './skipLogicPart.ts';

const ACTIONS = ['wheel', 'touchstart', 'pointerdown', 'keydown'];

/**
 * Goes to the skip logic of the open stage when the address asks for it. The
 * sections above it may still grow then, so it is kept in view until the
 * person does something.
 */
export const useSkipLogicAddress = (sections: readonly StageSection[]) => {
  const id = sections.find(({ sectionKey }) => sectionKey === 'skip-logic')?.id;
  useEffect(() => {
    if (id === undefined || window.location.hash !== `#${SKIP_LOGIC_PART}`) {
      return undefined;
    }
    focusStageSection(id);
    const section = document.getElementById(id);
    const form = section?.closest('form');
    if (section === null || !form) return undefined;
    const observer = new ResizeObserver(() =>
      section.scrollIntoView({ block: 'start', behavior: 'instant' }),
    );
    observer.observe(form);
    const acted = new AbortController();
    const stop = () => {
      observer.disconnect();
      acted.abort();
    };
    for (const action of ACTIONS) {
      window.addEventListener(action, stop, {
        capture: true,
        passive: true,
        signal: acted.signal,
      });
    }
    return stop;
  }, [id]);
};
