import { describe, expect, it } from 'vitest';

import {
  assetBlockAudioRowVariants,
  assetBlockMediaVariants,
  assetBlockVideoStyle,
  videoRatioOf,
} from './assetBlockLayout';

/**
 * The classes the interview draws each block with, written out whole: a
 * change to a band, or to where a block sits, is a change to what a
 * participant sees, and has to be made on purpose.
 */
describe('assetBlockMediaVariants', () => {
  it.each([
    ['small', 'w-full object-contain max-h-48'],
    ['medium', 'w-full object-contain max-h-96'],
    ['large', 'w-full object-contain max-h-[60vh]'],
  ] as const)('holds a %s file to %s', (size, expected) => {
    expect(assetBlockMediaVariants({ size })).toBe(expected);
  });

  it('leaves a file with no size as tall as it is at the page’s width', () => {
    expect(assetBlockMediaVariants({})).toBe('w-full object-contain');
  });

  it('holds a picture being resized to the height it is dragged to', () => {
    expect(assetBlockMediaVariants({ dragged: true })).toBe(
      'w-full object-contain max-h-(--asset-block-dragged-height)',
    );
  });

  it('adds a caller’s own classes after its own', () => {
    expect(
      assetBlockMediaVariants({
        size: 'medium',
        className: 'rounded',
      }),
    ).toBe('w-full object-contain max-h-96 rounded');
  });
});

describe('assetBlockMediaVariants for a video', () => {
  const RATIO = 'var(--asset-block-ratio,16/9)';
  it.each([
    [
      'small',
      `object-contain max-w-full max-h-48 mx-auto block h-auto w-[min(100%,calc(var(--spacing)*48*${RATIO}))]`,
    ],
    [
      'medium',
      `object-contain max-w-full max-h-96 mx-auto block h-auto w-[min(100%,calc(var(--spacing)*96*${RATIO}))]`,
    ],
    [
      'large',
      `object-contain max-w-full max-h-[60vh] mx-auto block h-auto w-[min(100%,calc(60vh*${RATIO}))]`,
    ],
  ] as const)(
    'draws a %s video as large as an image, its element no larger than its picture: %s',
    (size, expected) => {
      expect(assetBlockMediaVariants({ kind: 'video', size })).toBe(expected);
    },
  );

  it('leaves a video with no size as wide as the page', () => {
    expect(assetBlockMediaVariants({ kind: 'video' })).toBe(
      'w-full object-contain max-w-full',
    );
  });

  it('draws a video being resized to the height it is dragged to', () => {
    expect(assetBlockMediaVariants({ kind: 'video', dragged: true })).toBe(
      `object-contain max-w-full max-h-(--asset-block-dragged-height) mx-auto block h-auto w-[min(100%,calc(var(--asset-block-dragged-height)*${RATIO}))]`,
    );
  });
});

describe('videoRatioOf', () => {
  const video = (width: number, height: number) =>
    Object.defineProperties(document.createElement('video'), {
      videoWidth: { value: width },
      videoHeight: { value: height },
    });

  it('is the width over the height of a video that has said how large it is', () => {
    expect(videoRatioOf(video(640, 360))).toBeCloseTo(16 / 9);
  });

  it('is unknown until then', () => {
    expect(videoRatioOf(video(0, 0))).toBeUndefined();
  });
});

describe('assetBlockVideoStyle', () => {
  it('gives a known ratio to the video', () => {
    expect(assetBlockVideoStyle(2)).toEqual({ '--asset-block-ratio': '2' });
  });

  it('gives nothing while the ratio is unknown', () => {
    expect(assetBlockVideoStyle(undefined)).toBeUndefined();
  });
});

describe('assetBlockAudioRowVariants', () => {
  it('centres a player on its line', () => {
    expect(assetBlockAudioRowVariants()).toBe('flex justify-center');
  });
});
