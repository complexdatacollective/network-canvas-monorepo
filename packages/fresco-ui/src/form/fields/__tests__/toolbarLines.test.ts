import { describe, expect, it } from 'vitest';

import {
  placeToolbarRules,
  type ToolbarLinePart,
} from '../richText/toolbarLines';

const rule: ToolbarLinePart = { kind: 'rule' };
const control = (width: number): ToolbarLinePart => ({
  kind: 'control',
  width,
});

describe('placeToolbarRules', () => {
  it('ends the line with the rule before the first control of all', () => {
    expect(placeToolbarRules([rule, control(40)], 400, 12)).toEqual([
      'lineEnd',
    ]);
  });

  it('draws a rule between two controls of a line', () => {
    expect(
      placeToolbarRules([rule, control(40), rule, control(40)], 400, 12),
    ).toEqual(['lineEnd', 'between']);
  });

  it('ends the line with a rule whose group would not fit after it', () => {
    // 40 + 12 + 40 is 92: the second group starts the next line.
    expect(
      placeToolbarRules([rule, control(40), rule, control(40)], 91, 12),
    ).toEqual(['lineEnd', 'lineEnd']);
    expect(
      placeToolbarRules([rule, control(40), rule, control(40)], 92, 12),
    ).toEqual(['lineEnd', 'between']);
  });

  it('counts a control that wraps inside a group as starting a line, with no space before it', () => {
    // The group's second control starts the second line; the rule after it
    // then fits on that line.
    expect(
      placeToolbarRules(
        [rule, control(40), control(40), rule, control(20)],
        60,
        12,
      ),
    ).toEqual(['lineEnd', 'lineEnd']);
    expect(
      placeToolbarRules(
        [rule, control(40), control(40), control(40), rule, control(20)],
        100,
        12,
      ),
    ).toEqual(['lineEnd', 'between']);
  });

  it('moves a group that does not fit whole at the end of a line to the next line', () => {
    // A group of three: its first control would fit after the rule on the
    // first line, but the group (90) fits only on a line of its own.
    expect(
      placeToolbarRules(
        [rule, control(50), rule, control(30), control(30), control(30)],
        100,
        12,
      ),
    ).toEqual(['lineEnd', 'lineEnd']);
    // The stage editor's toolbar at 1440: Undo to Emoji take 560 of 740, and
    // the insert group (Attribute 124, Logic 75, Logic block 119) begins the
    // next line rather than leaving Logic block alone there.
    expect(
      placeToolbarRules(
        [rule, control(560), rule, control(124), control(75), control(119)],
        740,
        12,
      ),
    ).toEqual(['lineEnd', 'lineEnd']);
  });

  it('keeps a group on the line where it fits whole after its rule', () => {
    expect(
      placeToolbarRules(
        [rule, control(50), rule, control(30), control(30), control(30)],
        152,
        12,
      ),
    ).toEqual(['lineEnd', 'between']);
  });

  it('wraps a group wider than the bar a control at a time, starting where its first control fits', () => {
    // The second group (150) is wider than the bar (100), so it starts after
    // the first group and wraps inside itself.
    expect(
      placeToolbarRules(
        [rule, control(40), rule, control(40), control(40), control(70)],
        100,
        12,
      ),
    ).toEqual(['lineEnd', 'between']);
  });
});
