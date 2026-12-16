import { describe, expect, it } from 'vitest';

import { POPOVER_ARROW_PADDING } from '@codaco/fresco-ui/popoverArrow';

import {
  type Box,
  KEEP_OUT_CLEARANCE,
  type KeptOut,
  PLAYER_CONTROLS_HEIGHT,
  playerControlsIn,
  roomOverThePage,
  SETTINGS_MARGIN,
  SETTINGS_OFFSET,
  settingsKeptOn,
  settingsPlacement,
} from '../settingsPlacement.ts';

type Placement = ReturnType<typeof settingsPlacement>;
type Size = Readonly<{ wide: number; tall: number }>;

// Where they may stand in a window 1000 pixels tall and 1440 wide, its host's
// bars and the space kept clear of them left out.
const ROOM: Box = { top: 96, bottom: 910, left: 0, right: 1440 };
const SETTINGS: Size = { wide: 360, tall: 450 };

// A settings button 40 pixels square whose top is at `top`, its end at
// `end`: in a block's tab, at the end of the block's first line.
const BUTTON = 40;

// The popover keeps the middle of its arrow, 20 pixels wide, this far in
// from a corner of the settings, and moves them along to keep it so.
const ARROW_INSET = POPOVER_ARROW_PADDING + 10;
const buttonAt = (top: number, end = 900, direction = 'ltr'): Box =>
  direction === 'rtl'
    ? { top, bottom: top + BUTTON, left: end, right: end + BUTTON }
    : { top, bottom: top + BUTTON, left: end - BUTTON, right: end };

/**
 * Where the popover draws settings placed by `placement`: under or over the
 * button lined up with its end, beside it lined up with its top, each moved
 * along to stay inside the placement's room; cut short to the room where they
 * scroll (Base UI's `shift` and `size`, as the view asks for them).
 */
const drawnAt = (
  placement: Placement,
  button: Box,
  settings: Size,
  direction: 'ltr' | 'rtl' = 'ltr',
): Box => {
  const { room, side } = placement;
  const wide = Math.min(settings.wide, room.right - room.left);
  const clamp = (value: number, low: number, high: number) =>
    Math.max(low, Math.min(value, high));
  const across = (button.left + button.right) / 2;
  if (side === 'bottom' || side === 'top') {
    const end =
      direction === 'rtl'
        ? Math.min(button.left, across - ARROW_INSET) + wide
        : Math.max(button.right, across + ARROW_INSET);
    const left = clamp(end - wide, room.left, room.right - wide);
    const top =
      side === 'bottom'
        ? button.bottom + placement.offset
        : button.top - placement.offset - settings.tall;
    if (!placement.scrolls) {
      return { top, bottom: top + settings.tall, left, right: left + wide };
    }
    // Cut short to the room on their side of the button.
    return side === 'bottom'
      ? {
          top,
          bottom: Math.min(top + settings.tall, room.bottom),
          left,
          right: left + wide,
        }
      : {
          top: Math.max(top, room.top),
          bottom: button.top - placement.offset,
          left,
          right: left + wide,
        };
  }
  const onTheRight = (side === 'end') === (direction === 'ltr');
  const left = onTheRight
    ? button.right + SETTINGS_OFFSET
    : button.left - SETTINGS_OFFSET - wide;
  const middle = (button.top + button.bottom) / 2;
  // Cut short to the room where they scroll, and moved up or down into it.
  const tall = Math.min(settings.tall, room.bottom - room.top);
  const top = clamp(
    Math.min(button.top, middle - ARROW_INSET),
    room.top,
    room.bottom - tall,
  );
  return { top, bottom: top + tall, left, right: left + wide };
};

/** How far apart two boxes are: 0 where they touch or overlap. */
const distanceBetween = (one: Box, other: Box): number =>
  Math.hypot(
    Math.max(other.left - one.right, one.left - other.right, 0),
    Math.max(other.top - one.bottom, one.top - other.bottom, 0),
  );

const inside = (box: Box, room: Box) =>
  box.top >= room.top &&
  box.bottom <= room.bottom &&
  box.left >= room.left &&
  box.right <= room.right;

