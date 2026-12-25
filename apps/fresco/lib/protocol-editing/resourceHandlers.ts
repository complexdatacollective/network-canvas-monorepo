import { Effect, Redacted, Schema } from 'effect';

import {
  type ResourceDescriptor,
  ResourceKindSchema,
} from '@codaco/protocol-builder-core/contract/schemas';
import { ASSETS_SECTION } from '@codaco/protocol-builder-core/sections/protocol-sections';
import {
  dataFileKindOf,
  readDataFileColumns,
  readRosterCsv,
} from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';
import { type Draft, readDraft } from '~/lib/protocol-draft/draftStore';
import {
  discardStaged,
  type Edit,
  listStaged,
  type StagedResource,
  stageKey,
  stageUpload,
} from '~/lib/protocol-draft/stagedResources';
import { callingPerson, ownLease } from '~/lib/protocol-editing/draftWrites';
import { failed } from '~/lib/protocol-editing/resourceFailure';
import { runOnServer } from '~/lib/protocol-editing/runOnServer';
import { versionIdIn } from '~/lib/protocol-editing/versionProtocolId';
import { StoredManifestSchema } from '~/lib/protocol/storedManifest';
import { readVersionDocument } from '~/lib/protocol/versionDocument';
import { findStoredFile } from '~/lib/storage/readStoredFile';

/** The draft or the published version that some resources belong to. */
type ResourceOwner = Pick<Draft, 'lineageId' | 'sections' | 'assets'>;

/** What a request about resources is about, or null when it does not exist. */
export async function readResourceOwner(
  protocolId: string,
): Promise<ResourceOwner | null> {
  const versionId = versionIdIn(protocolId);
  if (versionId === null) return readDraft(protocolId);
  const version = await readVersionDocument(versionId);
  if (version.status !== 'ok') return null;
  return {
    lineageId: protocolId,
    sections: {
      [ASSETS_SECTION]: {
        document: StoredManifestSchema.parse(
          version.document.assetManifest ?? {},
        ),
        sequence: '0',
      },
    },
    assets: version.assets,
  };
}

/** A resource, with where its file is. An API key has no file. */
type Described = Readonly<{
  descriptor: ResourceDescriptor;
  file: Readonly<{ key: string; url: string }> | null;
}>;

const isKind = Schema.is(ResourceKindSchema);

function describe(
  id: string,
  status: ResourceDescriptor['status'],
  entry: Readonly<Record<string, unknown>>,
  stored:
    | Readonly<{
        key: string | null;
        url: string | null;
        size: number | null;
        contentType?: string | null;
      }>
    | undefined,
): Described[] {
  const { type, name, source } = entry;
  if (!isKind(type) || typeof name !== 'string') return [];
  const file =
    type !== 'apikey' && stored?.key && stored.url
      ? { key: stored.key, url: stored.url }
      : null;
  return [
    {
      file,
      descriptor: {
        id,
        kind: type,
        name: Redacted.make(name),
        status,
        ...(typeof source === 'string'
          ? { source: Redacted.make(source) }
          : {}),
        ...(file && typeof stored?.size === 'number'
          ? { byteLength: stored.size }
          : {}),
        ...(stored?.contentType ? { contentType: stored.contentType } : {}),
      },
    },
  ];
}

const describeStaged = (resource: StagedResource): Described[] =>
  describe(resource.id, 'staged', resource, resource);

function committedIn(draft: ResourceOwner): Described[] {
  const assets = new Map(draft.assets.map((asset) => [asset.assetId, asset]));
  return Object.entries(draft.sections[ASSETS_SECTION]?.document ?? {}).flatMap(
    ([id, entry]) =>
      isRecord(entry) ? describe(id, 'committed', entry, assets.get(id)) : [],
  );
}

const editOf = Effect.fnUntraced(function* (lineageId: string, editId: string) {
  const { userId, tabId } = yield* callingPerson;
  const edit: Edit = { lineageId, editId, userId, tabId };
  return edit;
});

/** The resources of the draft, and those that this dialog has staged. */
const resourcesFor = Effect.fnUntraced(function* (
  draft: ResourceOwner,
  editId: string | undefined,
) {
  const committed = committedIn(draft);
  if (editId === undefined) return committed;
  const edit = yield* editOf(draft.lineageId, editId);
  const staged = yield* runOnServer(() => listStaged(edit));
  return [...committed, ...staged.flatMap(describeStaged)];
});

export const listResources = Effect.fnUntraced(function* (
  draft: ResourceOwner,
  input: Readonly<{
    editId?: string;
    kinds?: readonly ResourceDescriptor['kind'][];
    status?: ResourceDescriptor['status'];
  }>,
) {
  const resources = (yield* resourcesFor(draft, input.editId))
    .map(({ descriptor }) => descriptor)
    .filter(
      ({ kind, status }) =>
        (input.kinds?.includes(kind) ?? true) &&
        (input.status === undefined || status === input.status),
    );
  return { status: 'ok' as const, data: { resources } };
});

const stagedAnswer = (resource: StagedResource) => {
  const [described] = describeStaged(resource);
  return described
    ? {
        status: 'ok' as const,
        data: { descriptor: described.descriptor },
      }
    : failed('notFound', resource.id);
};

type StageInput = Readonly<{
  protocolId: string;
  editId: string;
  requestId: string;
}>;

/** Stages something for the person who has the lease, and for nobody else. */
const stage = Effect.fnUntraced(function* <A>(
  { protocolId, editId, requestId }: StageInput,
  make: (request: Edit & { requestId: string }) => Promise<A>,
) {
  if (!(yield* ownLease(protocolId))) return failed('readOnly');
  const edit = yield* editOf(protocolId, editId);
  return {
    status: 'made' as const,
    made: yield* runOnServer(() => make({ ...edit, requestId })),
  };
});

