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
import {
  captureClientEvent,
  captureClientException,
} from '~/lib/posthog-client';
import { type ProtocolValidationError } from '~/lib/protocol/validateImportedProtocol';
import { uploadAssets } from '~/lib/uploadAssets';
import type { ImportFile } from '~/schemas/protocol';
import {
  fileAsArrayBuffer,
  missingFiles,
  protocolFiles,
  sha256Of,
} from '~/utils/protocolImport';
import { getProtocolSizeError } from '~/utils/protocolSize';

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

  copyAssetUploadFailed: {
    id: 'fresco.hooks.useProtocolImport.copyAssetUploadFailed',
    defaultMessage: 'Asset upload failed',
    description:
      "Error in the protocol import toast when one of the protocol's media files (assets) is missing from the results returned after uploading to storage.",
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

/** The stored protocol that a file is loaded for. */
type ImportTarget = Readonly<{ lineageId: string; name: string }>;

type ImportJob = { file: File; toastId: string; target?: ImportTarget };

function generateJobId(): string {
  return `import-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Imports protocol files, one toast each. Render `dialogs`: they ask how to
 * import a file that resembles a stored protocol, and say what a file lacks.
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
  const { askHowToImport, askToUpgrade, tellProblems, dialogs } =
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

  /** With a target, each file becomes the draft of that protocol. */
  const importProtocols = useCallback(
    (files: File[], target?: ImportTarget) => {
      files.forEach((file) => {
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
          // eslint-disable-next-line no-console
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
        jobQueue.current.push({ file, toastId, target }).catch((error) => {
          // eslint-disable-next-line no-console
          console.log('jobQueue error', error);
        });
      });
    },
    [addImportToast],
  );

  const processJob = async ({
    file,
    toastId: firstToastId,
    target,
  }: ImportJob) => {
    const fileName = file.name;
    const protocolName = fileName.replace(/\.netcanvas$/i, '');
    let toastId = firstToastId;

    const retryThisFile = () => {
      toastRef.current.close(toastId);
      importProtocols([file], target);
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
      const missingIds = missingFiles(validatedProtocol, missingAssets);
      const hashedFiles: (ReturnType<typeof protocolFiles>[number] & {
        sha256: string | null;
      })[] = [];
      // One at a time, because each is wholly in memory while it is hashed.
      for (const each of protocolFiles(validatedProtocol, assets)) {
        hashedFiles.push({ ...each, sha256: await sha256Of(each.file) });
      }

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
      const choice = target
        ? ({ kind: 'nextVersion', ...target } as const)
        : candidates.length === 0
          ? ({ kind: 'separate' } as const)
          : await withoutToast(
              askHowToImport({
                fileName,
                candidates,
                canBeSeparate:
                  inspection.status !== 'resembles' || inspection.canBeSeparate,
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

      const files = hashedFiles.map((each): ImportFile => {
        const { assetId, sha256 } = each;
        // Fresco recognises a file by its hash, so it asks for one without.
        if (sha256 !== null && !filesToUpload.includes(assetId)) {
          return { source: 'stored', assetId, sha256 };
        }
        // By position, because two resources can have files with the same name.
        const uploadedAsset = uploadedAssetFiles[newFiles.indexOf(each)];
        if (!uploadedAsset) {
          throw new Error(createMessageError(messages.copyAssetUploadFailed));
        }
        const { key, size } = uploadedAsset;
        return { source: 'uploaded', assetId, key, size };
      });
      files.push(
        ...missingIds.map((assetId): ImportFile => ({
          source: 'missing',
          assetId,
        })),
      );

      // Phase: Saving
      updateToastPhase(toastId, 'saving');

      if (choice.kind === 'nextVersion') {
        const { lineageId, name } = choice;
        const requestId = createId();
        const save = (authoringLocale?: string) =>
          importNextVersion({
            protocol: validatedProtocol,
            files,
            lineageId,
            requestId,
            authoringLocale,
          });
        let outcome = await save();
        if (outcome.status === 'needsMigration') {
          const authoringLocale = await withoutToast(
            askToUpgrade({
              fileName,
              upgrade: {
                notes: pipeline.upgradeNotes(),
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
          });
          return;
        }
        if (
          outcome.status !== 'draftReplaced' &&
          outcome.status !== 'repeated'
        ) {
          throw new Error(`The protocol was refused: ${outcome.status}`);
        }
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
            protocol: validatedProtocol,
          });
        } else if (target) {
          onOpenDraft?.(lineageId);
        }
        return;
      }

      const outcome = await importProtocol({
        protocol: validatedProtocol,
        files,
        target: { kind: 'separate', requestId: createId(), originalFileKey },
      });
      if (outcome.status === 'alreadyHere' || outcome.status === 'hashTaken') {
        deleteUploads();
        showThatItIsHere(
          outcome.status === 'alreadyHere' ? outcome : undefined,
        );
        return;
      }
      if (outcome.status === 'draftCreated') {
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

  return { importProtocols, dialogs };
};
