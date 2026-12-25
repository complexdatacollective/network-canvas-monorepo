import { useCallback, useEffect, useRef } from 'react';

import { firstSettingsControlIn } from '@codaco/fresco-ui/form/fields/RichTextEditor';

/** What marks the row of one case in the settings of logic. */
const CASE_ROW = '[data-logic-case]';

/**
 * The rows of the settings of a conditional section, which are drawn in the
 * text (`ConditionalSectionSettingsRow`): the row of a case stands above the content
 * of the case, and so not beside the other rows. Of sections in each other,
 * only one shows its settings.
 */
const SECTION = '[data-conditional-section-view]';
const SECTION_ROW = '[data-logic-settings]';
const SECTION_CASE_ROW = '[data-logic-settings="branch"]';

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

/** As `focusAfterCaseRemoval`, for the case of a section in `row`. */
const focusInSection = (section: Element, row: Element) => {
  const place = Array.from(section.querySelectorAll(SECTION_CASE_ROW)).indexOf(
    row,
  );
  return (): HTMLElement | null => {
    const cases = Array.from(section.querySelectorAll(SECTION_CASE_ROW));
    const rows = Array.from(section.querySelectorAll(SECTION_ROW));
    const places = [
      ...cases.slice(0, place).toReversed(),
      ...cases.slice(place),
      ...rows.toReversed(),
    ];
    for (const each of places) {
      const found = firstSettingsControlIn(each);
      if (found !== null) return found;
    }
    return null;
  };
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
  const sectionRow = control?.closest(SECTION_CASE_ROW);
  const section = sectionRow?.closest(SECTION);
  if (sectionRow && section) return focusInSection(section, sectionRow);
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
