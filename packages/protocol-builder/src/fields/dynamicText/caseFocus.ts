import { useCallback, useEffect, useRef } from 'react';

import { firstSettingsControlIn } from '@codaco/fresco-ui/form/fields/RichTextEditor';

/** What marks the row of one case in the settings of logic. */
const CASE_ROW = '[data-logic-case]';

/** The elements that `next` leads to from `start`, the nearest first. */
const siblingsFrom = (
  start: Element,
  next: (element: Element) => Element | null,
): Element[] => {
  const found: Element[] = [];
  for (let each = next(start); each !== null; each = next(each)) {
    found.push(each);
  }
  return found;
};

/**
 * Where the keyboard goes once `control`, which removes the case whose row it
 * is in, has gone with that row: to the nearest case before it that has a
 * control, or else after it, or else to the first control under the cases
 * (Add case). Undefined for a control that is in no such row. Called before
 * the removal, as the row is no longer in its list after it.
 */
export const focusAfterCaseRemoval = (
  control: Element | null,
): (() => HTMLElement | null) | undefined => {
  const row = control?.closest(CASE_ROW);
  const rows = row?.parentElement;
  if (!row || !rows) return undefined;
  const others = [
    ...siblingsFrom(row, (each) => each.previousElementSibling),
    ...siblingsFrom(row, (each) => each.nextElementSibling),
  ];
  return () => {
    // Looked for once the row has gone: the button that adds a case can be
    // drawn only then.
    const places = [
      ...others,
      ...siblingsFrom(rows, (each) => each.nextElementSibling),
    ];
    for (const place of places) {
      const found = firstSettingsControlIn(place);
      if (found !== null) return found;
    }
    return null;
  };
};

/**
 * Gives the keyboard to another case (`focusAfterCaseRemoval`) as a case is
 * removed by a control in it. The returned function is called with that
 * control as it is pressed; once the case has gone, the keyboard moves if
 * nothing else has taken it.
 */
export const useFocusAfterCaseRemoval = (): ((control: Element) => void) => {
  const target = useRef<(() => HTMLElement | null) | undefined>(undefined);
  useEffect(
    () => () => {
      const { activeElement, body } = document;
      if (activeElement !== null && activeElement !== body) return;
      target.current?.()?.focus();
    },
    [],
  );
  return useCallback((control) => {
    target.current = focusAfterCaseRemoval(control);
  }, []);
};
