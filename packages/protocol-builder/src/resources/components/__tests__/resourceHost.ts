import { Effect, Schema } from 'effect';

import type { SuccessOf } from '@codaco/effect-query/types';
import type { ProtocolBuilderRpcs } from '@codaco/protocol-builder-core/contract';
import { ResourceDescriptorSchema } from '@codaco/protocol-builder-core/contract/schemas';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import type { StageType } from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';

import type { ProtocolBuilderAdapter } from '../../../state/context.ts';
import {
  createInMemoryHost,
  type HandlerOverrides,
  type InMemoryHost,
} from '../../../testing/host/createInMemoryHost.ts';
import { testId, testTypeId } from '../../../testing/testId.ts';
import type { ResourceKind } from '../../types.ts';

const STAGE_ID = testId('resource-host-stage');
export const STAGE_SECTION = sectionId({ kind: 'stage', stageId: STAGE_ID });
/** The interview has to end at a finish stage, or no save of it is accepted. */
const FINISH_ID = testId('resource-host-finish');
const ASSETS_SECTION = sectionId({ kind: 'assets' });

/**
 * One resource the protocol already holds, as a test says it.
 *
 * `source` and `bytes` are what a content resource is: the filename the
 * manifest records, and the file itself, which the host serves back from
 * `preview`. A secret has neither — nothing ever hands its value back — so it
 * carries only the value the manifest stores.
 */
export type CommittedResource = Readonly<{
  id: string;
  kind: ResourceKind;
  name: string;
  source?: string;
  bytes?: string;
  value?: string;
}>;

/**
 * Ids the host mints, numbered rather than random, so a test can name the
 * resource an import produced.
 */
function sequentialIds(prefix = 'staged-resource'): () => string {
  let issued = 0;
  return () => {
    issued += 1;
    return `${prefix}-${issued}`;
  };
}

/**
 * A complete Information stage, so a test that saves is saving something the
 * protocol schema accepts. The shell refuses to submit a draft the schema
 * rejects, so an incomplete seed would make every save look like a save that
 * was never attempted.
 */
const DEFAULT_INFORMATION_FIELDS: SectionDoc = {
  label: { 'en-US': 'Welcome' },
  content: { 'en-US': 'Welcome' },
};

export type ResourceHostSeed = Readonly<{
  /** The interface of the stage the editor opens on. */
  stageType?: StageType;
  /** That stage's committed document, minus its section-owned identity. */
  fields?: SectionDoc;
  /** Resources the protocol's manifest already holds. */
  resources?: readonly CommittedResource[];
  /** Ids the host mints for staged resources and created sections. */
  nextId?: () => string;
  /** Properties added to the seeded person node type. */
  person?: SectionDoc;
}>;

/**
 * The contract, served from memory, over a protocol holding one stage and the
 * resources a test seeded.
 *
 * A committed resource is a manifest entry and, for a content resource, the
 * bytes filed under the `source` that entry names — which is exactly how a
 * protocol carries one, and what makes the host's `preview` able to answer
 * about it.
 */
export function createResourceHost(seed: ResourceHostSeed = {}): InMemoryHost {
  const assets: Record<string, unknown> = {};
  const assetContent: Record<string, Blob> = {};
  for (const resource of seed.resources ?? []) {
    assets[resource.id] = {
      type: resource.kind,
      name: resource.name,
      ...(resource.source === undefined ? {} : { source: resource.source }),
      ...(resource.value === undefined ? {} : { value: resource.value }),
    };
    if (resource.source !== undefined && resource.bytes !== undefined) {
      assetContent[resource.source] = new Blob([resource.bytes]);
    }
  }

  return createInMemoryHost({
    nextId: seed.nextId ?? sequentialIds(),
    assetContent,
    sections: {
      [sectionId({ kind: 'settings' })]: {
        name: 'Resource fields',
        schemaVersion: 9,
        localization: { defaultLocale: 'en-US', locales: ['en-US'] },
      },
      [sectionId({ kind: 'stageOrder' })]: { stages: [STAGE_ID, FINISH_ID] },
      [sectionId({ kind: 'stage', stageId: FINISH_ID })]: {
        id: FINISH_ID,
        type: 'FinishSession',
        label: { 'en-US': 'Finish' },
      },
      [STAGE_SECTION]: {
        id: STAGE_ID,
        type: seed.stageType ?? 'Information',
        ...(seed.fields ?? DEFAULT_INFORMATION_FIELDS),
      },
      [ASSETS_SECTION]: assets,
      [sectionId({ kind: 'codebookNode', typeId: testTypeId('person') })]:
        withDefaultNodeLabel({
          name: 'Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: {},
          ...seed.person,
        }),
    },
  });
}

