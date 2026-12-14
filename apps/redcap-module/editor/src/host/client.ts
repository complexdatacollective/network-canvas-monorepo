import { Predicate, Redacted, type Layer } from 'effect';

import type { Presence } from '@codaco/protocol-builder-core/contract/schemas';
import {
  HostCaller,
  type HostSession,
} from '@codaco/protocol-builder-core/contract/session';
import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import {
  fixedHostSession,
  makeInProcessHost,
  type InProcessHost,
} from '@codaco/protocol-builder/host/inProcess';
import {
  ASSETS_SECTION,
  protocolSections,
  type SplittableProtocol,
} from '@codaco/protocol-builder/host/protocolSections';
import type { SectionDoc } from '@codaco/studio-sync/apply';

import type { LoadResponse } from '../redcap/actions.ts';
import { fromProtocolJson } from '../redcap/openFile.ts';
import { RedcapHandlers } from './handlers.ts';
import { protocolReplacer, type ProtocolReplacer } from './importProtocol.ts';
import { protocolRewriter, type ProtocolRewriter } from './protocolRewrite.ts';
import { RedcapProtocolStore } from './protocolStore.ts';
import { RedcapProject, type RedcapCall } from './redcapProject.ts';
import { RedcapResourceStore } from './resources.ts';

const THIS_WINDOW = 'redcap-window';

const thisWindow: Layer.Layer<HostSession> = fixedHostSession(
  HostCaller.of({
    connectionId: THIS_WINDOW,
    clientSessionId: THIS_WINDOW,
    userId: THIS_WINDOW,
    displayName: Redacted.make('This window'),
  }),
);

const presence = (
  id: string,
  name: string,
  mode: Presence['mode'],
): Presence => ({
  sessionId: id,
  userId: id,
  displayName: Redacted.make(name),
  mode,
});

const isSection = (value: unknown): value is SectionDoc =>
  Predicate.isObject(value);

function storedProtocol(json: string): SplittableProtocol {
  const value: unknown = JSON.parse(json);
  if (
    !Predicate.isObject(value) ||
    !Predicate.isObject(value.codebook) ||
    !Array.isArray(value.stages)
  )
    throw new Error('the project’s saved protocol cannot be read.');
  const stages = value.stages.filter(
    (stage): stage is SectionDoc & { id: string } =>
      isSection(stage) && typeof stage.id === 'string',
  );
  if (stages.length !== value.stages.length)
    throw new Error('the project’s saved protocol has a stage without an id.');
  const { node, edge, ego } = value.codebook;
  const types = (entries: unknown) =>
    Predicate.isObject(entries)
      ? Object.fromEntries(
          Object.entries(entries).filter(
            (entry): entry is [string, SectionDoc] => isSection(entry[1]),
          ),
        )
      : undefined;
  return {
    ...value,
    stages,
    codebook: {
      node: types(node),
      edge: types(edge),
      ego: isSection(ego) ? ego : undefined,
    },
    assetManifest: isSection(value.assetManifest)
      ? value.assetManifest
      : undefined,
  };
}

export type RedcapEditor = InProcessHost &
  Readonly<{
    protocolId: string;
    project: RedcapProject;
    resources: RedcapResourceStore;
    rewrite: ProtocolRewriter;
    replace: ProtocolReplacer;
    settled: () => Promise<void>;
  }>;

export async function openRedcapEditor({
  call,
  pid,
  title,
  send,
}: Readonly<{
  call: RedcapCall;
  pid: number;
  title: string;
  send?: typeof fetch;
}>): Promise<RedcapEditor> {
  const loaded = await call<LoadResponse>('architect-load');
  let protocol: SplittableProtocol;
  let isNew = false;
  if (loaded.protocol) {
    protocol = storedProtocol(loaded.protocol);
  } else if (loaded.startFrom) {
    protocol = await fromProtocolJson(
      loaded.startFrom.protocol,
      loaded.startFrom.name,
    );
    loaded.names ??= loaded.startFrom.names;
    isNew = true;
  } else {
    protocol = createEmptyProtocol({ name: title });
    isNew = true;
  }
  const sections = protocolSections(protocol);
  const documents = Object.fromEntries(sections);
  let store: RedcapProtocolStore | undefined;
  const resources = new RedcapResourceStore({
    call,
    loaded,
    initialManifest: protocol.assetManifest ?? {},
    manifest: () =>
      store?.read(ASSETS_SECTION)?.document ?? protocol.assetManifest ?? {},
    ...(send === undefined ? {} : { send }),
  });
  const project = new RedcapProject(call, loaded, resources);
  if (isNew) {
    const saved = await project.save(documents);
    if (saved.status === 'refused')
      throw new Error(saved.issues.map(({ issue }) => issue.message).join(' '));
  } else {
    await project.setSaved(documents);
    await project.storeExistingNames(documents);
  }
  store = new RedcapProtocolStore(
    sections,
    BigInt(project.revision),
    presence(THIS_WINDOW, 'This window', 'viewing'),
  );
  const protocolId = `redcap-${pid}`;
  const host = makeInProcessHost(
    RedcapHandlers({
      protocolId,
      store,
      project,
      resources,
      otherWindow: presence('redcap-other-window', 'Another window', 'editing'),
    }),
    thisWindow,
  );
  return {
    ...host,
    protocolId,
    project,
    resources,
    rewrite: protocolRewriter(store, project),
    replace: protocolReplacer(store, project),
    settled: () => store.settled(),
  };
}
