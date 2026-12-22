import { describe, expect, it } from 'vitest';

import { edgeTabTopOf, tabColumnOf } from '../richText/blockFrames';

// A tab with two buttons is 72 pixels tall; the text it stands beside runs
// from 0 to 1000 pixels, and the block has no resize handle.
const TAB = 72;
const column = (
  given: Partial<Parameters<typeof tabColumnOf>[0]> &
    Pick<Parameters<typeof tabColumnOf>[0], 'frameTop' | 'frameBottom'>,
) =>
  tabColumnOf({
    containerTop: 0,
    containerBottom: 1000,
    handleTop: Infinity,
    tabHeight: TAB,
    ...given,
  });

describe('where a block’s tab stands', () => {
  it('runs the height of a tall block’s frame, for the tab to stick in as the page scrolls', () => {
    expect(column({ frameTop: 40, frameBottom: 640 })).toEqual({
      top: 40,
      height: 600,
    });
  });

  it('starts level with a short block’s frame, and runs past its bottom as far as the tab needs', () => {
    expect(column({ frameTop: 300, frameBottom: 330 })).toEqual({
      top: 300,
      height: TAB,
    });
  });

  it('moves up beside a short block that ends a branch, so that it stays inside the branch', () => {
    expect(
      column({
        frameTop: 300,
        frameBottom: 330,
        containerTop: 100,
        containerBottom: 340,
      }),
    ).toEqual({ top: 340 - TAB, height: TAB });
  });

  it('never moves above the top of the text it is in, where the text is shorter than the tab', () => {
    expect(
      column({
        frameTop: 10,
        frameBottom: 40,
        containerTop: 0,
        containerBottom: 50,
      }),
    ).toEqual({ top: 0, height: TAB });
  });

  it('stops short of a picture’s resize handle, which stands beside its bottom corner', () => {
    expect(column({ frameTop: 40, frameBottom: 640, handleTop: 620 })).toEqual({
      top: 40,
      height: 620 - 4 - 40,
    });
  });
});

describe('where a tab on the top edge of its block stands', () => {
  it('stands across the edge, no further above it than the space before the block', () => {
    expect(edgeTabTopOf({ boxTop: 300, editorTop: 0 })).toBe(284);
  });

  it('stays below the toolbar, for a block that is the first line of the text', () => {
    expect(edgeTabTopOf({ boxTop: 10, editorTop: 0 })).toBe(0);
    expect(edgeTabTopOf({ boxTop: 116, editorTop: 100 })).toBe(100);
  });
});
