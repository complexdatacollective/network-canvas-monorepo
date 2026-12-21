import { describe, expect, it } from 'vitest';

import {
  PLAYER_CLICK_HEIGHT,
  PLAYER_START_BUTTON_SIZE,
  PLAYER_TOP_CONTROLS,
  videoClickAt,
} from '../videoClicks.ts';

type Box = Readonly<{
  top: number;
  bottom: number;
  left: number;
  right: number;
}>;

// Where each browser draws the controls of a video whose box is `file`, as
// measured in each.
const controlsEachBrowserDraws = (
  file: Box,
): Readonly<
  Record<
    'chromium' | 'safari' | 'safariBeforeItStarts' | 'firefox',
    readonly Box[]
  >
> => {
  const middle = {
    x: (file.left + file.right) / 2,
    y: (file.top + file.bottom) / 2,
  };
  const within = (box: Box): Box => ({
    top: Math.max(box.top, file.top),
    bottom: Math.min(box.bottom, file.bottom),
    left: Math.max(box.left, file.left),
    right: Math.min(box.right, file.right),
  });
  const drawn = (boxes: readonly Box[]) =>
    boxes
      .map(within)
      .filter((box) => box.bottom > box.top && box.right > box.left);
  return {
    chromium: drawn([{ ...file, top: file.bottom - 73 }]),
    safari: drawn([
      {
        top: file.bottom - 52,
        bottom: file.bottom - 6,
        left: file.left + 6,
        right: file.right - 6,
      },
      {
        top: file.top + 6,
        bottom: file.top + 52,
        left: file.left + 6,
        right: file.left + 52,
      },
      {
        top: file.top + 6,
        bottom: file.top + 52,
        left: file.right - 196,
        right: file.right - 6,
      },
    ]),
    safariBeforeItStarts: drawn([
      {
        top: middle.y - 30,
        bottom: middle.y + 30,
        left: middle.x - 30,
        right: middle.x + 30,
      },
    ]),
    firefox: drawn([
      { ...file, top: file.bottom - 40 },
      {
        top: middle.y - 24,
        bottom: middle.y + 24,
        left: middle.x - 24,
        right: middle.x + 24,
      },
      {
        top: middle.y - 20,
        bottom: middle.y + 20,
        left: file.right - 48,
        right: file.right,
      },
    ]),
  };
};

describe('a click on a video in a field that can be changed', () => {
  // A video 640 by 360 pixels.
  const video: Box = { top: 100, bottom: 460, left: 200, right: 840 };
  const middle = { x: 520, y: 280 };
  const half = PLAYER_START_BUTTON_SIZE / 2;
  // Safari's controls in the top corners, and its button in the middle.
  const corners = [
    video.left,
    video.left + PLAYER_TOP_CONTROLS.left - 1,
    video.right - PLAYER_TOP_CONTROLS.right,
    video.right - 1,
  ].flatMap((x) => [
    [x, video.top],
    [x, video.top + PLAYER_TOP_CONTROLS.tall - 1],
  ]);
  const startButton = [
    [middle.x, middle.y],
    [middle.x - half, middle.y - half],
    [middle.x + half - 1, middle.y + half - 1],
  ];

  it('is left to the player on the bar of controls along the bottom, which every browser draws there', () => {
    for (const started of [false, true]) {
      for (const x of [video.left + 4, middle.x, video.right - 4]) {
        expect(videoClickAt(video, x, video.bottom - 4, started)).toBe(
          'player',
        );
        expect(
          videoClickAt(video, x, video.bottom - PLAYER_CLICK_HEIGHT, started),
        ).toBe('player');
      }
    }
  });

  it('reaches the controls that Safari draws in the top corners of a video that has started, and not the picture there before', () => {
    for (const [x, y] of corners) {
      expect(videoClickAt(video, x!, y!, true), `${x}, ${y}`).toBe('controls');
      // Before the video has started, Safari draws the picture there, and a
      // click that reached the player would start it.
      expect(videoClickAt(video, x!, y!, false), `${x}, ${y}`).toBe('picture');
    }
  });

  it('reaches the button that Safari draws in the middle of a video that has not started, and not the picture there after', () => {
    for (const [x, y] of startButton) {
      expect(videoClickAt(video, x!, y!, false), `${x}, ${y}`).toBe('controls');
      // Once the video has started, Safari draws the picture there, and a
      // click that reached the player would stop it.
      expect(videoClickAt(video, x!, y!, true), `${x}, ${y}`).toBe('picture');
    }
  });

  it('is on the picture everywhere else', () => {
    for (const [x, y] of [
      // Between Safari's controls along the top, and under them.
      [video.left + PLAYER_TOP_CONTROLS.left, video.top + 29],
      [middle.x, video.top],
      [video.right - PLAYER_TOP_CONTROLS.right - 1, video.top + 29],
      [video.left + 29, video.top + PLAYER_TOP_CONTROLS.tall],
      [video.right - 29, video.top + PLAYER_TOP_CONTROLS.tall],
      [video.right - 29, middle.y],
      [middle.x + half, middle.y],
      [middle.x, middle.y - half - 1],
      [middle.x, video.bottom - PLAYER_CLICK_HEIGHT - 1],
    ] as const) {
      for (const started of [false, true]) {
        expect(videoClickAt(video, x, y, started), `${x}, ${y}`).toBe(
          'picture',
        );
      }
    }
  });

  it('covers every control that Safari draws, and leaves the picture to the click elsewhere, before and after the video starts', () => {
    // Every point of every control that Safari draws, at every size of
    // video, is left to the controls or the player; every point of the
    // picture inside the controls that it draws only in the other state is
    // the picture's.
    const misses: string[] = [];
    for (const [wide, tall] of [
      [240, 160],
      [400, 300],
      [640, 360],
      [960, 540],
    ] as const) {
      const file: Box = {
        top: 50,
        bottom: 50 + tall,
        left: 30,
        right: 30 + wide,
      };
      const drawn = controlsEachBrowserDraws(file);
      for (const started of [false, true]) {
        const controls = started ? drawn.safari : drawn.safariBeforeItStarts;
        const picture = started ? drawn.safariBeforeItStarts : drawn.safari;
        const isControl = (x: number, y: number) =>
          controls.some(
            (control) =>
              x >= control.left &&
              x < control.right &&
              y >= control.top &&
              y < control.bottom,
          );
        // Each pixel, whose top left corner the click lands on.
        for (const box of [...controls, ...picture]) {
          for (let x = box.left; x < box.right; x += 1) {
            for (let y = box.top; y < box.bottom; y += 1) {
              const landed = videoClickAt(file, x, y, started);
              const shouldReach = isControl(x, y);
              // Above the bottom of the bar of controls
              // (`PLAYER_CLICK_HEIGHT`), where Safari draws the picture in
              // this state, the click must not reach the player.
              const onPicture =
                !shouldReach && y < file.bottom - PLAYER_CLICK_HEIGHT;
              if (
                (shouldReach && landed === 'picture') ||
                (onPicture && landed !== 'picture')
              ) {
                misses.push(
                  `${wide}×${tall} ${started ? 'started' : 'not started'} at ${x - file.left}, ${y - file.top}: ${landed}`,
                );
              }
            }
          }
        }
      }
    }
    expect(misses.slice(0, 5)).toEqual([]);
  });
});
