import { type RefObject, useLayoutEffect } from 'react';

/** How far the shadow of the table's card reaches beside it. */
const SHADOW = 12;

/** The element that `element` scrolls in. */
export const scrollerOf = (element: HTMLElement): HTMLElement | null => {
  let ancestor = element.parentElement;
  while (
    ancestor !== null &&
    !/auto|scroll/.test(getComputedStyle(ancestor).overflowY)
  ) {
    ancestor = ancestor.parentElement;
  }
  return ancestor;
};

/**
 * Everything of the page except what is above the column headings in the width
 * of the table, with the corners of the headings as round as those of the card.
 */
const pageWithoutTableAbove = (
  { left, right, top }: Readonly<{ left: number; right: number; top: number }>,
  radius: number,
): string => {
  const corner = `A${radius} ${radius} 0 0 1`;
  return `path("${[
    'M0 0',
    `H${left - SHADOW}V${top + radius}H${left}`,
    `${corner} ${left + radius} ${top}`,
    `H${right - radius}`,
    `${corner} ${right} ${top + radius}`,
    `H${right + SHADOW}V0`,
    // Past the other edges of the page, whatever its size.
    'H99999V99999H0Z',
  ].join('')}")`;
};

/**
 * Hides the part of the table that has scrolled past its column headings, which
 * would otherwise be seen above them, around the navigation bar.
 *
 * What scrolls is clipped, and not the table: a clip on the table would have to
 * follow every scroll, and would lag behind it. The page's background is not
 * covered, because it moves.
 *
 * `tableRef` is an element that contains the table's card and nothing else that
 * is seen; `headingRef` is a heading's cell, which is sticky.
 */
export const useCutAboveHeadings = (
  tableRef: RefObject<HTMLElement | null>,
  headingRef: RefObject<HTMLElement | null>,
  enabled: boolean,
) => {
  useLayoutEffect(() => {
    if (!enabled) return undefined;
    const card = tableRef.current
      ?.querySelector('table')
      ?.closest<HTMLElement>('.publish-colors');
    const scroller = tableRef.current && scrollerOf(tableRef.current);
    if (!card || !scroller) return undefined;

    let frame = 0;
    const update = () => {
      frame = 0;
      const heading = headingRef.current;
      if (!heading) return;
      const box = card.getBoundingClientRect();
      const page = scroller.getBoundingClientRect();
      const top = Number.parseFloat(getComputedStyle(heading).top);
      // Only while the headings are held there: before that, what is above the
      // table is the rest of the page.
      const clip =
        box.top - page.top < top
          ? pageWithoutTableAbove(
              { left: box.left - page.left, right: box.right - page.left, top },
              Number.parseFloat(getComputedStyle(card).borderTopLeftRadius) ||
                0,
            )
          : '';
      if (scroller.style.clipPath !== clip) scroller.style.clipPath = clip;
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(update);
    };

    const observer = new ResizeObserver(schedule);
    observer.observe(card);
    observer.observe(scroller);
    scroller.addEventListener('scroll', schedule, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      scroller.removeEventListener('scroll', schedule);
      scroller.style.clipPath = '';
    };
  }, [tableRef, headingRef, enabled]);
};
