'use client';

import { createId } from '@paralleldrive/cuid2';
import { queue, type QueueObject } from 'async';
import { type ReactNode, useCallback, useLayoutEffect, useRef } from 'react';

import {
  createAppIntl,
  createMessageError,
  defineMessages,
  formatMessageError,
} from '@codaco/app-i18n/messages';
import { AppErrorMessage, AppMessage } from '@codaco/app-i18n/react';
import Spinner from '@codaco/fresco-ui/Spinner';
import { useToast } from '@codaco/fresco-ui/Toast';
import { ensureError } from '@codaco/shared-consts';
import {
  importNextVersion,
  importProtocol,
  inspectImport,
} from '~/actions/importProtocol';
import { cleanupUploadedFiles } from '~/actions/protocols';
import { storageMessages } from '~/app/dashboard/protocols/_components/storageMessages';
import {
  calculateImportProgress,
  type ImportPhase,
} from '~/components/ProtocolImport/calculateImportProgress';
import ImportToastContent from '~/components/ProtocolImport/ImportToastContent';
import { useImportQuestions } from '~/components/ProtocolImport/useImportQuestions';
import { APP_SUPPORTED_SCHEMA_VERSIONS } from '~/fresco.config';
import { useIsMounted } from '~/hooks/useIsMounted';
import {
  captureClientEvent,
  captureClientException,
} from '~/lib/posthog-client';
import { type ProtocolValidationError } from '~/lib/protocol/validateImportedProtocol';
import { uploadAssets } from '~/lib/uploadAssets';
import { fileAsArrayBuffer } from '~/utils/protocolImport';
import { getProtocolSizeError } from '~/utils/protocolSize';

import { filesToImport, hashFiles } from './importFiles';

