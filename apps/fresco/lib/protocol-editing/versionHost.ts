import { Effect, Redacted, Stream } from 'effect';

import type { IntlShape } from '@codaco/app-i18n/messages';
import { ProtocolBuilderGroup } from '@codaco/protocol-builder-core/contract';
import {
  SectionNotFound,
  SectionsLocked,
} from '@codaco/protocol-builder-core/contract/errors';
import type { ReadOnlyReason } from '@codaco/protocol-builder-core/contract/schemas';
import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import type { ReportCallFailure } from '@codaco/protocol-builder-core/host/callFailures';
import { fixedHostSession } from '@codaco/protocol-builder-core/host/fixedHostSession';
import { assembledCurrentProtocol } from '@codaco/protocol-builder-core/planning/assembledCurrentProtocol';
import {
  contentHash,
  type SectionDoc,
} from '@codaco/protocol-builder-core/sections/apply';
import { SETTINGS_SECTION } from '@codaco/protocol-builder-core/sections/protocol-sections';
import {
  parseSectionId,
  type ProtocolSectionId,
  sectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';
import { createValue } from '@codaco/protocol-builder/host/createValue';
import type {
  ApiKeyOrigin,
  ProtocolEditorHost,
} from '@codaco/protocol-builder/host/editorHost';
import { makeInProcessHost } from '@codaco/protocol-builder/host/inProcess';

import type { HostBasics } from './draftHost';
import { createReadResources, refusedImport } from './editorResources';
import { PAGE_CALLER } from './pageCaller';
import type { RemoteConnection } from './remoteConnection';
import { failed, resourceFailure } from './resourceFailure';
import { versionProtocolId } from './versionProtocolId';

type VersionContent = Readonly<{
  sections: Readonly<Record<string, SectionDoc>> | null;
  apiKeyOrigins: readonly (readonly [string, ApiKeyOrigin])[];
}>;

type VersionHostOptions = Readonly<{
  version: Readonly<{ rowId: string; versionNumber: number }>;
  name: string;
  content: VersionContent;
  basics: HostBasics;
  connection: Pick<RemoteConnection, 'ask' | 'run'>;
  intl: () => IntlShape;
  reportFailure: ReportCallFailure;
}>;

type ReaderOptions = Readonly<{
  protocolId: string;
  sections: Readonly<Record<string, SectionDoc>>;
  reason: ReadOnlyReason;
  connection: Pick<RemoteConnection, 'ask'>;
  reportFailure: ReportCallFailure;
}>;

const refuse = () =>
  Effect.fail(
    new SectionsLocked({ blocked: [{ sectionId: SETTINGS_SECTION }] }),
  );

/** What the shared editor calls for a protocol that can only be read. */
function createReadOnlyAdapter({
  protocolId,
  sections,
  reason,
  connection: { ask },
  reportFailure,
}: ReaderOptions) {
  const stored = new Map(
    Object.entries(sections).map(([id, document]) => [
      sectionId(parseSectionId(id)),
      {
        document: Redacted.make(document),
        revision: { sequence: 0n, contentHash: contentHash(document) },
      },
    ]),
  );
  const sectionOf = (id: ProtocolSectionId) => {
    const section = stored.get(id);
    return section === undefined
      ? Effect.fail(new SectionNotFound({ sectionId: id }))
      : Effect.succeed(section);
  };
  return makeInProcessHost(
    ProtocolBuilderGroup.toLayer({
      AcquireLock: ({ sectionId: id }) =>
        Effect.map(sectionOf(id), (section) => ({
          lock: 'readOnly' as const,
          ...section,
          reason,
        })),
      ReleaseLock: () => Effect.void,
      GetSection: ({ sectionId: id }) => sectionOf(id),
      ListSections: () =>
        Effect.succeed({ sectionIds: Array.from(stored.keys()) }),
      WatchProtocol: () =>
        Stream.concat(
          Stream.fromIterable(
            Array.from(stored, ([id, section]) => ({
              type: 'revision' as const,
              sectionId: id,
              ...section,
            })),
          ),
          Stream.never,
        ),
      Submit: refuse,
      Create: refuse,
      Delete: refuse,
      RefactorDeleteVariable: refuse,
      RefactorDeleteEntityType: refuse,
      RefactorSetEdgeTypeDirection: refuse,
      ResourcesStage: () => Effect.succeed(failed('readOnly')),
      ResourcesDiscard: () => Effect.succeed(failed('readOnly')),
      ResourcesList: (input) =>
        ask((client) => client('ResourcesList', { ...input, protocolId })),
      ResourcesInspect: (input) =>
        ask((client) => client('ResourcesInspect', { ...input, protocolId })),
      ResourcesPreview: (input) =>
        ask((client) => client('ResourcesPreview', { ...input, protocolId })),
    }),
    fixedHostSession(PAGE_CALLER),
    { reportFailure },
  ).adapter;
}

const notApplied = () => Promise.resolve({ applied: false, movedTo: null });

/** One published version, which nobody can change. */
export function createVersionHost({
  version: { rowId, versionNumber },
  name,
  content: { sections, apiKeyOrigins },
  basics,
  connection,
  intl,
  reportFailure,
}: VersionHostOptions): ProtocolEditorHost {
  const protocolId = versionProtocolId(rowId);
  const reason: ReadOnlyReason = { kind: 'publishedVersion', versionNumber };
  const readOnly = () =>
    Promise.resolve({ status: 'readOnly', reason } as const);
  const notImported = ({ name: fileName }: Readonly<{ name: string }>) =>
    Promise.resolve(
      refusedImport(intl(), fileName, resourceFailure('readOnly')),
    );

  return {
    ...basics,
    adapter: createReadOnlyAdapter({
      protocolId,
      sections: sections ?? {},
      reason,
      connection,
      reportFailure,
    }),
    protocol: createValue({
      protocolId,
      revision: String(versionNumber),
      // A version of an older schema has no sections, and its pages show the
      // reason in place of its content.
      protocol:
        sections === null
          ? createEmptyProtocol({ name })
          : assembledCurrentProtocol(sections),
      access: { state: 'readOnly' as const, reason },
    }).readable,
    edit: readOnly,
    history: {
      state: createValue({ canUndo: false, canRedo: false }).readable,
      undo: notApplied,
      redo: notApplied,
    },
    resources: {
      ...createReadResources({
        protocolId,
        connection,
        readApiKeyOrigins: () => Promise.resolve(apiKeyOrigins),
        reportError: basics.reportError,
      }).resources,
      importUnavailable: createValue(null).readable,
      importFile: ({ file }) => notImported(file),
      addApiKey: notImported,
      replaceFile: ({ file }) => notImported(file),
      remove: readOnly,
    },
  };
}
