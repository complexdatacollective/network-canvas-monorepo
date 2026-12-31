import { createId } from '@paralleldrive/cuid2';
import { Effect, Redacted } from 'effect';

import { formatMessageError } from '@codaco/app-i18n/message-errors';
import type { IntlShape } from '@codaco/app-i18n/messages';
import type { ResourceGatewayFailureSchema } from '@codaco/protocol-builder-core/contract/schemas';
import { validateAsset } from '@codaco/protocol-builder-core/resources/assetTools';
import { getSupportedAssetType } from '@codaco/protocol-builder-core/resources/importAsset';
import { createValue } from '@codaco/protocol-builder/host/createValue';
import type {
  ApiKeyOrigin,
  EditorResources,
  Readable,
  ResourceImportOutcome,
} from '@codaco/protocol-builder/host/editorHost';
import { importFailureText } from '@codaco/protocol-builder/resourcesPage/importFailureText';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import type { DraftWriter } from './draftWriter';
import type { RemoteConnection } from './remoteConnection';
import { resourceFailure } from './resourceFailure';
import { stageFile } from './stageFile';

type GatewayFailure = typeof ResourceGatewayFailureSchema.Type;

type ReadResources = Pick<
  EditorResources,
  'openUrl' | 'readBlob' | 'missing' | 'apiKeyOrigins'
>;

type ResourceFacts = Readonly<{
  missing: ReadonlySet<string>;
  apiKeyOrigins: ReadonlyMap<string, ApiKeyOrigin>;
}>;

type ReadOptions = Readonly<{
  protocolId: string;
  connection: Pick<RemoteConnection, 'run'>;
  readApiKeyOrigins: () => Promise<
    readonly (readonly [assetId: string, origin: ApiKeyOrigin])[]
  >;
  reportError: (error: unknown, context: string) => void;
}>;

/** The resources of a draft or of a version, for everybody who may read it. */
export function createReadResources({
  protocolId,
  connection: { run },
  readApiKeyOrigins,
  reportError,
}: ReadOptions) {
  const facts = createValue<ResourceFacts>({
    missing: new Set(),
    apiKeyOrigins: new Map(),
  });
  let readers = 0;
  let isCurrent = false;
  let asked = 0;

  const load = async () => {
    if (isCurrent || readers === 0) return;
    isCurrent = true;
    asked += 1;
    const question = asked;
    try {
      const [listed, origins] = await Promise.all([
        run((client) => client('ResourcesList', { protocolId })),
        readApiKeyOrigins(),
      ]);
      if (question !== asked || listed.status !== 'ok') return;
      facts.set({
        missing: new Set(
          listed.data.resources
            .filter(
              ({ kind, byteLength }) =>
                kind !== 'apikey' && byteLength === undefined,
            )
            .map(({ id }) => id),
        ),
        apiKeyOrigins: new Map(origins),
      });
    } catch (error) {
      if (question === asked) isCurrent = false;
      reportError(error, 'listResources');
    }
  };

  /** Asks the server only while a page shows the answer. */
  const factOf = <K extends keyof ResourceFacts>(
    fact: K,
  ): Readable<ResourceFacts[K]> => ({
    subscribe: (listener) => {
      readers += 1;
      void load();
      const stop = facts.readable.subscribe(listener);
      return () => {
        readers -= 1;
        stop();
      };
    },
    getSnapshot: () => facts.readable.getSnapshot()[fact],
  });

  const urlOf = async (resourceId: string): Promise<string | null> => {
    const preview = await run((client) =>
      client('ResourcesPreview', { protocolId, resourceId }),
    );
    return preview.status === 'ok' ? Redacted.value(preview.data.url) : null;
  };

  const resources: ReadResources = {
    openUrl: async (resourceId) => {
      const url = await urlOf(resourceId);
      return url === null ? null : { url, release: () => undefined };
    },
    readBlob: async (resourceId) => {
      const url = await urlOf(resourceId);
      if (url === null) return null;
      const response = await fetch(url);
      if (!response.ok) throw new Error('The file could not be read');
      return response.blob();
    },
    missing: factOf('missing'),
    apiKeyOrigins: factOf('apiKeyOrigins'),
  };

  return {
    resources,
    /** Called when the resources of the protocol are no longer the same. */
    reload: () => {
      isCurrent = false;
      void load();
    },
  };
}