describe('where a block’s settings stand beside its settings button', () => {
  // The button whose settings just fit under it, and the one whose settings
  // just fit over it.
  const fitsUnder = ROOM.bottom - SETTINGS_OFFSET - SETTINGS.tall - BUTTON;
  const fitsOver = ROOM.top + SETTINGS_OFFSET + SETTINGS.tall;

  it('stand below the button where they fit there', () => {
    expect(settingsPlacement(buttonAt(fitsUnder), SETTINGS, ROOM)).toEqual({
      side: 'bottom',
      offset: SETTINGS_OFFSET,
      room: ROOM,
      scrolls: false,
    });
    // A pixel lower, they no longer do.
    expect(
      settingsPlacement(buttonAt(fitsUnder + 1), SETTINGS, ROOM).side,
    ).not.toBe('bottom');
  });

  it('stand above the button where they fit only there', () => {
    expect(settingsPlacement(buttonAt(fitsOver), SETTINGS, ROOM)).toEqual({
      side: 'top',
      offset: SETTINGS_OFFSET,
      room: ROOM,
      scrolls: false,
    });
    // A pixel higher, they fit on neither, and stand at the end of the line.
    expect(
      settingsPlacement(buttonAt(fitsOver - 1, 900), SETTINGS, ROOM).side,
    ).toBe('end');
  });

  it('stand at the end of the line, then at its start, where they fit neither below nor above', () => {
    const tall: Size = { wide: 360, tall: 700 };
    expect(settingsPlacement(buttonAt(300, 900), tall, ROOM)).toMatchObject({
      side: 'end',
      scrolls: false,
    });
    // At the right of the window, there is no room at the end.
    expect(
      settingsPlacement(buttonAt(300, ROOM.right - 10), tall, ROOM),
    ).toMatchObject({ side: 'start', scrolls: false });
    // In right-to-left text the end of the line is on the left.
    expect(
      settingsPlacement(buttonAt(300, 10, 'rtl'), tall, ROOM, [], 'rtl'),
    ).toMatchObject({ side: 'start', scrolls: false });
    expect(
      settingsPlacement(buttonAt(300, 900, 'rtl'), tall, ROOM, [], 'rtl'),
    ).toMatchObject({ side: 'end', scrolls: false });
  });

  it('measure the room from where it starts', () => {
    // Where the room starts a pixel lower, as it does below a banner, the
    // settings that just fitted over the button no longer do.
    expect(
      settingsPlacement(buttonAt(fitsOver), SETTINGS, {
        ...ROOM,
        top: ROOM.top + 1,
      }).side,
    ).not.toBe('top');
  });

  it('are cut short and scrolled within, where they fit on no side, on the side with more room', () => {
    const huge: Size = { wide: 1400, tall: 900 };
    // Below a button high in the room.
    expect(settingsPlacement(buttonAt(300), huge, ROOM)).toEqual({
      side: 'bottom',
      offset: SETTINGS_OFFSET,
      room: ROOM,
      scrolls: true,
    });
    // Above a button low in it, with no room under it at all.
    expect(
      settingsPlacement(buttonAt(ROOM.bottom - BUTTON), huge, ROOM),
    ).toEqual({
      side: 'top',
      offset: SETTINGS_OFFSET,
      room: ROOM,
      scrolls: true,
    });
  });
});

// A block's file, and what of it the settings never cover, as a view draws
// them: the button in its tab, 10 pixels in from the file's end and over its
// top; the corner that resizes a picture, 24 pixels square, its middle 3
// pixels out from the bottom corner on the side the picture grows towards;
// and the bar of controls along the bottom of a video.
const CORNER_SIZE = 24;
const CORNER_OUT = 3;

const blockAt = (
  file: Box,
  kind: 'picture' | 'video' | 'audio' | 'control',
  direction: 'ltr' | 'rtl' = 'ltr',
) => {
  const tabTop = file.top - 38;
  const button =
    direction === 'rtl'
      ? buttonAt(tabTop, file.left + 18, 'rtl')
      : buttonAt(tabTop, file.right - 18);
  const x =
    direction === 'rtl' ? file.left - CORNER_OUT : file.right + CORNER_OUT;
  const y = file.bottom + CORNER_OUT;
  const corner: Box = {
    top: y - CORNER_SIZE / 2,
    bottom: y + CORNER_SIZE / 2,
    left: x - CORNER_SIZE / 2,
    right: x + CORNER_SIZE / 2,
  };
  // A field's input control popup never covers the drawn control, which the
  // button that opens it covers exactly.
  if (kind === 'control') return { button: file, keepOut: [file] };
  const keepOut: KeptOut[] = [corner];
  if (kind === 'video') {
    keepOut.push({
      ...file,
      top: file.bottom - PLAYER_CONTROLS_HEIGHT,
      ownPlayer: true,
    });
  }
  if (kind === 'audio') keepOut.push({ ...file, ownPlayer: true });
  return { button, keepOut };
};

