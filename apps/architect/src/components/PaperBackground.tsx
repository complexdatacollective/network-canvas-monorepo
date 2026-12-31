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
    className="@container-size pointer-events-none fixed inset-0 -z-10 bg-(--paper-page) print:hidden"
  >
    <div className="paper-squares absolute inset-0" />
    {/* The grain of the paper, over the printed lines. */}
    <div className="paper-grain absolute inset-0 opacity-75 dark:opacity-40" />
  </div>
);

export default PaperBackground;
