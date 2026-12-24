import { type Layer, Redacted, Scheduler } from 'effect';
import type * as Rpc from 'effect/rpc/Rpc';
import type * as RpcGroup from 'effect/rpc/RpcGroup';
import { v4 as uuid } from 'uuid';

import {
  ProtocolBuilderGroup,
  type ProtocolBuilderRpcs,
} from '@codaco/protocol-builder-core/contract';
import { ProtocolEditingGroup } from '@codaco/protocol-builder-core/contract/editingGroup';
import { HostCaller } from '@codaco/protocol-builder-core/contract/session';
import { fixedHostSession } from '@codaco/protocol-builder-core/host/fixedHostSession';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';

import {
  makeInProcessHost,
  type InProcessHandlers,
} from '../../host/inProcess.ts';
import { WriteLedger } from '../../host/writeLedger.ts';
import type { ProtocolBuilderAdapter } from '../../state/context.ts';
import {
  buildEditingHandlers,
  buildHandlers,
  type InMemoryHandlers,
} from './inMemoryHandlers.ts';
import { InMemoryProtocolStore, type HostPrincipal } from './protocolStore.ts';
import { InMemoryResourceStore } from './resourceStore.ts';

export type InMemoryHostSeed = Readonly<{
  protocolId?: string;
  sections: Readonly<Record<string, SectionDoc>>;
  /** Bytes for committed assets, keyed by the `source` the manifest names. */
  assetContent?: Readonly<Record<string, Blob>>;
  principal?: HostPrincipal;
  nextId?: () => string;
}>;

const DEFAULT_PRINCIPAL: HostPrincipal = {
  sessionId: 'session-1',
  userId: 'user-1',
  displayName: 'Ada',
};

export type HandlersLayer = InProcessHandlers;

export type HandlerOverrides = {
  readonly [
    Current in ProtocolBuilderRpcs as Current['_tag']
  ]?: Rpc.ToHandlerFn<Current, HostCaller>;
};

export type InMemoryHost = Readonly<{
  protocolId: string;
  adapter: ProtocolBuilderAdapter;
  asCollaborator(principal: HostPrincipal): ProtocolBuilderAdapter;
  adapterWith(
    overrides: HandlerOverrides,
    principal?: HostPrincipal,
  ): ProtocolBuilderAdapter;
  handle: InMemoryHandlers;
  handlers: HandlersLayer;
  /** `ProtocolEditingGroup`, served from the same stores as `handlers`. */
  editingHandlers: Layer.Layer<
    Rpc.ToHandler<RpcGroup.Rpcs<typeof ProtocolEditingGroup>>
  >;
  store: InMemoryProtocolStore;
  resources: InMemoryResourceStore;
}>;

export function hostSessionFor(principal: HostPrincipal) {
  return fixedHostSession(
    HostCaller.of({
      connectionId: principal.sessionId,
      clientSessionId: principal.sessionId,
      userId: principal.userId,
      displayName: Redacted.make(principal.displayName),
    }),
  );
}

/**
 * Runs the host's fibers in microtasks, so a test that changes the protocol
 * inside `act` sees the channel deliver it there.
 */
const inMicrotasks = new Scheduler.MixedScheduler('sync');

export function inProcessAdapter(
  handlers: HandlersLayer,
  principal: HostPrincipal,
): ProtocolBuilderAdapter {
  return makeInProcessHost(handlers, hostSessionFor(principal), {
    scheduler: inMicrotasks,
  }).adapter;
}

/**
 * The contract, served from memory.
 *
 * `asCollaborator` is the whole of the multi-editor story a test needs: a
 * second principal is a second lock owner, so a section one adapter holds is
 * read-only to the other and its submits are refused.
 */
export function createInMemoryHost(seed: InMemoryHostSeed): InMemoryHost {
  const protocolId = seed.protocolId ?? 'protocol-1';
  const nextId = seed.nextId ?? uuid;
  const store = new InMemoryProtocolStore(seed.sections, nextId);
  const resources = new InMemoryResourceStore(nextId, seed.assetContent ?? {});
  const principal = seed.principal ?? DEFAULT_PRINCIPAL;
  const handle = buildHandlers(protocolId, store, resources, new WriteLedger());
  const handlers = ProtocolBuilderGroup.toLayer(handle);
  return {
    protocolId,
    adapter: inProcessAdapter(handlers, principal),
    asCollaborator: (collaborator) => inProcessAdapter(handlers, collaborator),
    adapterWith: (overrides, as = principal) =>
      inProcessAdapter(
        ProtocolBuilderGroup.toLayer({ ...handle, ...overrides }),
        as,
      ),
    handle,
    handlers,
    editingHandlers: ProtocolEditingGroup.toLayer(
      buildEditingHandlers(protocolId, store, resources),
    ),
    store,
    resources,
  };
}
