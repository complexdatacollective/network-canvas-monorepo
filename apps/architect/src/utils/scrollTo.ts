import { NAV_HEIGHT_VARIABLE } from './navHeight';

/**
 * How far below the top of the scroller a target is asked to land: clear of
 * Architect's sticky navigation bar, plus a line of breathing room so the
 * thing being scrolled to does not sit flush against it.
 *
 * The bar's own measured height rather than a number, which is what this used
 * to be: a hard-coded 200px was a guess at a bar that has no fixed height, and
 * it left the target either behind the bar or halfway down the screen
 * depending on how the bar had wrapped.
 */
const DEFAULT_CLEARANCE = '1rem';

/**
 * Scrolls to `target`. `clearance` is the room to leave between the navigation
 * bar and the target, as a CSS length: more than the default where the page
 * keeps something else of its own under the bar.
 */
const scrollTo = (target: HTMLElement, clearance = DEFAULT_CLEARANCE) => {
  if (!target) {
    return;
  }

  // `scroll-margin-top` applies the offset to the native `scrollIntoView` —
  // alignment only, no layout impact. The destination is computed
  // synchronously here, so restore the caller's prior inline value on the next
  // frame rather than leaving a stray offset on their element.
  const previousScrollMarginTop = target.style.scrollMarginTop;
  target.style.scrollMarginTop = `calc(var(${NAV_HEIGHT_VARIABLE}) + ${clearance})`;
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  requestAnimationFrame(() => {
    target.style.scrollMarginTop = previousScrollMarginTop;
  });
};

export default scrollTo;