/** Why the server or the lease refused a resource, in the person's language. */
export const refusedImport = (
  intl: IntlShape,
  fileName: string,
  { reason, message }: GatewayFailure,
): ResourceImportOutcome => ({
  status: 'failed',
  failure: {
    fileName,
    code: reason,
    message: formatMessageError(message, intl) ?? message,
  },
});

type WriteOptions = Readonly<{
  protocolId: string;
  connection: Pick<RemoteConnection, 'ask' | 'run'>;
  writer: Pick<DraftWriter, 'commit' | 'apply'>;
  protocol: () => CurrentProtocol;
  intl: () => IntlShape;
  reportError: (error: unknown, context: string) => void;
}>;

/** A failure with the code that `importFailureText` has a sentence for. */
const codedError = (code: string) => Object.assign(new Error(code), { code });

/** The changes to the resources of the draft. */
export function createResourceWriter({
  protocolId,
  connection,
  writer,
  protocol,
  intl,
  reportError,
}: WriteOptions): Pick<
  EditorResources,
  'importFile' | 'addApiKey' | 'replaceFile'
> {
  const refused = (fileName: string, failure: GatewayFailure) =>
    refusedImport(intl(), fileName, failure);
  const failed = (fileName: string, error: unknown): ResourceImportOutcome => {
    const { message, values, code, detail } = importFailureText(error);
    return {
      status: 'failed',
      failure: {
        fileName,
        code: code ?? 'IMPORT_FAILED',
        message: intl().formatMessage(message, values),
        ...(detail !== undefined && { detail }),
      },
    };
  };
  const notSaved = (
    fileName: string,
    status: 'failed' | 'readOnly' | 'refused',
  ) =>
    refused(
      fileName,
      resourceFailure(status === 'readOnly' ? 'readOnly' : 'unreachable'),
    );

  const commit = async (
    fileName: string,
    editId: string,
    resourceId: string,
    duplicateRows: number,
  ): Promise<ResourceImportOutcome> => {
    const { status } = await Effect.runPromise(
      writer.commit(editId, resourceId),
    );
    return status === 'saved' || status === 'unchanged'
      ? { status: 'imported', resourceId, duplicateRows }
      : notSaved(fileName, status);
  };

  const importFile = async (
    file: File,
    expectedType?: string,
  ): Promise<ResourceImportOutcome> => {
    try {
      const contentKind = getSupportedAssetType(file.name);
      if (contentKind === false) throw codedError('UNSUPPORTED_TYPE');
      if (expectedType !== undefined && expectedType !== contentKind) {
        throw codedError('REPLACEMENT_TYPE_MISMATCH');
      }
      const { duplicateCount } = await validateAsset(file, protocol().codebook);
      const editId = createId();
      const staged = await Effect.runPromise(
        stageFile(connection, file, {
          protocolId,
          editId,
          requestId: createId(),
          contentKind,
          name: Redacted.make(file.name),
        }),
      );
      return staged.status === 'ok'
        ? await commit(
            file.name,
            editId,
            staged.data.descriptor.id,
            duplicateCount,
          )
        : refused(file.name, staged.failure);
    } catch (error) {
      return failed(file.name, error);
    }
  };

  return {
    importFile: ({ file }) => importFile(file),
    addApiKey: async ({ name, value }) => {
      try {
        const editId = createId();
        const staged = await connection.run((client) =>
          client('ResourcesStage', {
            protocolId,
            editId,
            requestId: createId(),
            request: {
              kind: 'secret',
              name: Redacted.make(name),
              value: Redacted.make(value),
            },
          }),
        );
        return staged.status === 'ok'
          ? await commit(name, editId, staged.data.descriptor.id, 0)
          : refused(name, staged.failure);
      } catch (error) {
        reportError(error, 'addApiKey');
        return refused(name, resourceFailure('unreachable'));
      }
    },
    replaceFile: async ({ resourceId, file }) => {
      const { assetManifest = {} } = protocol();
      const previous = Object.hasOwn(assetManifest, resourceId)
        ? assetManifest[resourceId]
        : undefined;
      if (previous === undefined || previous.type === 'apikey') {
        return refused(file.name, resourceFailure('notFound'));
      }
      const imported = await importFile(file, previous.type);
      if (imported.status === 'failed') return imported;
      const { status } = await Effect.runPromise(
        writer.apply({
          type: 'replaceResource',
          resourceId,
          replacementId: imported.resourceId,
        }),
      );
      return status === 'saved' || status === 'unchanged'
        ? imported
        : notSaved(file.name, status);
    },
  };
}
