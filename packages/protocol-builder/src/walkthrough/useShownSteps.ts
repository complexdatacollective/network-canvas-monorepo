import { useCallback, useMemo, useSyncExternalStore } from 'react';

import type { WalkthroughStep } from './parseWalkthrough.ts';
import { subscribeToPage } from './useStepTarget.ts';

const NONE: readonly number[] = [];

/**
 * The steps of `steps` on offer in the editor as it is now, by their place in
 * `steps`. A step about a section is offered only while that section is on
 * the page: some sections appear only with a setting (the built-in wording of
 * a bin that requires every node placed), and a step about one that is absent
 * would point at nothing. Only the form `formId` is searched, because a host
 * can keep the pages of other stages in the document, hidden.
 */
export function useShownSteps(
  steps: readonly WalkthroughStep[] | undefined,
  formId: string,
): readonly number[] {
  const getSnapshot = useCallback(() => {
    if (steps === undefined) return '';
    const onPage = new Set<string>();
    const form = document.getElementById(formId);
    for (const element of form?.querySelectorAll('[data-section-key]') ?? []) {
      const key = element.getAttribute('data-section-key');
      if (key !== null) onPage.add(key);
    }
    return steps
      .flatMap((step, index) =>
        step.section === undefined || onPage.has(step.section) ? [index] : [],
      )
      .join(',');
  }, [formId, steps]);

  const shown = useSyncExternalStore(subscribeToPage, getSnapshot, () => '');
  return useMemo(
    () => (shown === '' ? NONE : shown.split(',').map(Number)),
    [shown],
  );
}
