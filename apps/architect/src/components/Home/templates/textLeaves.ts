import { exitTween } from '@codaco/fresco-ui/motion';

/**
 * The text of a card leaves sooner than other things, and the text that takes
 * its place waits for it: two names in one place cannot be read.
 */
export const TEXT_LEAVES = {
  ...exitTween,
  duration: exitTween.duration / 2,
} as const;
