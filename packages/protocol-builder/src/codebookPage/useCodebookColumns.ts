import { type RefObject, useLayoutEffect, useState } from 'react';

export type CodebookColumn = 'attribute' | 'validation' | 'usedIn';

const ALL: readonly CodebookColumn[] = ['attribute', 'validation', 'usedIn'];
const NARROW: readonly CodebookColumn[] = ['attribute', 'usedIn'];

/** The narrowest table, in rem, with room for every column. */
const ALL_FROM = 40;

const remInPixels = () =>
  Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

/**
 * The columns that the table has room for. The validation rules are left out
 * of a narrow table rather than hidden in it, so that every row has as many
 * cells as there are headings; an opened row always shows them.
 */
export const useCodebookColumns = (
  ref: RefObject<HTMLElement | null>,
): readonly CodebookColumn[] => {
  const [columns, setColumns] = useState(ALL);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const measure = () => {
      const { width } = element.getBoundingClientRect();
      // Nothing is laid out yet where there is no width.
      setColumns(
        width === 0 || width / remInPixels() >= ALL_FROM ? ALL : NARROW,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return columns;
};
