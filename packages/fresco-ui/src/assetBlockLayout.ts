import type { AssetBlockSize } from '@codaco/protocol-validation';

import type { CSSVariablesStyle } from './utils/cssVariables';
import { cva } from './utils/cva';

/**
 * How a block of a page draws its file: the one place the interview, which
 * shows the page, and an editor, which shows the page as it will be shown,
 * both read it from, so the two cannot come to draw a block differently.
 *
 * Here rather than in either of them because this is the package both depend
 * on, and every app's Tailwind scan already reads its source.
 */

/**
 * The space a block of a page keeps from what is above and below it: none at
 * the start or the end of its container.
 */
export const assetBlockSpacingVariants = cva({
  base: 'not-first:mt-4 not-last:mb-4',
});

/**
 * The custom property that the height of a picture being resized is given in
 * (see `assetBlockMediaVariants`' `dragged`): set on an element that contains
 * the picture, in pixels.
 */
export const ASSET_BLOCK_DRAGGED_HEIGHT = '--asset-block-dragged-height';

/**
 * The custom property that a video's width over its height is given in (see
 * `assetBlockMediaVariants`' `kind: 'video'`): set on the video or on an
 * element that contains it, once the video has said how large it is
 * (`videoRatioOf`).
 */
export const ASSET_BLOCK_VIDEO_RATIO = '--asset-block-ratio';

/**
 * A video's width over its height, once it has loaded enough to say, for
 * `ASSET_BLOCK_VIDEO_RATIO`.
 */
export const videoRatioOf = (video: HTMLVideoElement): number | undefined =>
  video.videoWidth > 0 && video.videoHeight > 0
    ? video.videoWidth / video.videoHeight
    : undefined;

/**
 * The style that gives `ratio` (`videoRatioOf`) to a video, put on the video
 * or on an element that contains it; none while it is unknown.
 */
export const assetBlockVideoStyle = (
  ratio: number | undefined,
): CSSVariablesStyle | undefined =>
  ratio === undefined
    ? undefined
    : { [ASSET_BLOCK_VIDEO_RATIO]: String(ratio) };

/**
 * An image or video. Each size is a band the height is held to; without one
 * the file is as tall as it is at the page's full width.
 *
 * Held to a height, an image is drawn in the middle of a box as wide as the
 * page: every block is centred on its line, since markdown has no way to
 * place an image anywhere else. A video held to a height is drawn as large
 * as an image would be, but its element is exactly as large as its picture
 * and is centred on its line itself (`kind: 'video'`), since the browser
 * draws a player's controls across the whole element: an element wider than
 * its picture would have controls wider than the picture. Its width is the
 * band's height times the video's width over its height
 * (`ASSET_BLOCK_VIDEO_RATIO`, 16:9 until the video says), and never more
 * than the page's width, so that a video smaller than the band is drawn
 * larger, as an image is.
 *
 * `dragged` is for an editor, while the researcher drags a picture's resize
 * handle: the picture is held to the height in `ASSET_BLOCK_DRAGGED_HEIGHT`
 * in place of its size, so that it grows and shrinks with the pointer. The
 * interview never draws a picture that way.
 *
 * Apply it to the media element itself, in the interview and in an editor
 * alike, so that both draw a picture at each size to the same width. An
 * element that has to measure the
 * height a size holds a file to can read it back as its computed
 * `max-height`.
 */
export const assetBlockMediaVariants = cva({
  // As wide as the page, the picture drawn whole and centred inside it.
  base: 'w-full object-contain',
  variants: {
    kind: {
      image: '',
      // As large as its picture, and centred (see `compoundVariants`).
      video: 'max-w-full',
    },
    size: {
      small: 'max-h-48',
      medium: 'max-h-96',
      large: 'max-h-[60vh]',
    } satisfies Record<AssetBlockSize, string>,
    dragged: {
      true: 'max-h-(--asset-block-dragged-height)',
      false: '',
    },
  },
  compoundVariants: [
    // A video's width for each band: the band's height (the size's
    // `max-height`) times its width over its height.
    {
      kind: 'video',
      size: 'small',
      className:
        'mx-auto block h-auto w-[min(100%,calc(var(--spacing)*48*var(--asset-block-ratio,16/9)))]',
    },
    {
      kind: 'video',
      size: 'medium',
      className:
        'mx-auto block h-auto w-[min(100%,calc(var(--spacing)*96*var(--asset-block-ratio,16/9)))]',
    },
    {
      kind: 'video',
      size: 'large',
      className:
        'mx-auto block h-auto w-[min(100%,calc(60vh*var(--asset-block-ratio,16/9)))]',
    },
    // Last, so that it takes the place of the size's width.
    {
      kind: 'video',
      dragged: true,
      className:
        'mx-auto block h-auto w-[min(100%,calc(var(--asset-block-dragged-height)*var(--asset-block-ratio,16/9)))]',
    },
  ],
  defaultVariants: { kind: 'image' },
});

/**
 * The line an audio player sits in. A player is as wide as the browser draws
 * it, and is centred on its line, as every block is.
 */
export const assetBlockAudioRowVariants = cva({
  base: 'flex justify-center',
});