const messages = defineMessages({
  operationalFailure: {
    id: 'fresco.protocolImport.operationalFailure',
    defaultMessage:
      'The protocol could not be imported. Check your connection and storage configuration, then try again.',
    description:
      'Retry guidance for lookup, storage, or persistence failures after reading a protocol; does not claim that the protocol file is invalid.',
  },
  protocolMismatch: {
    id: 'fresco.protocolImport.protocolMismatch',
    defaultMessage:
      'The uploaded protocol file did not match the requested file.',
    description:
      'Error in the protocol import toast when the file reported back by storage after upload has a different name from the protocol file the researcher chose.',
  },

  importedName: {
    id: 'fresco.protocolImport.importedName',
    defaultMessage: '{name} has been imported.',
    description:
      'Body of the success toast after a protocol file has been imported. name is the protocol file name without the .netcanvas extension.',
  },

  validationFailed: {
    id: 'fresco.protocolImport.validation.validationFailed',
    defaultMessage:
      'The protocol is invalid. Please check the protocol structure.',
    description:
      'Error in the protocol import toast when the protocol inside the imported file fails validation against the protocol format.',
  },

  missingDependencies: {
    id: 'fresco.protocolImport.validation.missingDependencies',
    defaultMessage: 'Migration failed: missing {dependencies}.',
    description:
      'Error in the protocol import toast when upgrading an older protocol to the supported format fails because required items are absent. dependencies is a list of the missing items.',
  },

  unsupportedVersion: {
    id: 'fresco.protocolImport.validation.unsupportedVersion',
    defaultMessage:
      'Protocol version not supported. Fresco supports {count, plural, one {version} other {versions}} {versions}.',
    description:
      "Error in the protocol import toast when the protocol's schema version is not one this Fresco can import. count is how many versions are supported; versions is the list of supported schema version numbers.",
  },

  invalidProtocol: {
    id: 'fresco.protocolImport.validation.invalidProtocol',
    defaultMessage: 'The uploaded file does not contain a valid protocol.',
    description:
      'Error in the protocol import toast when the chosen file does not contain a protocol at all, for example when it is not a Network Canvas protocol file.',
  },

  protocolImportedSuccessfully: {
    id: 'fresco.hooks.useProtocolImport.protocolImportedSuccessfully',
    defaultMessage: 'Protocol imported successfully',
    description:
      'Title of the success toast shown after a protocol file has been imported on the Protocols page.',
  },
  alreadyHere: {
    id: 'fresco.hooks.useProtocolImport.alreadyHere',
    defaultMessage: 'Already here',
    description:
      'Title of the notice shown when a researcher imports a protocol file that is identical to a stored protocol. Nothing was imported.',
  },
  alreadyHereAs: {
    id: 'fresco.hooks.useProtocolImport.alreadyHereAs',
    defaultMessage:
      '“{file}” is the same as version {version, number} of “{name}”, so it was not imported again.',
    description:
      'Notice shown when a researcher imports a protocol file that is identical to a stored protocol. file is the name of the file; name and version identify the stored protocol.',
  },
  sameContentHere: {
    id: 'fresco.hooks.useProtocolImport.sameContentHere',
    defaultMessage:
      'A schema 8 protocol with the same content as “{file}” is stored already, so the file was not imported.',
    description:
      'Notice shown when a researcher imports a protocol file in the older schema 8 format, whose content is identical to a stored protocol. file is the name of the file.',
  },
  draftReplaced: {
    id: 'fresco.hooks.useProtocolImport.draftReplaced',
    defaultMessage: '“{file}” is now the draft of “{name}”.',
    description:
      'Body of the notice shown after a protocol file was imported as the next version of a stored protocol. A draft is the version of a protocol that researchers edit and that no interview uses. file is the name of the file; name is the name of the stored protocol.',
  },
  draftReplacedWithCopy: {
    id: 'fresco.hooks.useProtocolImport.draftReplacedWithCopy',
    defaultMessage:
      '“{file}” is now the draft of “{name}”. The changes in the previous draft were saved as “{copy}”.',
    description:
      'Body of the notice shown after a protocol file was imported as the next version of a stored protocol whose draft had unpublished changes. file is the name of the file; name is the name of the stored protocol; copy is the name of the new protocol that contains the earlier changes.',
  },
  heldByOther: {
    id: 'fresco.hooks.useProtocolImport.heldByOther',
    defaultMessage:
      '{username} is editing “{name}”. Import the file again when they finish editing.',
    description:
      'Error when a protocol file cannot become the draft of a stored protocol, because another researcher is editing that protocol. username is the full user name of that researcher; name is the name of the stored protocol.',
  },
  heldByYou: {
    id: 'fresco.hooks.useProtocolImport.heldByYou',
    defaultMessage:
      'You are editing “{name}” in another tab. Finish editing in that tab, then import the file again.',
    description:
      'Error when a protocol file cannot become the draft of a stored protocol, because the same researcher has that protocol open for editing in another browser tab. name is the name of the stored protocol.',
  },
});

function getValidationErrorMessage(
  validationError: ProtocolValidationError,
): string {
  switch (validationError.error) {
    case 'invalid-object':
      return createMessageError(messages.invalidProtocol);
    case 'unsupported-version':
      return createMessageError(messages.unsupportedVersion, {
        count: APP_SUPPORTED_SCHEMA_VERSIONS.length,
        versions: { list: APP_SUPPORTED_SCHEMA_VERSIONS.map(String) },
      });
    case 'missing-dependencies':
      return createMessageError(messages.missingDependencies, {
        dependencies: { list: validationError.missingDependencies },
      });
    case 'validation-failed':
      return createMessageError(messages.validationFailed);
    default: {
      const unhandled: never = validationError;
      throw new Error('Unhandled protocol validation error', {
        cause: unhandled,
      });
    }
  }
}

const loadImportPipeline = () =>
  import('~/lib/protocol/protocolImportPipeline');

type ImportPipeline = Awaited<ReturnType<typeof loadImportPipeline>>;

/** The stored protocol that a file is loaded for. */
type ImportTarget = Readonly<{ lineageId: string; name: string }>;