describe('a block’s settings and the parts of the block they never cover', () => {
  // A video 192 pixels tall whose bar of controls the settings would cover
  // under the button, in a window that leaves room beside the block.
  const file: Box = { top: 200, bottom: 392, left: 446, right: 1000 };

  it('skip a side where they would cover the bar of a video’s controls', () => {
    // A video lower on the page, with room for its settings under the
    // button and over it.
    const lower: Box = { top: 500, bottom: 692, left: 446, right: 1000 };
    const short: Size = { wide: 360, tall: 300 };
    const { button, keepOut } = blockAt(lower, 'video');
    // Without the bar to keep clear of, they stand below the button.
    expect(settingsPlacement(button, short, ROOM).side).toBe('bottom');
    // Below the button, they would cover the bar: they stand above it.
    const placement = settingsPlacement(button, short, ROOM, keepOut);
    expect(placement).toEqual({
      side: 'top',
      offset: SETTINGS_OFFSET,
      room: ROOM,
      scrolls: false,
    });
    const drawn = drawnAt(placement, button, short);
    for (const part of keepOut) {
      expect(distanceBetween(drawn, part)).toBeGreaterThanOrEqual(
        SETTINGS_OFFSET,
      );
    }
  });

  it('stop short of what they never cover, and scroll, where every side would cover it', () => {
    // The page no wider than the block, no room above the tab, and little
    // under the video: no side is clear of the corner and the controls. At
    // the start of the line the settings can move up to the top of the page,
    // so they are tallest there.
    const narrow: Box = { top: 150, bottom: 520, left: 440, right: 1010 };
    const { button, keepOut } = blockAt(file, 'video');
    const placement = settingsPlacement(button, SETTINGS, narrow, keepOut);
    expect(placement).toMatchObject({ side: 'start', scrolls: true });
    const controlsTop = file.bottom - PLAYER_CONTROLS_HEIGHT;
    expect(placement.room.top).toBe(narrow.top);
    expect(placement.room.bottom).toBe(controlsTop - KEEP_OUT_CLEARANCE);
    const drawn = drawnAt(placement, button, SETTINGS);
    for (const part of keepOut) {
      expect(distanceBetween(drawn, part)).toBeGreaterThanOrEqual(
        KEEP_OUT_CLEARANCE,
      );
    }
  });

  // Every place in the window, every block width and height, each kind of
  // file and each direction, and settings as wide as a block or much
  // narrower.
  it('never cover the corner, a player’s controls or the drawn input control, wherever the block is and whatever its size', () => {
    const misses: string[] = [];
    const pages: readonly Box[] = [
      { top: 72, bottom: 642, left: 0, right: 1280 },
      { top: 72, bottom: 642, left: 400, right: 880 },
    ];
    for (const settings of [
      { wide: 724, tall: 480 },
      { wide: 360, tall: 300 },
    ]) {
      for (const page of pages) {
        for (let wide = 200; wide <= 1200; wide += 100) {
          for (let tall = 60; tall <= 560; tall += 50) {
            for (let top = -tall; top <= 720; top += 15) {
              for (const kind of [
                'picture',
                'video',
                'audio',
                'control',
              ] as const) {
                for (const direction of ['ltr', 'rtl'] as const) {
                  const left = (page.left + page.right - wide) / 2;
                  const { button, keepOut } = blockAt(
                    { top, bottom: top + tall, left, right: left + wide },
                    kind,
                    direction,
                  );
                  const placement = settingsPlacement(
                    button,
                    settings,
                    page,
                    keepOut,
                    direction,
                  );
                  const drawn = drawnAt(placement, button, settings, direction);
                  const near = Math.min(
                    ...keepOut.map((part) => distanceBetween(drawn, part)),
                  );
                  const fits = placement.scrolls || inside(drawn, page);
                  if (near < SETTINGS_OFFSET - 0.01 || !fits) {
                    misses.push(
                      `${JSON.stringify({ settings, page, wide, tall, top, kind, direction })} → ${JSON.stringify(placement)}`,
                    );
                  }
                }
              }
            }
          }
        }
      }
    }
    expect(misses.slice(0, 5)).toEqual([]);
  });
});

// How far above the bottom of a video a press reaches Chromium's row of
// buttons (play, volume, full screen), which stands over its timeline:
// measured in Chromium, the tallest bar that a browser draws.
const CHROMIUM_CONTROLS_REACH = 73;

