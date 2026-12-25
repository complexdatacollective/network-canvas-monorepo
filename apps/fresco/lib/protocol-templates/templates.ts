import 'server-only';
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

import {
  type CurrentProtocol,
  CurrentProtocolSchema,
  type StageType,
} from '@codaco/protocol-validation';
import { catalogue, type CatalogueEntry } from '@codaco/protocols/catalogue';

const loadDocument = async ({ load }: CatalogueEntry) =>
  CurrentProtocolSchema.parse(await load());

export type Template = Readonly<{
  id: string;
  kind: 'template' | 'sample';
  name: string;
  description: string;
  locales: readonly string[];
  nodeTypes: readonly string[];
  edgeTypes: readonly string[];
  stages: readonly Readonly<{
    id: string;
    label: string;
    type: StageType;
    hasSkipLogic: boolean;
  }>[];
  /** A protocol with files needs file storage. */
  hasFiles: boolean;
}>;

const namesOf = (types: Readonly<Record<string, { name: string }>> = {}) =>
  Object.values(types).map(({ name }) => name);

const describeTemplate = async (entry: CatalogueEntry): Promise<Template> => {
  const { id, kind, name, description, files } = entry;
  const { localization, codebook, stages } = await loadDocument(entry);
  return {
    id,
    kind,
    name,
    description,
    locales: localization.locales,
    nodeTypes: namesOf(codebook.node),
    edgeTypes: namesOf(codebook.edge),
    stages: stages.map((stage) => ({
      id: stage.id,
      label: stage.label,
      type: stage.type,
      hasSkipLogic: 'skipLogic' in stage && stage.skipLogic !== undefined,
    })),
    hasFiles: files.length > 0,
  };
};

let described: Promise<Template[]> | undefined;

/** The protocols that a new protocol can start from. The sample comes last. */
export const listTemplates = (): Promise<Template[]> =>
  (described ??= Promise.all(catalogue.map(describeTemplate)).catch(
    (error: unknown) => {
      described = undefined;
      throw error;
    },
  ));

/** The files of a template, which `outputFileTracingIncludes` deploys. */
const templateFolder = join(
  /* turbopackIgnore: true */ process.cwd(),
  'node_modules/@codaco/protocols',
);

export type TemplateFile = Readonly<{
  assetId: string;
  name: string;
  read: () => Promise<Uint8Array<ArrayBuffer>>;
}>;

/** A template and its files, or null when there is no template with this id. */
export async function readTemplate(
  templateId: string,
): Promise<{ document: CurrentProtocol; files: TemplateFile[] } | null> {
  const entry = catalogue.find(({ id }) => id === templateId);
  if (!entry) return null;
  return {
    document: await loadDocument(entry),
    files: entry.files.map(({ assetId, path }) => ({
      assetId,
      name: basename(path),
      read: async () =>
        new Uint8Array(await readFile(join(templateFolder, path))),
    })),
  };
}
