import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import JSZip from 'jszip';

import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import {
  createProtocolObjectId,
  type CurrentProtocol,
  deterministicEntityTypeId,
  deterministicProtocolObjectId,
} from '@codaco/protocol-validation';

const PROTOCOLS = new URL('../../../../packages/protocols/', import.meta.url);

const NAMESPACE = '5f0c2b1e-8d47-4a63-9b1f-3e7a6c92d804';
const fixedId = deterministicProtocolObjectId(NAMESPACE);
const PERSON = deterministicEntityTypeId(NAMESPACE)('Person');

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

export const SMALL_STUDY = protocolWith('Small study', ['Welcome', 'Consent']);

/**
 * A protocol with a branch. "Your network" is skipped for a participant who
 * named nobody, and both paths join again at "Thank you". Its ids are fixed.
 */
export function branchingProtocol(name: string): CurrentProtocol {
  const protocol = createEmptyProtocol({ name });
  const stage = (label: string) => ({
    ...informationStage(label),
    id: fixedId(label),
  });
  return {
    ...protocol,
    codebook: {
      ...protocol.codebook,
      node: {
        [PERSON]: {
          name: 'Person',
          label: { en: 'Person' },
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: {},
        },
      },
    },
    stages: [
      stage('Welcome'),
      {
        ...stage('Your network'),
        skipLogic: {
          action: 'SKIP',
          filter: {
            rules: [
              {
                type: 'node',
                id: fixedId('nobody'),
                options: { type: PERSON, operator: 'NOT_EXISTS' },
              },
            ],
          },
        },
      },
      stage('Thank you'),
      ...protocol.stages.map((finish) => ({
        ...finish,
        id: fixedId('finish'),
      })),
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