// The settings button of a block as its view draws it: a picture or a video
// has its tab inside its top end corner (8 pixels down, 14 in from the end),
// and an audio player beside its end (8 pixels out), level with its middle.
// The tab's border and padding are 4 pixels, its buttons 40 pixels square and
// 4 apart, and the settings button comes before the delete button.
const TAB_BUTTON = 40;

const tabButtonOf = (
  file: Box,
  kind: 'video' | 'audio',
  direction: 'ltr' | 'rtl',
): Box => {
  if (kind === 'audio') {
    const top = (file.top + file.bottom) / 2 - TAB_BUTTON / 2;
    const start = direction === 'rtl' ? file.left - 12 : file.right + 12;
    return direction === 'rtl'
      ? {
          top,
          bottom: top + TAB_BUTTON,
          left: start - TAB_BUTTON,
          right: start,
        }
      : {
          top,
          bottom: top + TAB_BUTTON,
          left: start,
          right: start + TAB_BUTTON,
        };
  }
  const top = file.top + 12;
  const end =
    direction === 'rtl'
      ? file.left + 18 + TAB_BUTTON + 4
      : file.right - 18 - TAB_BUTTON - 4;
  return direction === 'rtl'
    ? { top, bottom: top + TAB_BUTTON, left: end, right: end + TAB_BUTTON }
    : { top, bottom: top + TAB_BUTTON, left: end - TAB_BUTTON, right: end };
};

