/** The most cards that a row of the wall has, at any width. */
const MAX_COLUMNS = 3;

/** How a card is drawn while a template is open. */
export type CardMode = 'open' | 'band' | 'tall' | 'corner';

/** The columns and rows of a wall of `count` cards that fills its container. */
export const wallShape = (count: number): { columns: number; rows: number } => {
  const columns = Math.min(
    MAX_COLUMNS,
    Math.max(1, Math.ceil(Math.sqrt(count))),
  );
  return { columns, rows: Math.max(1, Math.ceil(count / columns)) };
};

/**
 * One axis of the wall as a `grid-template` list. The open track takes what
 * the slim ones leave. A track can grow for text that needs more room, which
 * the other tracks give up; if they cannot, the wall scrolls.
 *
 * Every list for one wall has the same tracks in the same units, because the
 * browser can animate only between such lists.
 */
export const wallTracks = (
  tracks: number,
  openTrack: number | null,
  slimSize: '--slim-w' | '--slim-h',
): string => {
  const gaps = `${tracks - 1} * var(--wall-gap)`;
  const minimum = slimSize === '--slim-h' ? 'min-content' : '0px';
  return Array.from({ length: tracks }, (_, track) => {
    const size =
      openTrack === null
        ? `(100% - ${gaps}) / ${tracks}`
        : track === openTrack
          ? `100% - ${tracks - 1} * var(${slimSize}) - ${gaps}`
          : `0% + var(${slimSize})`;
    return `minmax(${minimum}, calc(${size}))`;
  }).join(' ');
};

/** How the card at `index` is drawn while the card at `open` is open. */
export const cardMode = (
  index: number,
  open: number | null,
  columns: number,
): CardMode | undefined => {
  if (open === null) return undefined;
  if (index === open) return 'open';
  if (index % columns === open % columns) return 'band';
  if (Math.floor(index / columns) === Math.floor(open / columns)) return 'tall';
  return 'corner';
};

/** Which of the wall's two lower corners the card at `index` is in. */
export const lowerCorner = (
  index: number,
  { columns, rows }: { columns: number; rows: number },
): 'start' | 'end' | undefined => {
  if (index === columns * rows - 1 && columns > 1) return 'end';
  return index === columns * (rows - 1) ? 'start' : undefined;
};

/**
 * The card that an arrow key leads to from the card at `index`, or undefined
 * at the edge of the wall. Left and right follow the layout on the screen.
 */
export const cardBeside = ({
  index,
  key,
  columns,
  count,
  rightToLeft,
}: {
  index: number;
  key: string;
  columns: number;
  count: number;
  rightToLeft: boolean;
}): number | undefined => {
  const forwards = rightToLeft ? 'ArrowLeft' : 'ArrowRight';
  const backwards = rightToLeft ? 'ArrowRight' : 'ArrowLeft';
  const column = index % columns;
  if (key === forwards && column < columns - 1 && index + 1 < count) {
    return index + 1;
  }
  if (key === backwards && column > 0) return index - 1;
  if (key === 'ArrowDown' && index + columns < count) return index + columns;
  if (key === 'ArrowUp' && index >= columns) return index - columns;
  return undefined;
};