export const stageApiKey = Effect.fnUntraced(function* (
  input: StageInput,
  key: Readonly<{ name: Redacted.Redacted; value: Redacted.Redacted }>,
) {
  const outcome = yield* stage(input, (request) =>
    stageKey({
      ...request,
      name: Redacted.value(key.name),
      value: Redacted.value(key.value),
    }),
  );
  return outcome.status === 'made' ? stagedAnswer(outcome.made) : outcome;
});

const UPLOAD_FAILURES = {
  notUploaded: 'notFound',
  empty: 'emptyFile',
  unavailable: 'unreachable',
} as const;

export const stageUploadedFile = Effect.fnUntraced(function* (
  input: StageInput &
    Readonly<{
      key: string;
      contentKind: Exclude<ResourceDescriptor['kind'], 'apikey'>;
      name: Redacted.Redacted;
      source: Redacted.Redacted;
      contentType: string;
    }>,
) {
  const outcome = yield* stage(input, (request) =>
    stageUpload({
      ...request,
      key: input.key,
      type: input.contentKind,
      name: Redacted.value(input.name),
      source: Redacted.value(input.source),
      contentType: input.contentType,
    }),
  );
  if (outcome.status !== 'made') return outcome;
  const { made } = outcome;
  return made.status === 'staged'
    ? stagedAnswer(made.resource)
    : failed(UPLOAD_FAILURES[made.status]);
});

export const discardResources = Effect.fnUntraced(function* (
  input: Readonly<{ protocolId: string; editId: string; resourceId?: string }>,
) {
  const { protocolId, editId, resourceId } = input;
  const edit = yield* editOf(protocolId, editId);
  const discarded = yield* runOnServer(() => discardStaged(edit, resourceId));
  return resourceId !== undefined && discarded === 0
    ? failed('notFound', resourceId)
    : { status: 'ok' as const };
});

async function readRoster(source: string, content: string) {
  const kind = dataFileKindOf(source);
  if (kind === undefined) return null;
  try {
    const columns = await readDataFileColumns({ content, kind });
    const counts =
      kind === 'csv'
        ? await countCsvRows(content)
        : countNetwork(JSON.parse(content));
    if (!counts) return null;
    return { columns, counts };
  } catch {
    return null;
  }
}

/** `null` when a row has more or fewer values than the header has columns. */
async function countCsvRows(content: string) {
  const { columns, rows } = await readRosterCsv(content);
  return rows.every(({ cells }) => cells === columns.length)
    ? { nodes: rows.length, edges: 0 }
    : null;
}

function countNetwork(network: unknown) {
  if (!isRecord(network)) return null;
  const { nodes, edges } = network;
  return {
    nodes: Array.isArray(nodes) ? nodes.length : 0,
    edges: Array.isArray(edges) ? edges.length : 0,
  };
}

/** The names of the properties of a map layer, or `null` for another file. */
function readLayerProperties(content: string): string[] | null {
  let layer: unknown;
  try {
    layer = JSON.parse(content);
  } catch {
    return null;
  }
  if (!isRecord(layer) || !Array.isArray(layer.features)) return null;
  const names = layer.features.flatMap((feature: unknown) =>
    isRecord(feature) && isRecord(feature.properties)
      ? Object.keys(feature.properties)
      : [],
  );
  return [...new Set(names)];
}

type ResourceInput = Readonly<{ editId?: string; resourceId: string }>;

const findResource = Effect.fnUntraced(function* (
  draft: ResourceOwner,
  { editId, resourceId }: ResourceInput,
) {
  const resources = yield* resourcesFor(draft, editId);
  return resources.find(({ descriptor }) => descriptor.id === resourceId);
});

/** Describes a resource. It leaves out the value of an API key on purpose. */
export const inspectResource = Effect.fnUntraced(function* (
  draft: ResourceOwner,
  input: ResourceInput,
) {
  const { resourceId } = input;
  const resource = yield* findResource(draft, input);
  if (!resource) return failed('notFound', resourceId);
  const { descriptor, file } = resource;
  if (descriptor.kind !== 'network' && descriptor.kind !== 'geojson') {
    return { status: 'ok' as const, data: { descriptor } };
  }
  if (!file) return failed('notFound', resourceId);
  const contents = yield* runOnServer(() => findStoredFile(file.key));
  if (!contents) return failed('unreachable', resourceId);
  const content = new TextDecoder().decode(contents);

  if (descriptor.kind === 'geojson') {
    const names = readLayerProperties(content);
    return names
      ? {
          status: 'ok' as const,
          data: { descriptor, variableNames: Redacted.make(names) },
        }
      : failed('unreadableLayer', resourceId);
  }
  const source = descriptor.source ? Redacted.value(descriptor.source) : '';
  const roster = yield* runOnServer(() => readRoster(source, content));
  return roster
    ? {
        status: 'ok' as const,
        data: {
          descriptor,
          counts: roster.counts,
          variableNames: Redacted.make(
            roster.columns.map(({ heading }) => heading).toSorted(),
          ),
          columns: Redacted.make(roster.columns),
        },
      }
    : failed('unreadableRoster', resourceId);
});

export const previewResource = Effect.fnUntraced(function* (
  draft: ResourceOwner,
  input: ResourceInput,
) {
  const { resourceId } = input;
  const resource = yield* findResource(draft, input);
  if (resource?.descriptor.kind === 'apikey') {
    return failed('noPreview', resourceId);
  }
  if (!resource?.file) return failed('notFound', resourceId);
  return {
    status: 'ok' as const,
    data: { resourceId, url: Redacted.make(resource.file.url) },
  };
});