type Handler<Tag extends keyof HandlerOverrides> = NonNullable<
  HandlerOverrides[Tag]
>;

type Procedure<Tag extends keyof HandlerOverrides> = (
  input: Parameters<Handler<Tag>>[0],
) => Promise<SuccessOf<ProtocolBuilderRpcs, Tag>>;

export type ResourceProcedures = Readonly<{
  list?: Procedure<'ResourcesList'>;
  stage?: Procedure<'ResourcesStage'>;
  discard?: Procedure<'ResourcesDiscard'>;
  inspect?: Procedure<'ResourcesInspect'>;
  preview?: Procedure<'ResourcesPreview'>;
}>;

/**
 * Every override answers the contract: a host that refuses to stage, one that
 * takes its time, one that reads more out of a file than the in-memory store
 * does. Nothing here is a control being told what to do — the editor calls the
 * same procedures either way and cannot tell which host it is talking to. An
 * override that rejects is a host that never answered.
 */
export function resourceProcedures(
  overrides: ResourceProcedures,
): HandlerOverrides {
  const { list, stage, discard, inspect, preview } = overrides;
  return {
    ...(list === undefined
      ? {}
      : { ResourcesList: (input) => Effect.promise(() => list(input)) }),
    ...(stage === undefined
      ? {}
      : { ResourcesStage: (input) => Effect.promise(() => stage(input)) }),
    ...(discard === undefined
      ? {}
      : { ResourcesDiscard: (input) => Effect.promise(() => discard(input)) }),
    ...(inspect === undefined
      ? {}
      : { ResourcesInspect: (input) => Effect.promise(() => inspect(input)) }),
    ...(preview === undefined
      ? {}
      : { ResourcesPreview: (input) => Effect.promise(() => preview(input)) }),
  };
}

export function withResourceProcedures(
  host: InMemoryHost,
  overrides: ResourceProcedures,
): ProtocolBuilderAdapter {
  return host.adapterWith(resourceProcedures(overrides));
}

/**
 * For a test about a form that must NOT save the stage around it. A submit the
 * host never received is the only proof there is: one it received and refused
 * leaves the protocol looking exactly as it did.
 */
export function withSubmitsCounted(
  host: InMemoryHost,
  overrides: HandlerOverrides = {},
): Readonly<{ adapter: ProtocolBuilderAdapter; submits: () => number }> {
  let submits = 0;
  const adapter = host.adapterWith({
    ...overrides,
    Submit: (input) =>
      Effect.suspend(() => {
        submits += 1;
        return host.handle.Submit(input);
      }),
  });
  return { adapter, submits: () => submits };
}

/**
 * What the host says this edit is holding staged, for a test asserting on
 * residue.
 *
 * The edit is named because staged files belong to it: a list that did not
 * name one is answered with the protocol's committed resources alone, so
 * `status: 'staged'` would come back empty however much the edit was holding —
 * which is what a discard having worked looks like.
 */
export type PlainDescriptor = (typeof ResourceDescriptorSchema)['Encoded'];

export const plainDescriptor = Schema.encodeSync(ResourceDescriptorSchema);

export async function stagedResources(
  adapter: ProtocolBuilderAdapter,
  protocolId: string,
  editId: string,
): Promise<readonly PlainDescriptor[]> {
  const listed = await adapter.rpcCall('ResourcesList', {
    protocolId,
    editId,
    status: 'staged',
  });
  if (listed.status !== 'ok') throw new Error('the host refused to list');
  return listed.data.resources.map((descriptor) => plainDescriptor(descriptor));
}

/** The protocol's own asset manifest, as the host currently holds it. */
export function committedManifest(host: InMemoryHost): SectionDoc {
  return host.store.read(ASSETS_SECTION).document;
}
