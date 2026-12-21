// A schema 8 protocol, with the files that a host may or may not have, for
// the tests that a migration needs every file that the protocol's resources
// list (missing-file-migration.test.ts, and Architect in REDCap's
// architect/src/openFile.test.ts).
import { strToU8, zipSync } from 'fflate';

// The Information stage shows the image `photo`; no stage uses the video
// `clip`.
export const schema8 = {
  name: 'Welcome study',
  schemaVersion: 8,
  codebook: {},
  assetManifest: {
    photo: { id: 'photo', type: 'image', name: 'Photo', source: 'photo.png' },
    clip: { id: 'clip', type: 'video', name: 'Clip', source: 'clip.mp4' },
  },
  stages: [
    {
      id: 'welcome',
      type: 'Information',
      label: 'Welcome',
      title: 'Welcome',
      items: [{ id: 'item', type: 'asset', content: 'photo' }],
    },
  ],
};

export type FileId = 'photo' | 'clip';

const SOURCES: Record<FileId, string> = {
  photo: 'photo.png',
  clip: 'clip.mp4',
};

/** A .netcanvas file of `schema8` that contains the files `present`. */
export const netcanvas = (present: readonly FileId[]) =>
  zipSync({
    'protocol.json': strToU8(JSON.stringify(schema8)),
    ...Object.fromEntries(
      present.map((id) => [`assets/${SOURCES[id]}`, strToU8('content')]),
    ),
  });

/** Addresses on REDCap's server of the files `present`, by resource id. */
export const links = (present: readonly FileId[]) =>
  Object.fromEntries(
    present.map((id) => [
      id,
      {
        hash: id,
        size: 7,
        type: 'application/octet-stream',
        url: `https://redcap.test/${id}`,
      },
    ]),
  );

/** The refusal of a protocol without the file that its stage uses. */
export const stageRefusal = {
  name: 'MigrationResourceError',
  problem: {
    kind: 'missing',
    file: 'Photo',
    place: { kind: 'stage', stage: 'Welcome' },
  },
};

/** The refusal of a protocol without the file that only its resources list. */
export const resourcesRefusal = {
  name: 'MigrationResourceError',
  problem: { kind: 'missing', file: 'Clip', place: { kind: 'resources' } },
};
