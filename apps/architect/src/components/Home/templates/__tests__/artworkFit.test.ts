import { describe, expect, it } from 'vitest';

import { BUNDLED_TEMPLATES } from '~/templates';

import { artworkFit, turnedOutline } from '../artworkFit';
import { templateDetails } from '../templateDetails';

const card = { width: 600, height: 300 };

/** Whether a drawing of a height reaches a line of text. */
const touches = (
  height: number,
  line: { end: number; bottom: number },
  [wide, high]: readonly [number, number],
) =>
  card.height - height * high < line.bottom &&
  card.width - ((height * 600) / 510) * wide < line.end;

describe('artworkFit', () => {
  it('keeps a drawing below text that is as wide as the card', () => {
    expect(
      artworkFit(card, [{ end: 580, bottom: 193 }], [[1, 0.5]]),
    ).toBeCloseTo((300 - 193 - 7) / 0.5);
  });

  it('lets a high piece at the edge rise beside a short last line', () => {
    const outline = [[0.2, 1] as const, [1, 0.4] as const];
    const long = { end: 580, bottom: 150 };
    const short = { end: 300, bottom: 200 };
    const withShortLine = artworkFit(card, [long, short], outline);
    const withLongLine = artworkFit(
      card,
      [long, { ...short, end: 580 }],
      outline,
    );
    expect(withShortLine).toBeGreaterThan(withLongLine);
  });

  it('is the largest height at which no step touches a line', () => {
    const lines = [
      { end: 560, bottom: 60 },
      { end: 480, bottom: 120 },
      { end: 260, bottom: 180 },
    ];
    let drawings = 0;
    for (const { id } of BUNDLED_TEMPLATES) {
      const outline = templateDetails[id]?.artwork.outline ?? [];
      expect(outline.length, id).toBeGreaterThan(0);
      const fit = artworkFit(card, lines, outline);
      const touching = (height: number) =>
        lines.some((line) =>
          outline.some((step) => touches(height, line, step)),
        );
      expect(touching(fit), id).toBe(false);
      // The gap that is kept is part of what is left.
      expect(touching(fit * 1.5), id).toBe(true);
      drawings += 1;
    }
    expect(drawings).toBe(9);
  });
});

describe('turnedOutline', () => {
  it('counts the steps from the other side of the drawing', () => {
    // The last 40% is 0.7 high, and the 50% before it 0.3.
    expect(
      turnedOutline([
        [0.4, 0.7],
        [0.9, 0.3],
      ]),
    ).toEqual([
      [1, 0.7],
      [0.6, 0.3],
    ]);
  });
});
