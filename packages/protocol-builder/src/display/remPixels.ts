/** The size of one rem, in pixels. */
export const remPixels = () =>
  Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
