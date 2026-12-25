import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import {
  type CurrentProtocol,
  CurrentProtocolSchema,
  type StageType,
} from '@codaco/protocol-validation';
import catalogue from '@codaco/protocols/manifest.json';

type Load = () => Promise<{ default: unknown }>;

// One import for each document, so that a bundler can see which files it needs.
const documents: Readonly<Record<string, Load>> = {
  'sample': () => import('@codaco/protocols/sample'),
  'behavioural-influence-networks': () =>
    import('@codaco/protocols/templates/behavioural-influence-networks'),
  'care-support-networks': () =>
    import('@codaco/protocols/templates/care-support-networks'),
  'eco-genetic-relationship-maps': () =>
    import('@codaco/protocols/templates/eco-genetic-relationship-maps'),
  'ipv-help-seeking-networks': () =>
    import('@codaco/protocols/templates/ipv-help-seeking-networks'),
  'life-transition-networks': () =>
    import('@codaco/protocols/templates/life-transition-networks'),
  'mental-health-networks': () =>
    import('@codaco/protocols/templates/mental-health-networks'),
  'sexual-injection-risk-networks': () =>
    import('@codaco/protocols/templates/sexual-injection-risk-networks'),
  'social-connection-isolation': () =>
    import('@codaco/protocols/templates/social-connection-isolation'),
  'transnational-networks': () =>
    import('@codaco/protocols/templates/transnational-networks'),
};

/** The sample protocol comes last, after the templates for research. */
const entries = catalogue.protocols
  .filter(({ kind }) => kind === 'template' || kind === 'sample')
  .toSorted(
    (a, b) => Number(a.kind === 'sample') - Number(b.kind === 'sample'),
  );

const loadDocument = async (id: string): Promise<CurrentProtocol> => {
  const load = documents[id];
  if (!load) throw new Error(`The template ${id} has no document`);
  return CurrentProtocolSchema.parse((await load()).default);
};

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

const describeTemplate = async ({
  id,
  kind,
  name,
  description,
}: (typeof entries)[number]): Promise<Template> => {
  const { localization, codebook, stages, assetManifest } =
    await loadDocument(id);
  return {
    id,
    kind: kind === 'sample' ? 'sample' : 'template',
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
    hasFiles: Object.values(assetManifest ?? {}).some(
      ({ type }) => type !== 'apikey',
    ),
  };
};

let described: Promise<Template[]> | undefined;

/** The protocols that a new protocol can start from. */
export const listTemplates = (): Promise<Template[]> =>
  (described ??= Promise.all(entries.map(describeTemplate)).catch(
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
  const entry = entries.find(({ id }) => id === templateId);
  if (!entry) return null;
  const document = await loadDocument(entry.id);
  const files = Object.entries(document.assetManifest ?? {}).flatMap(
    ([assetId, resource]) =>
      resource.type === 'apikey'
        ? []
        : {
            assetId,
            name: resource.source,
            read: async () =>
              new Uint8Array(
                await readFile(
                  join(templateFolder, entry.assetDir, resource.source),
                ),
              ),
          },
  );
  return { document, files };
}
