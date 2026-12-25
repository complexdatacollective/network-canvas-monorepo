/** A run of pieces, and whether a line may break inside it. */
export type WordRun<Piece> = Readonly<{
  /** The pieces of a value and the words on either side of it. */
  together: boolean;
  pieces: readonly Piece[];
}>;

/** How `keepWithWords` reads the pieces it is given. */
export type WordPieces<Piece> = Readonly<{
  /**
   * The piece's words, or `undefined` for a piece drawn whole: a value's
   * pill, or any other element that a line is not broken inside.
   */
  text: (piece: Piece) => string | undefined;
  /** Whether the piece is drawn whole and kept with its words: a value. */
  kept: (piece: Piece) => boolean;
  /** The piece with only some of its words. */
  slice: (piece: Piece, text: string) => Piece;
}>;

type Unit = Readonly<{ piece: number; character?: string }>;

const isSpace = (unit: Unit | undefined) =>
  unit?.character !== undefined && /\s/.test(unit.character);
const isWordCharacter = (unit: Unit | undefined) =>
  unit?.character !== undefined && !/\s/.test(unit.character);

/**
 * Splits a line of words and values into runs, so that each value stays on
 * a line with the word before it and the word after it (with the spaces
 * between them), while the rest of the words wrap as usual.
 *
 * It decides how a pill of conditional text wraps, wherever the pill is drawn
 * (in an editor, or in a read-only summary): a run that is `together` is
 * drawn as one box that moves to the next line whole when it does not fit
 * at the end of a line, and wraps at its spaces only when it is wider than a
 * whole line. Values next to each other, or one word apart, share a run.
 */
export const keepWithWords = <Piece>(
  pieces: readonly Piece[],
  read: WordPieces<Piece>,
): WordRun<Piece>[] => {
  const units: Unit[] = [];
  pieces.forEach((piece, index) => {
    const text = read.text(piece);
    if (text === undefined) {
      units.push({ piece: index });
      return;
    }
    for (const character of text) units.push({ piece: index, character });
  });

  const together = units.map(() => false);
  units.forEach((unit, at) => {
    if (unit.character !== undefined) return;
    const piece = pieces[unit.piece];
    if (piece === undefined || !read.kept(piece)) return;
    let start = at;
    while (isSpace(units[start - 1])) start -= 1;
    while (isWordCharacter(units[start - 1])) start -= 1;
    let end = at;
    while (isSpace(units[end + 1])) end += 1;
    while (isWordCharacter(units[end + 1])) end += 1;
    for (let index = start; index <= end; index += 1) together[index] = true;
  });

  const runs: { together: boolean; pieces: Piece[] }[] = [];
  let text = '';
  let textPiece: number | undefined;
  const closeText = () => {
    const piece = textPiece === undefined ? undefined : pieces[textPiece];
    if (piece !== undefined && text !== '') {
      runs.at(-1)?.pieces.push(read.slice(piece, text));
    }
    text = '';
    textPiece = undefined;
  };
  units.forEach((unit, at) => {
    const kept = together[at] ?? false;
    if (runs.at(-1)?.together !== kept) {
      closeText();
      runs.push({ together: kept, pieces: [] });
    }
    if (unit.character === undefined) {
      closeText();
      const piece = pieces[unit.piece];
      if (piece !== undefined) runs.at(-1)?.pieces.push(piece);
      return;
    }
    if (textPiece !== unit.piece) closeText();
    textPiece = unit.piece;
    text += unit.character;
  });
  closeText();
  return runs;
};
