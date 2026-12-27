/** The most cards that a row of the wall has, at any width. */
const MAX_COLUMNS = 3;

/** The columns and rows of a wall of `count` cards that fills its container. */
export const wallShape = (count: number): { columns: number; rows: number } => {
  const columns = Math.min(
    MAX_COLUMNS,
    Math.max(1, Math.ceil(Math.sqrt(count))),
  );
  return { columns, rows: Math.max(1, Math.ceil(count / columns)) };
};

/** A rectangle of the wall's cells: its first cell and its size. */
export type WallBlock = {
  column: number;
  row: number;
  columns: number;
  rows: number;
};

/** The first of the `size` tracks that a card in `track` of `count` grows over. */
const growTowardsMiddle = (track: number, count: number, size: number) => {
  const inFirstHalf = track * 2 <= count - 1;
  const first = inFirstHalf ? track : track - size + 1;
  return Math.max(0, Math.min(first, count - size));
};

/**
 * The cells that a card lies over while it is open: two columns and `rows`
 * rows, its own cell among them. It grows from its cell towards the middle of
 * the wall, and a card in the middle grows downwards and to the end.
 */
export const openBlock = (
  index: number,
  wall: { columns: number; rows: number },
  rows: number,
): WallBlock => {
  const block = {
    columns: Math.min(2, wall.columns),
    rows: Math.min(rows, wall.rows),
  };
  return {
    ...block,
    column: growTowardsMiddle(
      index % wall.columns,
      wall.columns,
      block.columns,
    ),
    row: growTowardsMiddle(
      Math.floor(index / wall.columns),
      wall.rows,
      block.rows,
    ),
  };
};

/** The cell of the card at `index`. */
export const homeCell = (index: number, columns: number): WallBlock => ({
  column: index % columns,
  row: Math.floor(index / columns),
  columns: 1,
  rows: 1,
});

/** Whether a block lies over a cell. */
export const covers = (block: WallBlock, cell: WallBlock): boolean =>
  cell.column >= block.column &&
  cell.column < block.column + block.columns &&
  cell.row >= block.row &&
  cell.row < block.row + block.rows;

/**
 * How an open card is kept in view on a wall that is higher than its container.
 * A card that is higher than what is in view is cut at its top and bottom, so
 * that it fills the view exactly. A lower one keeps its height, and `scrollTop`
 * is the nearest place of the wall in which all of it is in view.
 */
export const keepInView = (
  card: { top: number; height: number },
  view: { top: number; height: number },
): { cutTop: number; cutBottom: number; scrollTop: number } => {
  const excess = card.height - view.height;
  const scrollTop = Math.max(
    card.top + Math.min(0, excess),
    Math.min(view.top, card.top + Math.max(0, excess)),
  );
  if (excess <= 0) return { cutTop: 0, cutBottom: 0, scrollTop };
  const cutTop = scrollTop - card.top;
  return { cutTop, cutBottom: excess - cutTop, scrollTop };
};

/** Which of the wall's two lower corners a block is in. */
export const lowerCorners = (
  block: WallBlock,
  wall: { columns: number; rows: number },
): { start: boolean; end: boolean } => {
  const isLowest = block.row + block.rows === wall.rows;
  return {
    start: isLowest && block.column === 0,
    end: isLowest && block.column + block.columns === wall.columns,
  };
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
