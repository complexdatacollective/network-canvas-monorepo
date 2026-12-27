/** The types of resource that a file can be, each with its file extensions. */
const EXTENSIONS = {
  network: ['.csv', '.json'],
  image: ['.jpg', '.jpeg', '.gif', '.png', '.svg'],
  audio: ['.mp3', '.aiff', '.m4a'],
  video: ['.mov', '.mp4'],
  geojson: ['.geojson'],
} as const;

export type FileAssetType = keyof typeof EXTENSIONS;

const FILE_ASSET_TYPES = [
  'network',
  'image',
  'audio',
  'video',
  'geojson',
] as const satisfies readonly FileAssetType[];

/**
 * The extensions of the files that can be imported as a resource of `type`, or
 * as any resource.
 */
export const getAccepts = (type?: FileAssetType): string[] =>
  type === undefined
    ? Object.values(EXTENSIONS).flat()
    : Array.from(EXTENSIONS[type]);

/**
 * The type of resource that a file becomes, which its extension decides, or
 * `false` for a file that cannot be a resource.
 */
export const getSupportedAssetType = (
  filename: string,
): FileAssetType | false => {
  const extension = /(\.[A-Za-z0-9]+)$/.exec(filename)?.[1]?.toLowerCase();
  if (extension === undefined) return false;
  return (
    FILE_ASSET_TYPES.find((type) => getAccepts(type).includes(extension)) ??
    false
  );
};
