import { expect, waitFor } from 'storybook/test';

const frame = () =>
  new Promise((resolve) => {
    requestAnimationFrame(resolve);
  });

/**
 * The value that `measure` gives once it no longer changes. A setting scrolls
 * smoothly into view as it opens, which can still move the page after a story
 * has scrolled it elsewhere. It counts frames and not time, because a slow
 * machine can draw no frame for a while.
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
