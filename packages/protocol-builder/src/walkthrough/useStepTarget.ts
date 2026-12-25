import { useCallback, useSyncExternalStore } from 'react';

/**
 * Calls back whenever a step's target can have appeared or gone: elements
 * were added to or removed from the page, or the window changed size.
 */
export function subscribeToPage(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.body, { childList: true, subtree: true });
  window.addEventListener('resize', onChange);
  return () => {
    observer.disconnect();
    window.removeEventListener('resize', onChange);
  };
}

// jsdom has no `checkVisibility`.
const isShown = (element: HTMLElement) =>
  typeof element.checkVisibility !== 'function' || element.checkVisibility();

/**
 * The element a step points at: the section whose `data-section-key` is
 * `section`, a field inside it, or a control outside the sections (such as
 * the toolbar's Preview button) by its `data-walkthrough-control`.
 *
 * A section is looked for in the open stage's own form, and a control has to
 * be on screen: a host can keep the pages that were left in the document,
 * hidden, and can draw a control in more than one place.
 */
export function useStepTarget(
  section: string | undefined,
  field: string | undefined,
  control: string | undefined,
  formId: string,
): HTMLElement | null {
  const getSnapshot = useCallback(() => {
    if (control !== undefined) {
      const controls = document.querySelectorAll<HTMLElement>(
        `[data-walkthrough-control="${CSS.escape(control)}"]`,
      );
      return [...controls].find(isShown) ?? null;
    }
    if (section === undefined) return null;
    const box = document
      .getElementById(formId)
      ?.querySelector<HTMLElement>(
        `[data-section-key="${CSS.escape(section)}"]`,
      );
    if (box === undefined || box === null) return null;
    if (field === undefined) return box;
    return (
      box.querySelector<HTMLElement>(
        `[data-field-name="${CSS.escape(field)}"]`,
      ) ?? box
    );
  }, [control, field, formId, section]);

  return useSyncExternalStore(subscribeToPage, getSnapshot, () => null);
}
