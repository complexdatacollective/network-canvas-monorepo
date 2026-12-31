import type { ArtworkPlacement } from './templateDetails';

/** The size of the space that the drawings are made in (see `paper.tsx`). */
const DRAWING = { width: 600, height: 510 };

/** The least distance between a line of text and the drawing, in pixels. */
const GAP = 7;

/** The most lines of a summary, unless it needs more in the whole width. */
const LINES = 3;
/** One more line is worth it for a drawing lower than this part of the card. */
const LEAST = 0.45;

/**
 * The widths that the summary can have, as parts of the card's width. In a
 * narrower one a higher drawing has room beside it.
 */
const SUMMARY_WIDTHS = [1, 0.88, 0.8, 0.72, 0.64];

/** A line of text: how far it reaches from the first edge and from the top. */
export type TextLine = { end: number; bottom: number };

/**
 * The most height, in pixels, that a drawing in the last lower corner of a card
 * can have while no line of text lies on it. Each step of the drawing's outline
 * stays below a line or beside it, so a drawing whose highest piece is at the
 * edge can rise beside the end of a short line.
 */
export const artworkFit = (
  card: { width: number; height: number },
  lines: TextLine[],
  outline: ArtworkPlacement['outline'],
): number =>
  Math.min(
    ...lines.flatMap(({ end, bottom }) =>
      outline.map(([width, height]) =>
        Math.max(
          (card.height - bottom - GAP) / height,
          (((card.width - end - GAP) / width) * DRAWING.height) / DRAWING.width,
        ),
      ),
    ),
  );

/**
 * The outline of a drawing that stands in the last corner without being
 * mirrored in a right-to-left language. What was its far side is then at the
 * edge of the card.
 */
export const turnedOutline = (
  outline: ArtworkPlacement['outline'],
): ArtworkPlacement['outline'] =>
  outline.map(([, height], index) => [
    1 - (outline[index - 1]?.[0] ?? 0),
    height,
  ]);

/**
 * The lines of a text, measured from the first upper corner of the button of
 * its card. The button has the final size of the closed card while the card is
 * still growing or shrinking, and it moves and scales together with its text.
 */
const linesOf = (text: HTMLElement, button: HTMLElement): TextLine[] => {
  const range = document.createRange();
  range.selectNodeContents(text);
  const box = button.getBoundingClientRect();
  // A card is drawn smaller while it comes in and while another covers it.
  const scale = box.width / button.offsetWidth || 1;
  const rightToLeft = getComputedStyle(button).direction === 'rtl';
  // A line can consist of several boxes, for example of English in an Arabic
  // paragraph, whose full stop stands on the other side.
  const ends = new Map<number, number>();
  for (const line of range.getClientRects()) {
    const bottom = Math.round((line.bottom - box.top) / scale);
    const end = rightToLeft ? box.right - line.left : line.right - box.left;
    ends.set(bottom, Math.max(ends.get(bottom) ?? 0, end / scale));
  }
  return Array.from(ends, ([bottom, end]) => ({ end, bottom }));
};

/**
 * Publishes the height that the text of a closed card leaves for its drawing,
 * as `--art-fit` on the card, and keeps it up to date. The summary is set in
 * the width that leaves the most.
 */
export const publishArtworkFit = (
  text: HTMLElement,
  summary: HTMLElement,
  { outline, mirrors }: ArtworkPlacement,
) => {
  const card = text.closest<HTMLElement>('[data-template]');
  const button = text.closest<HTMLElement>('[data-card-text]');
  if (!card || !button || typeof ResizeObserver === 'undefined')
    return undefined;
  const publish = () => {
    // Without a layout there is nothing to measure.
    if (button.offsetWidth === 0) return;
    const size = { width: button.offsetWidth, height: button.offsetHeight };
    let best = { fit: 0, maxWidth: '' };
    let most = LINES;
    for (const part of SUMMARY_WIDTHS) {
      const maxWidth = part === 1 ? '' : `${part * size.width}px`;
      summary.style.maxWidth = maxWidth;
      const lines = linesOf(summary, button).length;
      if (part === 1) most = Math.max(most, lines);
      const isLow = best.fit < size.height * LEAST;
      if (lines > (isLow ? Math.max(most, LINES + 1) : most)) break;
      const fit = artworkFit(size, linesOf(text, button), outline);
      if (fit > best.fit) best = { fit, maxWidth };
    }
    summary.style.maxWidth = best.maxWidth;
    // The width of the summary is the same in every direction. Only the height of
    // a drawing that is not mirrored depends on it.
    const turns = !mirrors && getComputedStyle(button).direction === 'rtl';
    const fit = turns
      ? artworkFit(size, linesOf(text, button), turnedOutline(outline))
      : best.fit;
    card.style.setProperty('--art-fit', `${fit}px`);
  };
  const observer = new ResizeObserver(publish);
  observer.observe(text);
  observer.observe(button);
  // Another font has lines of another width in a box of the same size. The font
  // of another language is loaded only when its text is first shown.
  document.fonts.addEventListener('loadingdone', publish);
  return () => {
    document.fonts.removeEventListener('loadingdone', publish);
    observer.disconnect();
  };
};
