/**
 * Scrolls to `target`, clear of the bars that the host keeps over the top of
 * the page (`hostBarsStyle`). `clearance` is the room to leave below them, as a
 * CSS length.
 */
export const scrollBelowBars = (target: HTMLElement, clearance: string) => {
  // Restored on the next frame: `scrollIntoView` has read it by then.
  const previousScrollMarginTop = target.style.scrollMarginTop;
  target.style.scrollMarginTop = `calc(var(--protocol-builder-covered-top, 0px) + ${clearance})`;
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  requestAnimationFrame(() => {
    target.style.scrollMarginTop = previousScrollMarginTop;
  });
};