describe('a media player’s settings and its own controls', () => {
  // A video 384 pixels tall (medium) in a window 560 pixels tall, under an
  // app's bar and over its toolbar, with room beside it on neither side:
  // the settings fit on no side of their button, and are cut short.
  const room: Box = { top: 76, bottom: 472, left: 8, right: 1040 };
  const video: Box = { top: 100, bottom: 484, left: 179, right: 862 };
  const settings: Size = { wide: 532, tall: 640 };

  it('stop short of the whole of a video’s bar of controls, as tall as Chromium draws it, where they are cut short over the video', () => {
    const button = tabButtonOf(video, 'video', 'ltr');
    const controls: Box = {
      ...video,
      top: video.bottom - CHROMIUM_CONTROLS_REACH,
    };
    const keepOut = [
      { ...video, top: video.bottom - PLAYER_CONTROLS_HEIGHT, ownPlayer: true },
    ];
    const placement = settingsPlacement(button, settings, room, keepOut);
    expect(placement.scrolls).toBe(true);
    const drawn = drawnAt(placement, button, settings);
    expect(distanceBetween(drawn, controls)).toBeGreaterThanOrEqual(
      KEEP_OUT_CLEARANCE,
    );
  });

  // A video with its bar of controls and the corner that resizes it, as its
  // view draws them.
  const partsOf = (file: Box): KeptOut[] => [
    { ...file, top: file.bottom - PLAYER_CONTROLS_HEIGHT, ownPlayer: true },
    {
      top: file.bottom + CORNER_OUT - CORNER_SIZE / 2,
      bottom: file.bottom + CORNER_OUT + CORNER_SIZE / 2,
      left: file.right + CORNER_OUT - CORNER_SIZE / 2,
      right: file.right + CORNER_OUT + CORNER_SIZE / 2,
    },
  ];

  it('stand under the video, past its bar of controls and its corner, where they fit only there', () => {
    // A page little wider than the video, with no room over it: next to the
    // button the settings would cover the bar of controls, and they are too
    // wide to stand beside it.
    const page: Box = { top: 76, bottom: 900, left: 380, right: 930 };
    const file: Box = { top: 90, bottom: 474, left: 400, right: 862 };
    const short: Size = { wide: 532, tall: 300 };
    const button = tabButtonOf(file, 'video', 'ltr');
    const keepOut = partsOf(file);
    const placement = settingsPlacement(button, short, page, keepOut);
    const corner = keepOut[1]!;
    expect(placement).toEqual({
      side: 'bottom',
      offset: corner.bottom + SETTINGS_OFFSET - button.bottom,
      room: page,
      scrolls: false,
    });
    const drawn = drawnAt(placement, button, short);
    expect(drawn.top).toBe(corner.bottom + SETTINGS_OFFSET);
    // And they stay there as they grow.
    const kept = settingsKeptOn(
      'bottom',
      button,
      { ...short, tall: 2000 },
      page,
      keepOut,
      'ltr',
      undefined,
      placement.offset,
    );
    expect(kept).toEqual({ ...placement, scrolls: true });
  });

  it('stand under the video where that shows more of them than the strip between their button and its bar of controls', () => {
    // A video 150 pixels tall at the top of a page 1280 pixels wide and 560
    // tall: under the button, they would have 2 pixels before the bar, and
    // at the start of the line too little height for their arrow to point at
    // the button. Under the video, they stand clear of its bar (the corner
    // is beyond their end).
    const page: Box = { top: 165, bottom: 472, left: 8, right: 1272 };
    const file: Box = { top: 160, bottom: 310, left: 461, right: 1143 };
    const button = tabButtonOf(file, 'video', 'ltr');
    const keepOut = partsOf(file);
    const placement = settingsPlacement(button, settings, page, keepOut);
    expect(placement).toMatchObject({ side: 'bottom', scrolls: true });
    const drawn = drawnAt(placement, button, settings);
    expect(drawn.top).toBe(file.bottom + SETTINGS_OFFSET);
    expect(drawn.bottom).toBe(page.bottom);
  });

  // Every window from 1024×500 to 1440×1000 (less an app's bars), every
  // place on the page a video or an audio player can be scrolled to, a
  // video at every size, each direction, and settings that fit or that are
  // cut short: the settings never come within `SETTINGS_OFFSET` of the bar
  // of a video's controls (as tall as Chromium draws it), or of any of an
  // audio player.
  it('never cover a video’s bar of controls or an audio player, in any window, at any place, in either direction', () => {
    const misses: string[] = [];
    let checked = 0;
    for (const [windowWide, windowTall] of [
      [1024, 500],
      [1280, 560],
      [1280, 720],
      [1440, 640],
      [1440, 1000],
    ] as const) {
      // The page under a bar 68 pixels tall, over a toolbar 72 pixels tall,
      // in the window's middle, 8 pixels clear of each.
      const page: Box = {
        top: 68 + 8,
        bottom: windowTall - 72 - 8,
        left: 8,
        right: windowWide - 8,
      };
      const column = Math.min(896, windowWide - 96);
      const columnLeft = (windowWide - column) / 2;
      for (const settingsSize of [
        { wide: 532, tall: 640 },
        { wide: 532, tall: 300 },
      ]) {
        for (const [kind, fileTall] of [
          ['video', 192],
          ['video', 384],
          ['video', Math.round(windowTall * 0.6)],
          ['audio', 54],
        ] as const) {
          const fileWide =
            kind === 'audio'
              ? column - 96
              : Math.min(column, Math.round((fileTall * 16) / 9));
          const left = columnLeft + (column - fileWide) / 2;
          for (let top = -fileTall; top <= windowTall; top += 10) {
            for (const direction of ['ltr', 'rtl'] as const) {
              const file: Box = {
                top,
                bottom: top + fileTall,
                left,
                right: left + fileWide,
              };
              const button = tabButtonOf(file, kind, direction);
              // Only a button that can be seen in the page opens them.
              if (button.top < page.top || button.bottom > page.bottom) {
                continue;
              }
              const controls: Box =
                kind === 'video'
                  ? {
                      ...file,
                      top: Math.max(
                        file.top,
                        file.bottom - CHROMIUM_CONTROLS_REACH,
                      ),
                    }
                  : file;
              const keepOut: KeptOut[] = [
                kind === 'video'
                  ? {
                      ...file,
                      top: Math.max(
                        file.top,
                        file.bottom - PLAYER_CONTROLS_HEIGHT,
                      ),
                      ownPlayer: true,
                    }
                  : { ...file, ownPlayer: true },
              ];
              const placement = settingsPlacement(
                button,
                settingsSize,
                page,
                keepOut,
                direction,
              );
              const drawn = drawnAt(placement, button, settingsSize, direction);
              checked += 1;
              // Cut short to no height at all, they cover nothing.
              if (drawn.bottom - drawn.top <= 0) continue;
              if (distanceBetween(drawn, controls) < SETTINGS_OFFSET - 0.01) {
                misses.push(
                  `${JSON.stringify({ windowWide, windowTall, settingsSize, kind, fileTall, top, direction })} → ${JSON.stringify(placement)}`,
                );
              }
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
    expect(misses.slice(0, 5)).toEqual([]);
  });
});

describe('the media of other blocks', () => {
  // A window 1440 pixels wide and 1000 tall, less an app's bars, and a field
  // whose settings button is at the end of its line, with the video of the
  // next block under it. Next to the button, the settings fit on no side
  // clear of the video's bar of controls.
  const room: Box = { top: 76, bottom: 920, left: 8, right: 1432 };
  const video: Box = { top: 200, bottom: 400, left: 400, right: 1100 };
  const controls: KeptOut = {
    ...video,
    top: video.bottom - PLAYER_CONTROLS_HEIGHT,
  };
  const settings: Size = { wide: 532, tall: 420 };

  it('never take a block’s settings past the video of another block, away from their button', () => {
    const button: Box = { top: 125, bottom: 165, left: 1060, right: 1100 };
    const placement = settingsPlacement(button, settings, room, [controls]);
    // Under the other block's video, they would point at it.
    expect(placement.offset).toBe(SETTINGS_OFFSET);
    const drawn = drawnAt(placement, button, settings);
    expect(drawn.top).toBeLessThan(video.top);
    expect(distanceBetween(drawn, controls)).toBeGreaterThanOrEqual(
      KEEP_OUT_CLEARANCE,
    );
    // The settings of the video itself do stand under it.
    const own = settingsPlacement(button, settings, room, [
      { ...controls, ownPlayer: true },
    ]);
    expect(own).toEqual({
      side: 'bottom',
      offset: controls.bottom + SETTINGS_OFFSET - button.bottom,
      room,
      scrolls: false,
    });
  });

  it('never take a block’s settings over the audio player of another block, away from their button', () => {
    // A page whose start is too near the button for the settings, with
    // another block's audio player over the field.
    const narrow: Box = { ...room, left: 600, right: 1150 };
    const player: KeptOut = { top: 500, bottom: 554, left: 600, right: 1100 };
    const button: Box = { top: 831, bottom: 871, left: 1060, right: 1100 };
    const short: Size = { wide: 532, tall: 400 };
    const placement = settingsPlacement(button, short, narrow, [player]);
    expect(placement).toMatchObject({
      side: 'top',
      offset: SETTINGS_OFFSET,
      scrolls: true,
    });
    const drawn = drawnAt(placement, button, short);
    expect(drawn.top).toBe(player.bottom + KEEP_OUT_CLEARANCE);
    // Over the block's own player, they stand over it.
    expect(
      settingsPlacement(button, short, narrow, [
        { ...player, ownPlayer: true },
      ]),
    ).toEqual({
      side: 'top',
      offset: button.top - (player.top - SETTINGS_OFFSET),
      room: narrow,
      scrolls: false,
    });
  });
});

describe('a block’s settings as they change height', () => {
  it('stay on their side, grow away from the button and scroll within, rather than moving', () => {
    const button = buttonAt(400);
    const tall: Size = { wide: 360, tall: 2000 };
    for (const side of ['bottom', 'end', 'start'] as const) {
      const kept = settingsKeptOn(side, button, tall, ROOM, [], 'ltr', 300);
      expect(kept.side).toBe(side);
      expect(kept.scrolls).toBe(true);
      // Beside the button, the room starts at their top, which stays put.
      expect(kept.room.top).toBe(side === 'bottom' ? ROOM.top : 300);
      expect(kept.room.bottom).toBe(ROOM.bottom);
    }
    expect(settingsKeptOn('top', button, tall, ROOM)).toMatchObject({
      side: 'top',
      scrolls: true,
      room: ROOM,
    });
  });

  it('stop short of what they never cover below them', () => {
    const button = buttonAt(200);
    const corner: Box = { top: 600, bottom: 620, left: 860, right: 880 };
    const kept = settingsKeptOn('bottom', button, SETTINGS, ROOM, [corner]);
    expect(kept.room.bottom).toBe(corner.top - KEEP_OUT_CLEARANCE);
    expect(kept.scrolls).toBe(true);
  });
});

describe('an audio player’s settings and the player under its tab', () => {
  // An audio player, whose settings button stands in the block's tab, above
  // it: the settings never cover the player.
  const player: Box = { top: 300, bottom: 420, left: 400, right: 1100 };
  const settings: Size = { wide: 576, tall: 400 };
  const tabbed = (file: Box) => ({
    button: buttonAt(file.top - 38, file.right - 18),
    keepOut: [{ ...file, ownPlayer: true }],
  });

  it('stand under the player, pointing up at the button, where they fit there', () => {
    const { button, keepOut } = tabbed(player);
    // Without the player to keep clear of, they would cover it.
    const over = settingsPlacement(button, settings, ROOM);
    expect(over.side).toBe('bottom');
    expect(distanceBetween(drawnAt(over, button, settings), player)).toBe(0);
    const placement = settingsPlacement(button, settings, ROOM, keepOut);
    expect(placement).toEqual({
      side: 'bottom',
      offset: player.bottom + SETTINGS_OFFSET - button.bottom,
      room: ROOM,
      scrolls: false,
    });
    const drawn = drawnAt(placement, button, settings);
    expect(drawn.top).toBe(player.bottom + SETTINGS_OFFSET);
    expect(distanceBetween(drawn, player)).toBeGreaterThanOrEqual(
      SETTINGS_OFFSET,
    );
  });

  it('stand above the button where the player leaves no room under it', () => {
    const low: Box = { top: 560, bottom: 800, left: 400, right: 1100 };
    const { button, keepOut } = tabbed(low);
    const placement = settingsPlacement(button, settings, ROOM, keepOut);
    expect(placement).toMatchObject({ side: 'top', scrolls: false });
    expect(
      distanceBetween(drawnAt(placement, button, settings), low),
    ).toBeGreaterThanOrEqual(SETTINGS_OFFSET);
  });

  it('keep the same distance as they change height', () => {
    const { button, keepOut } = tabbed(player);
    const tall: Size = { wide: 576, tall: 2000 };
    const kept = settingsKeptOn('bottom', button, tall, ROOM, keepOut);
    expect(kept.offset).toBe(player.bottom + SETTINGS_OFFSET - button.bottom);
    expect(kept.scrolls).toBe(true);
  });

  // An audio player 54 pixels tall with its tab beside its end, level with
  // its middle, low in a page with no room at the end of the line: over the
  // button, the settings would come to the top of the player.
  const low: Box = { top: 700, bottom: 754, left: 400, right: 1000 };
  const narrow: Box = { ...ROOM, right: 1070 };

  it('stand over the player beside whose end their button is, where they fit there', () => {
    const button = tabButtonOf(low, 'audio', 'ltr');
    const placement = settingsPlacement(button, settings, narrow, [
      { ...low, ownPlayer: true },
    ]);
    expect(placement).toEqual({
      side: 'top',
      offset: button.top - (low.top - SETTINGS_OFFSET),
      room: narrow,
      scrolls: false,
    });
    const drawn = drawnAt(placement, button, settings);
    expect(drawn.bottom).toBe(low.top - SETTINGS_OFFSET);
  });

  it('end over the player beside whose end their button is, where they are cut short over it', () => {
    const button = tabButtonOf(low, 'audio', 'rtl');
    const tall: Size = { wide: 576, tall: 2000 };
    const placement = settingsPlacement(
      button,
      tall,
      { ...ROOM, left: button.left - 20 },
      [{ ...low, ownPlayer: true }],
      'rtl',
    );
    expect(placement).toMatchObject({ side: 'top', scrolls: true });
    const drawn = drawnAt(placement, button, tall, 'rtl');
    expect(drawn.bottom).toBe(low.top - SETTINGS_OFFSET);
  });
});

describe('settings that fit on no side', () => {
  // A tall video, its settings taller than any side of its button has room
  // for (the 27 November ruling: they may open on any side of the button).
  const video: Box = { top: 150, bottom: 640, left: 446, right: 1240 };
  const tall: Size = { wide: 620, tall: 770 };
  const room: Box = { top: 96, bottom: 840, left: 0, right: 1440 };

  it('stand on the side that shows the most of them', () => {
    const { button, keepOut } = blockAt(video, 'video');
    const placement = settingsPlacement(button, tall, room, keepOut);
    // Below the button they would have from its tab to the player's
    // controls; at the start of the line, from the top of the room.
    expect(placement).toMatchObject({ side: 'start', scrolls: true });
    const drawn = drawnAt(placement, button, tall);
    const controlsTop = video.bottom - PLAYER_CONTROLS_HEIGHT;
    expect(drawn.top).toBe(room.top);
    expect(drawn.bottom).toBe(controlsTop - KEEP_OUT_CLEARANCE);
    expect(drawn.bottom - drawn.top).toBeGreaterThan(
      controlsTop - KEEP_OUT_CLEARANCE - (button.bottom + SETTINGS_OFFSET),
    );
    for (const part of keepOut) {
      expect(distanceBetween(drawn, part)).toBeGreaterThanOrEqual(
        KEEP_OUT_CLEARANCE,
      );
    }
  });

  it('stay under or over the button where the start of the line is too narrow for them', () => {
    const { button, keepOut } = blockAt(video, 'video');
    const narrow: Box = { ...room, left: 600 };
    expect(settingsPlacement(button, tall, narrow, keepOut).side).toBe(
      'bottom',
    );
  });
});

describe('the room over the page of a stage editor', () => {
  // A page that scrolls in a box under a banner 95 pixels tall, as wide as
  // the window, with the host's bars over its top and bottom.
  const scroller = document.createElement('div');
  scroller.getBoundingClientRect = () =>
    new DOMRect(0, 95, window.innerWidth, window.innerHeight - 95);
  const probe = document.createElement('span');
  probe.style.marginTop = '40px';
  probe.style.marginBottom = '60px';
  document.body.append(probe);

  it('is what the box shows, clear of the host’s bars and of every edge', () => {
    expect(roomOverThePage(scroller, probe)).toEqual({
      top: 95 + 40 + SETTINGS_MARGIN,
      bottom: window.innerHeight - 60 - SETTINGS_MARGIN,
      left: SETTINGS_MARGIN,
      right: window.innerWidth - SETTINGS_MARGIN,
    });
  });

  it('is the window, clear of its edges, where the window itself scrolls', () => {
    expect(roomOverThePage(undefined, null)).toEqual({
      top: SETTINGS_MARGIN,
      bottom: window.innerHeight - SETTINGS_MARGIN,
      left: SETTINGS_MARGIN,
      right: window.innerWidth - SETTINGS_MARGIN,
    });
  });
});

describe('the media players that settings never cover', () => {
  // Draws `element` at `box`, as the browser would lay it out.
  const drawAt = (element: Element, box: Box) => {
    element.getBoundingClientRect = () =>
      DOMRect.fromRect({
        x: box.left,
        y: box.top,
        width: box.right - box.left,
        height: box.bottom - box.top,
      });
  };

  it('are the bar of each video’s controls and the whole of each audio player, in any block, each its own block’s player', () => {
    document.body.innerHTML = `
      <div data-asset-block=""><video></video><button data-testid="video-settings"></button></div>
      <div data-asset-block=""><audio></audio><button data-testid="audio-settings"></button></div>
      <div data-settings=""><video></video></div>
      <button data-testid="field-settings"></button>
    `;
    const [video, audio, preview] = document.querySelectorAll('video, audio');
    const buttonOf = (testId: string) =>
      document.querySelector(`[data-testid="${testId}"]`) ?? undefined;
    const videoBox: Box = { top: 100, bottom: 450, left: 446, right: 1000 };
    const audioBox: Box = { top: 470, bottom: 524, left: 446, right: 1000 };
    drawAt(video!, videoBox);
    drawAt(audio!, audioBox);
    // A player shown in the settings themselves is not in the text.
    drawAt(preview!, { top: 0, bottom: 100, left: 0, right: 100 });
    const videoControls = {
      ...videoBox,
      top: videoBox.bottom - PLAYER_CONTROLS_HEIGHT,
    };
    expect(playerControlsIn(document)).toEqual([
      { ...videoControls, ownPlayer: false },
      { ...audioBox, ownPlayer: false },
    ]);
    // Only the player in the block whose settings button it is is that
    // block's own player.
    expect(playerControlsIn(document, buttonOf('video-settings'))).toEqual([
      { ...videoControls, ownPlayer: true },
      { ...audioBox, ownPlayer: false },
    ]);
    expect(playerControlsIn(document, buttonOf('audio-settings'))).toEqual([
      { ...videoControls, ownPlayer: false },
      { ...audioBox, ownPlayer: true },
    ]);
    expect(playerControlsIn(document, buttonOf('field-settings'))).toEqual([
      { ...videoControls, ownPlayer: false },
      { ...audioBox, ownPlayer: false },
    ]);
  });

  it('keep an audio block’s settings off the controls of the video above it', () => {
    // The audio block's tab sits over the bottom of the video above it.
    const videoControls: Box = {
      top: 450 - PLAYER_CONTROLS_HEIGHT,
      bottom: 450,
      left: 446,
      right: 1000,
    };
    const audio: Box = { top: 470, bottom: 524, left: 446, right: 1000 };
    const { button, keepOut } = blockAt(audio, 'audio');
    const settings: Size = { wide: 628, tall: 271 };
    const placement = settingsPlacement(button, settings, ROOM, [
      ...keepOut,
      videoControls,
    ]);
    const drawn = drawnAt(placement, button, settings);
    expect(distanceBetween(drawn, videoControls)).toBeGreaterThanOrEqual(
      SETTINGS_OFFSET,
    );
    expect(distanceBetween(drawn, audio)).toBeGreaterThanOrEqual(
      SETTINGS_OFFSET,
    );
  });
});
