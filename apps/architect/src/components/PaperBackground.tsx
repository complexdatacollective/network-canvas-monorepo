/**
 * The sheet of graph paper that lies behind every page. It is one element for
 * the whole app, so it stays where it is while the pages on it change.
 */
const PaperBackground = () => (
  <div
    aria-hidden
    // Hidden in the pixel baselines (apps/architect/e2e/helpers/visual.ts),
    // which are about what is on the pages.
    data-testid="paper-background"
    className="@container-size pointer-events-none fixed inset-0 -z-10 bg-[color-mix(in_oklab,var(--color-platinum)_50%,white)] print:hidden"
  >
    <div className="paper-squares size-full" />
  </div>
);

export default PaperBackground;