type ImportJob = {
  file: File;
  toastId: string;
  target?: ImportTarget;
  requestIdFor: RequestIdFor;
};

/** Gives one id for each answer of the person about one chosen file. */
type RequestIdFor = (answer: string) => string;

/**
 * An attempt that is made again sends the same id, so that Fresco recognises
 * an import whose response was lost.
 */
const createRequestIds = (): RequestIdFor => {
  const ids = new Map<string, string>();
  return (answer) => {
    const id = ids.get(answer) ?? createId();
    ids.set(answer, id);
    return id;
  };
};

function generateJobId(): string {
  return `import-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Imports protocol files, one toast each. Dialogs ask how to import a file that
 * resembles a stored protocol, and say what a file lacks. An import continues
 * after its page was left, but then it does not open a draft.
 */
export const useProtocolImport = ({
  storageReady,
  onOpenDraft,
}: {
  /** Without storage, only a protocol that has no files can be imported. */
  storageReady: boolean;
  /** Opens the draft of an incomplete file, or of a file with a target. */
  onOpenDraft?: (lineageId: string) => void;
}) => {
  const { add, update, close } = useToast();
  const isMounted = useIsMounted();
  const { askHowToImport, askToUpgrade, tellProblems, isAsking } =
    useImportQuestions({ onOpenDraft });
  const activeJobs = useRef<Set<string>>(new Set());
  // Store refs to toast manager functions so the queue callback can access them
  // without being recreated when toast manager changes
  const toastRef = useRef({ add, update, close });
  useLayoutEffect(() => {
    toastRef.current = { add, update, close };
  });

  const addImportToast = useCallback((toastId: string, fileName: string) => {
    toastRef.current.add({
      id: toastId,
      title: fileName,
      description: <ImportToastContent phase="parsing" progress={0} />,
      icon: <Spinner size="xs" />,
      timeout: 0,
    });
  }, []);

  const updateToastPhase = (
    toastId: string,
    phase: ImportPhase,
    {
      phaseProgress = 0,
      error,
      onRetry,
      description,
    }: {
      phaseProgress?: number;
      error?: string | null;
      onRetry?: () => void;
      description?: ReactNode;
    } = {},
  ) => {
    const progress = calculateImportProgress(phase, phaseProgress);
    const { update: toastUpdate } = toastRef.current;

    if (phase === 'complete') {
      toastUpdate(toastId, {
        variant: 'success',
        title: <AppMessage message={messages.protocolImportedSuccessfully} />,
        description,
        icon: null,
        timeout: 5000,
      });
      return;
    }

    if (phase === 'error') {
      toastUpdate(toastId, {
        variant: 'destructive',
        icon: null,
        description: (
          <ImportToastContent
            phase={phase}
            progress={progress}
            error={error}
            onRetry={onRetry}
          />
        ),
        timeout: 0,
      });
      return;
    }

    toastUpdate(toastId, {
      description: <ImportToastContent phase={phase} progress={progress} />,
    });
  };

  // The queue outlives renders, so its worker calls the latest `processJob`,
  // which the layout effect below hands over before any import can start.
  const processJobRef = useRef<((job: ImportJob) => Promise<void>) | null>(
    null,
  );

  // Built on the first import rather than during render, which would build and
  // discard a queue on every render to keep the first one.
  const jobQueue = useRef<QueueObject<ImportJob> | null>(null);

  const startImport = useCallback(
    ({ file, target, requestIdFor }: Omit<ImportJob, 'toastId'>) => {
      const sizeError = getProtocolSizeError(file, createMessageError);
      if (sizeError) {
        toastRef.current.add({
          id: generateJobId(),
          variant: 'destructive',
          title: file.name,
          description: <AppErrorMessage error={sizeError} />,
          timeout: 0,
        });
        return;
      }

      const jobAlreadyExists = activeJobs.current.has(file.name);

      if (jobAlreadyExists) {
        // eslint-disable-next-line no-console -- nothing on the page says that the file was skipped
        console.warn(`Skipping duplicate job: ${file.name}`);
        return;
      }

      activeJobs.current.add(file.name);

      const toastId = generateJobId();
      addImportToast(toastId, file.name);

      jobQueue.current ??= queue(
        async (job: ImportJob) => processJobRef.current?.(job),
        2,
      );
      jobQueue.current
        .push({ file, toastId, target, requestIdFor })
        .catch((error) => {
          // eslint-disable-next-line no-console -- nothing on the page reports a failure of the queue itself
          console.log('jobQueue error', error);
        });
    },
    [addImportToast],
  );

  /** With a target, each file becomes the draft of that protocol. */
  const importProtocols = useCallback(
    (files: File[], target?: ImportTarget) => {
      for (const file of files) {
        startImport({ file, target, requestIdFor: createRequestIds() });
      }
    },
    [startImport],
  );

  const processJob = async ({
    file,
    toastId: firstToastId,
    target,
    requestIdFor,
  }: ImportJob) => {
    const fileName = file.name;
    const protocolName = fileName.replace(/\.netcanvas$/i, '');
    let toastId = firstToastId;

    const retryThisFile = () => {
      toastRef.current.close(toastId);
      startImport({ file, target, requestIdFor });
    };

    /** Nothing happens while a dialog waits for an answer. */
    const withoutToast = async <T,>(answering: Promise<T | null>) => {
      toastRef.current.close(toastId);
      const answer = await answering;
      if (answer !== null) {
        toastId = generateJobId();
        addImportToast(toastId, fileName);
      }
      return answer;
    };

    // Storage keys of every blob uploaded during this attempt, so they can be
    // cleaned up on a best-effort basis if the import fails partway through.
    const uploadedKeys: string[] = [];
    const deleteUploads = () => {
      if (uploadedKeys.length > 0) void cleanupUploadedFiles(uploadedKeys);
    };

    const showThatItIsHere = (stored?: {
      name: string;
      versionNumber: number;
    }) =>
      toastRef.current.update(toastId, {
        variant: 'info',
        icon: null,
        title: <AppMessage message={messages.alreadyHere} />,
        description: stored ? (
          <AppMessage
            message={messages.alreadyHereAs}
            values={{
              file: fileName,
              name: stored.name,
              version: stored.versionNumber,
            }}
          />
        ) : (
          <AppMessage
            message={messages.sameContentHere}
            values={{ file: fileName }}
          />
        ),
        timeout: 0,
      });

    const saveAsNextVersion = async (
      { lineageId, name }: ImportTarget,
      {
        protocol,
        files,
        notes,
        canBeSeparate,
      }: Pick<Parameters<typeof importNextVersion>[0], 'protocol' | 'files'> & {
        notes: ImportPipeline['upgradeNotes'];
        canBeSeparate: boolean;
      },
    ) => {
      const save = (authoringLocale?: string) =>
        importNextVersion({
          protocol,
          files,
          lineageId,
          requestId: requestIdFor(JSON.stringify([lineageId, authoringLocale])),
          authoringLocale,
        });
      let outcome = await save();
      if (outcome.status === 'needsMigration') {
        const authoringLocale = await withoutToast(
          askToUpgrade({
            fileName,
            upgrade: {
              notes: notes(),
              preview: outcome.preview,
            },
          }),
        );
        if (authoringLocale === null) {
          deleteUploads();
          return;
        }
        updateToastPhase(toastId, 'saving');
        outcome = await save(authoringLocale);
      }
      if (outcome.status === 'held') {
        deleteUploads();
        updateToastPhase(toastId, 'error', {
          error: createMessageError(
            outcome.isYou ? messages.heldByYou : messages.heldByOther,
            { name, username: outcome.username },
          ),
          onRetry: retryThisFile,
        });
        return;
      }
      if (outcome.status === 'refused') {
        deleteUploads();
        toastRef.current.close(toastId);
        tellProblems({
          kind: 'refused',
          name: protocolName,
          refusal: outcome.refusal,
          canBeSeparate,
        });
        return;
      }
      if (outcome.status !== 'draftReplaced' && outcome.status !== 'repeated') {
        throw new Error(`The protocol was refused: ${outcome.status}`);
      }
      // The earlier attempt already used the files that it uploaded itself.
      if (outcome.status === 'repeated') deleteUploads();
      const { savedCopy, missing } = outcome;
      updateToastPhase(toastId, 'complete', {
        description: (
          <AppMessage
            message={
              savedCopy
                ? messages.draftReplacedWithCopy
                : messages.draftReplaced
            }
            values={{ file: fileName, name, copy: savedCopy?.name ?? '' }}
          />
        ),
      });
      if (missing.files.length > 0 || missing.issues.length > 0) {
        tellProblems({
          kind: 'draft',
          name,
          lineageId,
          missing,
          protocol,
        });
      } else if (target && isMounted.current) {
        onOpenDraft?.(lineageId);
      }
    };

    try {
      // Phase: Parsing
      updateToastPhase(toastId, 'parsing');
      const fileArrayBuffer = await fileAsArrayBuffer(file, createMessageError);
      const pipeline = await loadImportPipeline();
      const { reader, protocolJson } =
        await pipeline.readProtocolArchive(fileArrayBuffer);

      updateToastPhase(toastId, 'validating');
      const validationResult = await pipeline.validateProtocolForImport(
        protocolJson,
        protocolName,
      );

      if (!validationResult.success) {
        const errorMessage = getValidationErrorMessage(validationResult);
        updateToastPhase(toastId, 'error', {
          error: errorMessage,
          onRetry: retryThisFile,
        });
        return;
      }

      const validatedProtocol = validationResult.protocol;

      // Phase: Extracting assets
      //
      // The archive's own manifest resolves the media, because its `source`
      // values are the only ones that describe entries in this zip; the
      // validated document supplies what gets stored against them.
      updateToastPhase(toastId, 'extracting-assets');
      const { assets, missingAssets } = await reader.readAssets();
      const { hashedFiles, missingIds } = await hashFiles(
        validatedProtocol,
        assets,
        missingAssets,
      );

      // Phase: Checking duplicates
      updateToastPhase(toastId, 'checking-duplicates');
      const inspection = await inspectImport({
        protocol: validatedProtocol,
        files: [
          ...hashedFiles.map(({ assetId, sha256 }) => ({ assetId, sha256 })),
          ...missingIds.map((assetId) => ({ assetId, missing: true as const })),
        ],
      });
      if (inspection.status === 'alreadyHere') {
        showThatItIsHere(inspection);
        return;
      }
      if (inspection.status === 'filesMissing') {
        captureClientEvent('ProtocolImportFailed', {
          reason: 'missingNamedAsset',
        });
        toastRef.current.close(toastId);
        tellProblems({
          kind: 'filesMissing',
          name: protocolName,
          files: inspection.files,
        });
        return;
      }
      if (inspection.status === 'invalid') {
        throw new Error('The protocol was refused: invalid');
      }

      const candidates =
        inspection.status === 'new' ? [] : inspection.candidates;
      const canBeSeparate =
        inspection.status !== 'resembles' || inspection.canBeSeparate;
      const choice = target
        ? ({ kind: 'nextVersion', ...target } as const)
        : candidates.length === 0
          ? ({ kind: 'separate' } as const)
          : await withoutToast(
              askHowToImport({
                fileName,
                candidates,
                canBeSeparate,
              }),
            );
      if (choice === null) return;

      const { filesToUpload } = inspection;
      const newFiles = hashedFiles.filter(({ assetId }) =>
        filesToUpload.includes(assetId),
      );

      if (!storageReady && newFiles.length > 0) {
        updateToastPhase(toastId, 'error', {
          error: createMessageError(storageMessages.noStorage),
        });
        return;
      }

      // Phase: Uploading protocol
      //
      // Only a published version keeps the file that it was imported from.
      let originalFileKey: string | undefined;
      if (
        storageReady &&
        choice.kind === 'separate' &&
        inspection.status !== 'draftOnly'
      ) {
        updateToastPhase(toastId, 'uploading-protocol');
        const [uploadedOriginalFile] = await uploadAssets(
          [file],
          (phaseProgress) => {
            updateToastPhase(toastId, 'uploading-protocol', { phaseProgress });
          },
        );
        if (uploadedOriginalFile) uploadedKeys.push(uploadedOriginalFile.key);
        if (uploadedOriginalFile?.name !== file.name) {
          throw new Error(createMessageError(messages.protocolMismatch));
        }
        originalFileKey = uploadedOriginalFile.key;
      }

      // Phase: Uploading assets
      updateToastPhase(toastId, 'uploading-assets');

      const uploadedAssetFiles = newFiles.length
        ? await uploadAssets(
            newFiles.map(({ file: newFile }) => newFile),
            (progress) => {
              updateToastPhase(toastId, 'uploading-assets', {
                phaseProgress: progress,
              });
            },
          )
        : [];

      uploadedKeys.push(
        ...uploadedAssetFiles.map((uploadedFile) => uploadedFile.key),
      );

      const files = filesToImport({
        hashedFiles,
        missingIds,
        newFiles,
        uploaded: uploadedAssetFiles,
      });

      // Phase: Saving
      updateToastPhase(toastId, 'saving');

      if (choice.kind === 'nextVersion') {
        await saveAsNextVersion(choice, {
          protocol: validatedProtocol,
          files,
          notes: pipeline.upgradeNotes,
          canBeSeparate,
        });
        return;
      }

      const outcome = await importProtocol({
        protocol: validatedProtocol,
        files,
        target: {
          kind: 'separate',
          requestId: requestIdFor('separate'),
          originalFileKey,
        },
      });
      if (outcome.status === 'alreadyHere' || outcome.status === 'hashTaken') {
        deleteUploads();
        showThatItIsHere(
          outcome.status === 'alreadyHere' ? outcome : undefined,
        );
        return;
      }
      if (outcome.status === 'draftCreated') {
        if (outcome.repeated) deleteUploads();
        // The dialog says that the import succeeded, and what the file lacks.
        toastRef.current.close(toastId);
        tellProblems({
          kind: 'draft',
          name: outcome.name,
          lineageId: outcome.lineageId,
          missing: outcome.missing,
          protocol: validatedProtocol,
        });
        return;
      }
      if (outcome.status !== 'imported') {
        throw new Error(`The protocol was refused: ${outcome.status}`);
      }

      // Phase: Complete
      updateToastPhase(toastId, 'complete', {
        description: (
          <AppMessage
            message={messages.importedName}
            values={{ name: protocolName }}
          />
        ),
      });

      return;
    } catch (e) {
      const error = ensureError(e);
      const { refusalKind, protocolFileError, reportableError } =
        await loadImportPipeline().then(
          (pipeline) => pipeline.classifyImportError(error),
          () => ({
            refusalKind: null,
            protocolFileError: null,
            reportableError: error,
          }),
        );
      if (refusalKind !== null) {
        captureClientEvent('ProtocolImportFailed', { reason: refusalKind });
      }
      if (reportableError) {
        captureClientException(reportableError);
      }

      // Best-effort cleanup of any blobs uploaded before the failure, so a
      // failed import doesn't leave orphaned files in storage.
      deleteUploads();

      updateToastPhase(toastId, 'error', {
        error:
          formatMessageError(error.message, createAppIntl({ locale: 'en' })) ===
          undefined
            ? protocolFileError
              ? createMessageError(
                  protocolFileError.descriptor,
                  protocolFileError.values,
                )
              : createMessageError(messages.operationalFailure)
            : error.message,
        onRetry: retryThisFile,
      });

      return;
    } finally {
      activeJobs.current.delete(fileName);
    }
  };

  useLayoutEffect(() => {
    processJobRef.current = processJob;
  });

  return { importProtocols, isAsking };
};
