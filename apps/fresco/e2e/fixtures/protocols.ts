import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import JSZip from 'jszip';

import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import {
  createProtocolObjectId,
  type CurrentProtocol,
} from '@codaco/protocol-validation';

const PROTOCOLS = new URL('../../../../packages/protocols/', import.meta.url);

/** An Information stage that shows its name. */
const informationStage = (label: string) => ({
  id: createProtocolObjectId(),
  type: 'Information' as const,
  label,
  content: { en: label },
});

/** A protocol with an Information stage for each name, and a finish stage. */
export function protocolWith(
  name: string,
  stageNames: readonly string[],
): CurrentProtocol {
  const protocol = createEmptyProtocol({ name });
  return {
    ...protocol,
    stages: [
      ...stageNames.map((label) => informationStage(label)),
      ...protocol.stages,
    ],
  };
}

type Files = Readonly<Record<string, Buffer | string>>;

/** A `.netcanvas` file, as a file input takes it. */
export async function netcanvas(
  fileName: string,
  document: unknown,
  files: Files = {},
) {
  const zip = new JSZip();
  zip.file('protocol.json', JSON.stringify(document));
  for (const [name, content] of Object.entries(files)) {
    zip.file(`assets/${name}`, content);
  }
  return {
    name: fileName,
    mimeType: 'application/octet-stream',
    buffer: await zip.generateAsync({ type: 'nodebuffer' }),
  };
}

/** The document and the files of a protocol in `packages/protocols`. */
export async function readProtocol(directory: string) {
  const root = new URL(`${directory}/`, PROTOCOLS);
  const document: unknown = JSON.parse(
    await readFile(new URL('protocol.json', root), 'utf8'),
  );
  const assets = new URL('assets/', root);
  const names = await readdir(fileURLToPath(assets)).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    },
  );
  const files = Object.fromEntries(
    await Promise.all(
      names.map(async (name) => [name, await readFile(new URL(name, assets))]),
    ),
  );
  return { document, files };
}
