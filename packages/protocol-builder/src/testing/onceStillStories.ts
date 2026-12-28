import { expect, waitFor } from 'storybook/test';

const frame = () =>
  new Promise((resolve) => {
    requestAnimationFrame(resolve);
  });

/**
 * The value that `measure` gives once it no longer changes, such as where the
 * page is scrolled to or where an element is drawn. Settings scroll smoothly
 * into sight as they open, and what is left of that moves the page in the next
 * frame, also after a story has scrolled it elsewhere. Only frames that have
 * been drawn tell whether the page is still, and a slow machine draws none for
 * a while.
 */
export const onceStill = async (measure: () => number): Promise<number> => {
  let latest = Number.NaN;
  await waitFor(async () => {
    const earlier = latest;
    await frame();
    await frame();
    latest = measure();
    await expect(latest).toBe(earlier);
  });
  return latest;
};
