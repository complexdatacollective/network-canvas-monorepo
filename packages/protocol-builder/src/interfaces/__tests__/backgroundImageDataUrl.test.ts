import { afterEach, describe, expect, it, vi } from 'vitest';

import { backgroundImageDataUrl } from '../backgroundImageDataUrl.ts';

const LARGE = 'x'.repeat(200_001);

const stored = (contents: string, type = '') => new Blob([contents], { type });

const canvasContext = Object.getOwnPropertyDescriptor(
  HTMLCanvasElement.prototype,
  'getContext',
) ?? { configurable: true };

/** Stands in for the image decoding and the canvas that jsdom does not have. */
const stubImageDecoding = () => {
  const close = vi.fn();
  const drawImage = vi.fn();
  const bitmap = { width: 960, height: 480, close };
  const createImageBitmap = vi.fn(async () => bitmap);
  vi.stubGlobal('createImageBitmap', createImageBitmap);

  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    ...canvasContext,
    value: () => ({ drawImage }),
  });
  const encodedSizes: [number, number][] = [];
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
    this: HTMLCanvasElement,
    done,
    type,
  ) {
    encodedSizes.push([this.width, this.height]);
    done(new Blob(['reduced'], { type }));
  });

  return { bitmap, close, createImageBitmap, drawImage, encodedSizes };
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Object.defineProperty(
    HTMLCanvasElement.prototype,
    'getContext',
    canvasContext,
  );
});

describe('backgroundImageDataUrl', () => {
  it('uses a small file as it is', async () => {
    await expect(
      backgroundImageDataUrl(stored('map', 'image/png'), 'map.png'),
    ).resolves.toBe(`data:image/png;base64,${btoa('map')}`);
  });

  it('names the type of an SVG that was stored without one, whatever its size', async () => {
    const { createImageBitmap } = stubImageDecoding();

    const url = await backgroundImageDataUrl(stored(LARGE), 'map.svg');

    expect(url).toBe(`data:image/svg+xml;base64,${btoa(LARGE)}`);
    expect(createImageBitmap).not.toHaveBeenCalled();
  });

  it('reduces a large image', async () => {
    const { bitmap, close, createImageBitmap, drawImage, encodedSizes } =
      stubImageDecoding();
    const image = stored(LARGE, 'image/png');

    const url = await backgroundImageDataUrl(image, 'map.png');

    expect(url).toBe(`data:image/webp;base64,${btoa('reduced')}`);
    expect(createImageBitmap).toHaveBeenCalledWith(image, {
      resizeWidth: 960,
      resizeQuality: 'high',
    });
    expect(encodedSizes).toEqual([[960, 480]]);
    expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0);
    expect(close).toHaveBeenCalledOnce();
  });
});
