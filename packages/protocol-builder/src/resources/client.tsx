import { Array as Arr, Redacted } from 'effect';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { v4 as uuid } from 'uuid';

import { createMessageError } from '@codaco/app-i18n/messages';

import {
  useProtocolBuilderContext,
  type ProtocolBuilderAdapter,
} from '../state/context.ts';
import type { ResourcePromotion } from '../state/hooks.ts';
import { useLatest } from '../state/useLatest.ts';
import { withRosterCharacterMessage } from './components/rosterCharacters.ts';
import { resourceFailureMessages } from './resourceMessages.ts';
import {
  resourceFailure,
  resourceOk,
  type ResourceDescriptor,
  type ResourceInspection,
  type ResourceListOptions,
  type ResourcePreview,
  type ResourceResult,
  type StageSecretRequest,
  type StageUploadRequest,
} from './types.ts';

const UNREACHABLE_MESSAGE = createMessageError(
  resourceFailureMessages.unreachable,
);

/**
 * Runs one contract call so that its answer is always a result.
 *
 * A transport that rejects — a dropped socket, a router that threw — is the
 * same broken promise to a researcher as one that answers `failed`, and
 * neither is something more specific can be said about. The call happens
 * INSIDE the `try`, not before it, so a client that throws synchronously is
 * caught too.
 */
async function called<T>(
  operation: () => Promise<ResourceResult<T>>,
): Promise<ResourceResult<T>> {
  try {
    return await operation();
  } catch {
    return resourceFailure<T>('unavailable', UNREACHABLE_MESSAGE, {
      retryable: true,
    });
  }
}

/**
 * What the editor's resource controls call.
 *
 * Every method is the contract's own `Resources…` procedure with this
 * protocol's id already supplied, plus the two things only the open edit knows:
 * which resources it has staged, and which of those are on their way out.
 */
export type ResourceClient = Readonly<{
  list(
    options?: ResourceListOptions,
  ): Promise<ResourceResult<readonly ResourceDescriptor[]>>;
  stageUpload(
    request: StageUploadRequest,
  ): Promise<ResourceResult<ResourceDescriptor>>;
  /** Stages an API key and answers with the id a stage field holds. */
  stageSecret(
    request: StageSecretRequest,
  ): Promise<ResourceResult<ResourceDescriptor>>;
  resolvePreview(resourceId: string): Promise<ResourceResult<ResourcePreview>>;
  inspect(resourceId: string): Promise<ResourceResult<ResourceInspection>>;
  discardStaged(resourceId: string): Promise<ResourceResult<undefined>>;
  /**
   * Whether a field may take this resource, asked of the edit rather than
   * decided by the field: another field may have started discarding it a
   * moment ago, and only the edit knows a discard is in flight.
   */
  referenceStaged(resourceId: string): ResourceResult<undefined>;
}>;

/** What the stage editor's save and cancel do with what the edit staged. */
export type StagedResources = Readonly<{
  /**
   * Which edit this is: what the host keys the staging under, and what a
   * promotion names so only this edit's own files can be committed by it.
   */
  editId: string;
  staged: readonly ResourceDescriptor[];
  /**
   * What the stage's submit carries so the host commits these resources in the
   * section's own revision, or `undefined` when there is nothing to commit.
   * Given `referenced`, only the staged resources it names are carried.
   *
   * There is no promoting of its own: the submit is the only place the bytes
   * and the section naming them become one revision, so a refused submit
   * leaves the staging exactly as it was and the same files are promoted on
   * the next attempt. It carries no key of its own either: the write's
   * `requestId` is what a retry repeats.
   */
  promotion(referenced?: ReadonlySet<string>): ResourcePromotion | undefined;
  /**
   * Called when a submit carrying `promotion` was written: forgets the
   * resources it committed. Whatever it left out is still staged.
   */
  promoted(promotion: ResourcePromotion | undefined): void;
  /** Drops everything staged in this edit — the cancel path. */
  discardAll(): Promise<ResourceResult<undefined>>;
}>;

/**
 * Two values rather than one, because they change at different rates and are
 * read by different components.
 *
 * The client is the host's procedures with this protocol's id supplied, and
 * nothing about the edit's own state is in it, so it is the SAME object for
 * the life of the edit. That is what lets an effect that calls the host —
 * resolving a preview, inspecting a file, listing a library — depend on it:
 * held together with what the edit has staged, every one of those would run
 * again each time any field on the stage imported or discarded anything.
 */
const ResourceClientContext = createContext<ResourceClient | undefined>(
  undefined,
);
const StagedResourcesContext = createContext<StagedResources | undefined>(
  undefined,
);

export function useResourceClient(): ResourceClient {
  const client = useContext(ResourceClientContext);
  if (client === undefined) {
    throw new Error(
      'a resource control was rendered outside a stage editor, so it has no edit to stage into',
    );
  }
  return client;
}

