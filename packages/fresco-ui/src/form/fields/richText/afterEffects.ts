/**
 * Runs `change` once React has finished running its effects, for an effect
 * that changes an editor's document: `return afterEffects(() => …)`. A
 * change of the document can draw node views, which TipTap flushes to the
 * page at once, and React cannot flush while it runs effects: it reports
 * “flushSync was called from inside a lifecycle method”, and draws them only
 * later. The returned function, for the effect's cleanup, drops a change that
 * has not been made yet, so that only the newest is made.
 */
export const afterEffects = (change: () => void): (() => void) => {
  let dropped = false;
  queueMicrotask(() => {
    if (!dropped) change();
  });
  return () => {
    dropped = true;
  };
};
