import {
  type ExtractedAsset,
  getAssetMimeType,
} from '@codaco/protocol-validation';

/** The largest file that is used as it is. */
const MAX_UNREDUCED_BYTES = 200_000;

/** Ample for the widest illustration that Architect shows, on any screen. */
const REDUCED_WIDTH = 960;

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('the image could not be read as a data URL'));
    });
    reader.addEventListener('error', () =>
      reject(reader.error ?? new Error('the image could not be read')),
    );
    reader.readAsDataURL(blob);
  });

async function reduced(blob: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(blob, {
    resizeWidth: REDUCED_WIDTH,
    resizeQuality: 'high',
  });
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('this browser has no 2D canvas');
    context.drawImage(bitmap, 0, 0);
    return await new Promise((resolve, reject) => {
      canvas.toBlob((encoded) => {
        if (encoded) resolve(encoded);
        else reject(new Error('the reduced image could not be encoded'));
      }, 'image/webp');
    });
  } finally {
    bitmap.close();
  }
}

/**
 * A stored image as a data URL for the background of an illustration.
 *
 * A background can be thousands of pixels wide and drawn on many stages at
 * once, so a large one is reduced to the size that an illustration needs.
 */
export async function backgroundImageDataUrl({
  id,
  name,
  data,
}: ExtractedAsset): Promise<string> {
  if (typeof data === 'string') {
    throw new Error(`the asset ${id} is not a stored file`);
  }
  // A browser displays an SVG data URL only if it names the SVG type, and a
  // stored file does not always have a type.
  const type = data.type || getAssetMimeType(name);
  const image = data.type === type ? data : new Blob([data], { type });
  return toDataUrl(
    type === 'image/svg+xml' || image.size <= MAX_UNREDUCED_BYTES
      ? image
      : await reduced(image),
  );
}
