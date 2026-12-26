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

/** Where a card is drawn: its first column, its row, and how many columns. */
export type CardPlace = { column: number; row: number; span: number };

/**
 * The cards that have a row of their own where the page scrolls and the wall
 * has two columns: the open card, and the last card when the others leave it
 * without a neighbour.
 */
export const wideCards = (count: number, open: number | null): number[] => {
  const wide = open === null ? [] : [open];
  if ((count - wide.length) % 2 === 1 && open !== count - 1) {
    wide.push(count - 1);
  }
  return wide;
};

/**
 * Where the browser draws each card of a dense grid: in the first free place,
 * so a card can stand before a wide one that precedes it in the list.
 */
export const placeCards = ({
  count,
  columns,
  wide,
}: {
  count: number;
  columns: number;
  wide: number[];
}): CardPlace[] => {
  const taken = new Set<number>();
  return Array.from({ length: count }, (_, index) => {
    const span = wide.includes(index) ? columns : 1;
    let slot = 0;
    const isFree = () =>
      (slot % columns) + span <= columns &&
      Array.from({ length: span }, (_unused, offset) => slot + offset).every(
        (cell) => !taken.has(cell),
      );
    while (!isFree()) slot += 1;
    for (let offset = 0; offset < span; offset += 1) taken.add(slot + offset);
    return { column: slot % columns, row: Math.floor(slot / columns), span };
  });
};

/**
 * The card that is drawn next to the card at `index` in the direction of an
 * arrow key, or undefined at the edge of the wall. Of several cards above or
 * below, it is the one that shares the most columns, and then the first.
 *
 * Nothing stands beside a card that takes a whole row of several columns, so
 * from there left and right lead to the cards before and after it. Without
 * that, no key would lead to the second card of the row above or below.
 */
export const cardBeside = ({
  index,
  key,
  places,
  columns,
  rightToLeft,
}: {
  index: number;
  key: string;
  places: CardPlace[];
  columns: number;
  rightToLeft: boolean;
}): number | undefined => {
  const from = places[index];
  if (!from) return undefined;
  const cards = places
    .map((place, card) => ({ ...place, card }))
    .toSorted((a, b) => a.row - b.row || a.column - b.column);

  if (key === 'ArrowUp' || key === 'ArrowDown') {
    const sharedColumns = ({ column, span }: CardPlace) =>
      Math.min(column + span, from.column + from.span) -
      Math.max(column, from.column);
    const distance = ({ row }: CardPlace) =>
      key === 'ArrowDown' ? row - from.row : from.row - row;
    // The sort is stable, so equal cards stay in reading order.
    return cards
      .filter((place) => distance(place) > 0 && sharedColumns(place) > 0)
      .toSorted(
        (a, b) =>
          distance(a) - distance(b) || sharedColumns(b) - sharedColumns(a),
      )[0]?.card;
  }

  const forwards = key === (rightToLeft ? 'ArrowLeft' : 'ArrowRight');
  const position = cards.findIndex(({ card }) => card === index);
  const next = cards[position + (forwards ? 1 : -1)];
  const takesWholeRow = columns > 1 && from.span === columns;
  return next && (next.row === from.row || takesWholeRow)
    ? next.card
    : undefined;
};