/** Everything this edit has staged and not yet promoted or discarded. */
export function useStagedResources(): StagedResources {
  const staged = useContext(StagedResourcesContext);
  if (staged === undefined) {
    throw new Error('staged resources were read outside a stage editor');
  }
  return staged;
}

const NOTHING_IMPORTED: readonly ResourceDescriptor[] = Object.freeze([]);

/**
 * What this edit has imported and not yet saved, or nothing outside an edit:
 * for a reader that judges what a save would write, which promotes these.
 */
export function useStagedResourceList(): readonly ResourceDescriptor[] {
  return useContext(StagedResourcesContext)?.staged ?? NOTHING_IMPORTED;
}

/**
 * The open edit's id, or `undefined` outside one. For readers that work with
 * or without an edit, such as a preview that should also show staged files.
 */
export function useOpenEditId(): string | undefined {
  return useContext(StagedResourcesContext)?.editId;
}

type ProviderProps = Readonly<{
  /**
   * Which edit this is, when the host wants to name it rather than let one be
   * minted here — the harness does, so a test can ask the host what this edit
   * is holding.
   *
   * It has to be different for every edit open in a session: the host keys
   * staging by it, and two editors sharing one id would each be able to
   * promote and discard what the other imported.
   */
  editId?: string;
  children: ReactNode;
}>;

/**
 * Tracks what one stage edit has staged.
 *
 * An imported file is staged for the life of the edit, so its id can be
 * referenced by a field before anything is saved; it is promoted with the
 * stage's submit and discarded with its cancel. That decision belongs to the
 * edit rather than to the control that imported the file, which is why the
 * bookkeeping is here and not in a picker.
 *
 * Mounting this IS the edit opening, so the id is minted here and held for as
 * long as it is mounted. A researcher with a codebook dialog open over a stage
 * editor has two of these, and neither reaches the other's staging: one
 * cancel would otherwise take away the file the other was about to save.
 */
export function ResourceClientProvider({
  editId: named,
  children,
}: ProviderProps) {
  const { adapter, protocolId } = useProtocolBuilderContext();
  // Minted once for this mount rather than on every render: the id is what the
  // host holds this edit's staged files under, and a second one would leave
  // the files imported under the first unreachable.
  const [minted] = useState(() => uuid());
  const editId = named ?? minted;
  const [staged, setStaged] = useState<readonly ResourceDescriptor[]>([]);
  // Held in state rather than refs: they are never replaced, only mutated by
  // the client, and the client is built from them while rendering.
  const [leaving] = useState(() => new Set<string>());
  const [discarded] = useState(() => new Set<string>());

  const editorClient = useMemo(
    () =>
      buildResourceClient({
        adapter,
        protocolId,
        editId,
        setStaged,
        leaving,
        discarded,
      }),
    [adapter, protocolId, editId, leaving, discarded],
  );

  const stagedResources = useMemo(
    () =>
      buildStagedResources({
        adapter,
        protocolId,
        editId,
        staged,
        setStaged,
      }),
    [adapter, protocolId, editId, staged],
  );

  // Whatever is still staged when the edit goes is what nothing saved: the
  // researcher cancelled, or navigated away. Read through a getter of the
  // latest value so the effect runs once, at the end, over the resources
  // staged by then.
  const discardOnClose = useLatest(stagedResources.discardAll);
  useEffect(() => () => void discardOnClose()(), [discardOnClose]);

  return (
    <ResourceClientContext value={editorClient}>
      <StagedResourcesContext value={stagedResources}>
        {children}
      </StagedResourcesContext>
    </ResourceClientContext>
  );
}

/**
 * Everything the client is built from, and every one of them holds still for
 * the life of the edit: the setter is `useState`'s own, and the two
 * collections are refs. That is what makes the client itself hold still.
 */
type ClientDeps = Readonly<{
  adapter: ProtocolBuilderAdapter;
  protocolId: string;
  /** The edit every call names, so none of them reaches another's staging. */
  editId: string;
  setStaged: (
    next: (
      current: readonly ResourceDescriptor[],
    ) => readonly ResourceDescriptor[],
  ) => void;
  leaving: Set<string>;
  discarded: Set<string>;
}>;

type StagedDeps = Readonly<{
  adapter: ProtocolBuilderAdapter;
  protocolId: string;
  editId: string;
  staged: readonly ResourceDescriptor[];
  setStaged: ClientDeps['setStaged'];
}>;

/** Drops a staged resource from the edit's bookkeeping. */
function forgetStaged(
  deps: Pick<StagedDeps, 'setStaged'>,
  resourceId: string,
): void {
  deps.setStaged((current) =>
    current.filter((entry) => entry.id !== resourceId),
  );
}

