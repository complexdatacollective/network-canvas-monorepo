/** The padding of a `NodeList` and the gap between its nodes. */
const SPACE = 'var(--spacing-base) * 4';

/**
 * The width of a `NodeList` that has room for exactly `perLine` nodes on each
 * line, as a CSS length. `nodeWidth` is the measured width of a node
 * (`useNodeMeasurement`), and `scrollbarWidth` is what a scrollbar takes from
 * the list once there are more people than it can show.
 */
export const nodeListWidth = (
  perLine: number,
  nodeWidth: number,
  scrollbarWidth: number,
): string =>
  // The nodes, the gaps between them, and the padding on both sides. The extra
  // pixel is for rounding, which would otherwise push a node off the line.
  `calc(${nodeWidth * perLine + scrollbarWidth + 1}px + ${SPACE} * ${perLine + 1})`;

/**
 * The height of a `NodeList` along the bottom of a stage that shows one whole
 * line of nodes above the navigation cluster, as a CSS length.
 */
export const nodeListLineHeight = (nodeHeight: number): string =>
  `calc(${nodeHeight}px + ${SPACE} + var(--interview-bottom-row) - var(--interview-bottom-gap))`;
