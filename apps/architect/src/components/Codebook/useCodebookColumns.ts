import { type RefObject, useLayoutEffect, useState } from 'react';

export type CodebookColumn =
  | 'attribute'
  | 'type'
  | 'options'
  | 'validation'
  | 'usedIn';

const ALL: readonly CodebookColumn[] = [
  'attribute',
  'type',
  'options',
  'validation',
  'usedIn',
];
const MEDIUM: readonly CodebookColumn[] = ['attribute', 'type', 'usedIn'];
const NARROW: readonly CodebookColumn[] = ['attribute', 'usedIn'];

const remInPixels = () =>
  Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

const columnsFor = (width: number): readonly CodebookColumn[] => {
  // Nothing is laid out yet.
  if (width === 0) return ALL;
  const rem = width / remInPixels();
  if (rem >= 50) return ALL;
  return rem >= 32 ? MEDIUM : NARROW;
};

/**
 * The columns that the table has room for. A column that does not fit is left
 * out of the table rather than hidden, so that every row has as many cells as
 * there are headings; an opened row always shows everything.
 */
export const useCodebookColumns = (
  ref: RefObject<HTMLElement | null>,
): readonly CodebookColumn[] => {
  const [columns, setColumns] = useState(ALL);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const measure = () =>
      setColumns(columnsFor(element.getBoundingClientRect().width));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return columns;
};