function buildResourceClient(deps: ClientDeps): ResourceClient {
  const { adapter, protocolId, editId } = deps;

  const list = async (
    options?: ResourceListOptions,
  ): Promise<ResourceResult<readonly ResourceDescriptor[]>> =>
    called(async () => {
      const result = await adapter.rpcCall('ResourcesList', {
        protocolId,
        // Named, so the list is the protocol's committed resources AND what
        // this edit has imported. Without it a researcher would not see the
        // file they had just chosen until they had saved the stage.
        editId,
        ...(options?.kinds === undefined ? {} : { kinds: [...options.kinds] }),
        ...(options?.status === undefined ? {} : { status: options.status }),
      });
      if (result.status !== 'ok') return result;
      return resourceOk(result.data.resources);
    });

  const recordStaged = (descriptor: ResourceDescriptor) => {
    deps.setStaged((current) =>
      current.some((entry) => entry.id === descriptor.id)
        ? current
        : [...current, descriptor],
    );
  };

  const forget = (resourceId: string) => {
    forgetStaged(deps, resourceId);
  };

  return {
    list,

    stageUpload: (request) =>
      called(async () => {
        const result = await adapter.rpcCall('ResourcesStage', {
          protocolId,
          editId,
          requestId: request.requestId,
          request: {
            kind: 'content',
            contentKind: request.kind,
            name: Redacted.make(request.name),
            source: Redacted.make(request.source),
            contentType: request.contentType,
            bytes: Redacted.make(request.bytes),
          },
        });
        if (result.status !== 'ok') {
          return {
            ...result,
            failure: withRosterCharacterMessage(result.failure),
          };
        }
        recordStaged(result.data.descriptor);
        return resourceOk(result.data.descriptor);
      }),

    stageSecret: (request) =>
      called(async () => {
        const result = await adapter.rpcCall('ResourcesStage', {
          protocolId,
          editId,
          requestId: request.requestId,
          request: {
            kind: 'secret',
            name: Redacted.make(request.name),
            value: Redacted.make(request.value),
          },
        });
        if (result.status !== 'ok') return result;
        const { descriptor } = result.data;
        recordStaged(descriptor);
        return resourceOk(descriptor);
      }),

    resolvePreview: (resourceId) =>
      called(async () => {
        const result = await adapter.rpcCall('ResourcesPreview', {
          protocolId,
          editId,
          resourceId,
        });
        return result.status === 'ok' ? resourceOk(result.data) : result;
      }),

    inspect: (resourceId) =>
      called(async () => {
        const result = await adapter.rpcCall('ResourcesInspect', {
          protocolId,
          editId,
          resourceId,
        });
        return result.status === 'ok' ? resourceOk(result.data) : result;
      }),

    discardStaged: (resourceId) =>
      called(async () => {
        deps.leaving.add(resourceId);
        try {
          const result = await adapter.rpcCall('ResourcesDiscard', {
            protocolId,
            editId,
            resourceId,
          });
          if (result.status === 'ok') {
            deps.discarded.add(resourceId);
            forget(resourceId);
          }
          return result.status === 'ok' ? resourceOk(undefined) : result;
        } finally {
          deps.leaving.delete(resourceId);
        }
      }),

    referenceStaged: (resourceId) => {
      if (deps.leaving.has(resourceId)) {
        return resourceFailure(
          'not-found',
          createMessageError(resourceFailureMessages.resourceLeaving),
          { resourceId },
        );
      }
      if (deps.discarded.has(resourceId)) {
        return resourceFailure(
          'not-found',
          createMessageError(resourceFailureMessages.resourceDiscarded),
          { resourceId },
        );
      }
      return resourceOk(undefined);
    },
  };
}

function buildStagedResources(deps: StagedDeps): StagedResources {
  const { adapter, protocolId, editId } = deps;
  const forget = (resourceId: string) => {
    forgetStaged(deps, resourceId);
  };

  return {
    editId,
    staged: deps.staged,
    promotion: (referenced) => {
      const resourceIds = deps.staged
        .map((descriptor) => descriptor.id)
        .filter((id) => referenced === undefined || referenced.has(id));
      if (!Arr.isArrayNonEmpty(resourceIds)) return undefined;
      return { editId, resourceIds };
    },
    promoted: (promotion) => {
      for (const resourceId of promotion?.resourceIds ?? []) forget(resourceId);
    },
    discardAll: () =>
      called(async () => {
        if (deps.staged.length === 0) return resourceOk(undefined);
        // A discard answers with its status and nothing else, so an `ok` is
        // read from the status alone; there is no data key to unwrap.
        // Named, so it drops what THIS edit staged and nothing another editor
        // in the same session is holding.
        const result = await adapter.rpcCall('ResourcesDiscard', {
          protocolId,
          editId,
        });
        if (result.status !== 'ok') return result;
        for (const descriptor of deps.staged) forget(descriptor.id);
        return resourceOk(undefined);
      }),
  };
}
