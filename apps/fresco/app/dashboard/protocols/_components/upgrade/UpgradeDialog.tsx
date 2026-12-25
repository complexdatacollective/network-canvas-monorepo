'use client';

import { Suspense, useEffect, useEffectEvent, useRef, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  checkDataFile,
  createUpgradedDraft,
  type DataFile,
  listDataFiles,
  previewUpgrade,
} from '~/actions/upgradeProtocol';
import ProtocolEditorProviders from '~/app/dashboard/protocols/[lineageId]/_shell/ProtocolEditorProviders';
import { useIsMounted } from '~/hooks/useIsMounted';
import { useProtocolImport } from '~/hooks/useProtocolImport';
import type { MigrationRefusal } from '~/lib/protocol-draft/migrateForEditing';
import { versionFileUrl } from '~/lib/protocol-editing/downloadProtocol';

import { useDownloadFile } from '../useDownloadFile';
import { lostNamesMessages } from '../useLostNamesNotice';
import ConfirmUpgradeDialog, { type Upgrade } from './ConfirmUpgradeDialog';
import UnchangedVersion, { type UpgradedVersion } from './UnchangedVersion';
import UpgradeProgress, {
  type CheckedFile,
  type FileState,
} from './UpgradeProgress';
import UpgradeRefused from './UpgradeRefused';

const messages = defineMessages({
  title: {
    id: 'fresco.UpgradeDialog.title',
    defaultMessage: 'Upgrade “{name}”',
    description:
      'Title of the dialog that asks whether to upgrade a protocol to the current protocol format, so that it can be edited. name is the name of the protocol.',
  },
  introduction: {
    id: 'fresco.UpgradeDialog.introduction',
    defaultMessage:
      'This protocol uses schema 8, which cannot be edited in Fresco. If you continue, Fresco creates a draft that uses schema 9. You can preview the draft before you publish it.',
    description:
      'Explains why a protocol must be upgraded before it can be edited. A schema is a version of the protocol format. A draft is the version of a protocol that researchers edit and that no interview uses.',
  },
  live: {
    id: 'fresco.UpgradeDialog.live',
    defaultMessage:
      '<strong>Version {version, number} stays as it is.</strong> {count, plural, =0 {It remains live.} one {It remains live, and its # interview does not change.} other {It remains live, and its # interviews do not change.}}',
    description:
      'Says that the upgrade of a protocol does not affect the published version. The strong element is bold. Live means that new interviews use the version. count is the number of interviews of the version.',
  },
  earlier: {
    id: 'fresco.UpgradeDialog.earlier',
    defaultMessage:
      '<strong>Version {version, number} stays as it is.</strong> {count, plural, =0 {} one {Its # interview does not change.} other {Its # interviews do not change.}}',
    description:
      'Says that the upgrade of a protocol does not affect an earlier published version, which new interviews do not use. The strong element is bold. count is the number of interviews of the version.',
  },
  confirm: {
    id: 'fresco.UpgradeDialog.confirm',
    defaultMessage: 'Create the draft',
    description:
      'Button that upgrades a protocol to the current protocol format and creates a draft from the result.',
  },
});

type UpgradeDialogProps = Readonly<{
  lineageId: string;
  /** The name of the protocol. */
  name: string;
  fromVersion: UpgradedVersion;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The protocol has a draft, which this dialog or another person made. */
  onCreated: () => void;
}>;

/**
 * Upgrades a schema 8 version for editing. It reads the data files that the
 * upgrade needs, says what will change, and makes the draft only after the
 * person confirmed that. Keep it mounted while it is closed, because it can
 * still be importing a corrected file.
 */
export default function UpgradeDialog(props: UpgradeDialogProps) {
  return (
    <Suspense fallback={null}>
      <ProtocolEditorProviders>
        <UpgradeSteps {...props} />
      </ProtocolEditorProviders>
    </Suspense>
  );
}

type Step = Readonly<
  | { kind: 'checking'; files: readonly CheckedFile[]; hasStopped: boolean }
  | { kind: 'confirm'; upgrade: Upgrade; namesLost: boolean }
  | { kind: 'refused'; refusal: MigrationRefusal }
>;

const firstStep: Step = { kind: 'checking', files: [], hasStopped: false };

function UpgradeSteps({
  lineageId,
  name,
  fromVersion,
  open,
  onOpenChange,
  onCreated,
}: UpgradeDialogProps) {
  const intl = useAppIntl();
  const versionId = fromVersion.rowId;
  const [step, setStep] = useState<Step>(firstStep);
  const [storageReady, setStorageReady] = useState(false);
  /** What a person can repeat while the dialog is open. */
  const repeat = useRef<{
    all: () => void;
    file: (file: DataFile) => void;
  }>(null);
  const created = useEffectEvent(onCreated);

  useEffect(() => {
    if (!open) return undefined;
    let closed = false;
    const states = new Map<DataFile['assetId'], CheckedFile>();
    const show = (next: Step) => {
      if (!closed) setStep(next);
    };
    const showFiles = (hasStopped = false) =>
      show({ kind: 'checking', files: [...states.values()], hasStopped });
    const setFile = (file: DataFile, state: FileState) => {
      states.set(file.assetId, { ...file, state });
      showFiles();
    };

    const showPreview = async () => {
      const [outcome, { upgradeNotes }] = await Promise.all([
        previewUpgrade({ lineageId, versionId }),
        import('~/lib/protocol/protocolImportPipeline'),
      ]);
      if (closed) return;
      if (outcome.status === 'open') created();
      else if (outcome.status === 'refused') {
        show({ kind: 'refused', refusal: outcome.refusal });
      } else {
        const { preview, namesLost = false } = outcome;
        show({
          kind: 'confirm',
          upgrade: { notes: upgradeNotes(), preview },
          namesLost,
        });
      }
    };
    const check = async (files: readonly DataFile[]) => {
      for (const file of files) setFile(file, 'waiting');
      for (const file of files) {
        if (closed) return;
        setFile(file, 'reading');
        const { status } = await checkDataFile({
          lineageId,
          versionId,
          assetId: file.assetId,
        }).catch(() => ({ status: 'failed' as const }));
        setFile(file, status);
      }
      if (closed) return;
      if ([...states.values()].every(({ state }) => state === 'ok')) {
        await showPreview();
      }
    };
    const orStop = (work: Promise<void>) => {
      work.catch(() => showFiles(true));
    };
    const start = async () => {
      states.clear();
      show(firstStep);
      const listed = await listDataFiles({ lineageId, versionId });
      if (closed) return;
      setStorageReady(listed.storageReady);
      if (listed.status === 'refused') {
        show({ kind: 'refused', refusal: listed.refusal });
      } else {
        await check(listed.files);
      }
    };
    const all = () => orStop(start());
    repeat.current = { all, file: (file) => orStop(check([file])) };
    all();
    return () => {
      closed = true;
    };
  }, [open, lineageId, versionId]);

  const close = () => onOpenChange(false);
  const { download } = useDownloadFile();
  /** Whether a corrected file may still open its draft. */
  const mayOpenDraft = useRef(false);
  const { importProtocols, dialogs } = useProtocolImport({
    storageReady,
    onOpenDraft: () => {
      if (mayOpenDraft.current) onCreated();
    },
  });
  useEffect(
    () => () => {
      mayOpenDraft.current = false;
    },
    [],
  );
  // After this dialog is closed, the draft opens only if the person answers a
  // dialog of the import. That dialog can close before the draft exists.
  const isAsking = dialogs !== null;
  useEffect(() => {
    if (!open && !isAsking) return undefined;
    mayOpenDraft.current = true;
    return () => {
      if (!isAsking) mayOpenDraft.current = false;
    };
  }, [open, isAsking]);

  const isMounted = useIsMounted();

  const createDraft = async (authoringLocale: string) => {
    const outcome = await createUpgradedDraft({
      lineageId,
      versionId,
      authoringLocale,
    });
    if (outcome.status === 'refused') {
      setStep({ kind: 'refused', refusal: outcome.refusal });
    } else if (isMounted.current) {
      onCreated();
    }
  };

  // The dialogs of an import must stay when this one is closed, so they are
  // not inside it. Only one of them is shown at a time.
  const isShown = open && dialogs === null;

  return (
    <>
      <UpgradeProgress
        open={isShown && step.kind === 'checking'}
        name={name}
        files={step.kind === 'checking' ? step.files : []}
        hasStopped={step.kind === 'checking' && step.hasStopped}
        onRetryFile={(file) => repeat.current?.file(file)}
        onRetry={() => repeat.current?.all()}
        onCancel={close}
      />
      {step.kind === 'confirm' && (
        <ConfirmUpgradeDialog
          open={isShown}
          onCancel={close}
          title={intl.formatMessage(messages.title, { name })}
          introduction={
            <>
              <Paragraph>{intl.formatMessage(messages.introduction)}</Paragraph>
              <UnchangedVersion
                message={fromVersion.isLive ? messages.live : messages.earlier}
                version={fromVersion}
              />
              {step.namesLost && (
                <Alert variant="warning">
                  <AlertTitle>
                    {intl.formatMessage(lostNamesMessages.title)}
                  </AlertTitle>
                  <AlertDescription>
                    {intl.formatMessage(lostNamesMessages.description)}
                  </AlertDescription>
                </Alert>
              )}
            </>
          }
          upgrade={step.upgrade}
          confirmLabel={intl.formatMessage(messages.confirm)}
          onConfirm={createDraft}
        />
      )}
      {step.kind === 'refused' && (
        <UpgradeRefused
          open={isShown}
          name={name}
          version={fromVersion}
          refusal={step.refusal}
          onDownload={() =>
            void download(
              versionFileUrl(versionId, { withoutMissingFiles: true }),
              name,
            )
          }
          onLoad={(files) => importProtocols(files, { lineageId, name })}
          onClose={close}
        />
      )}
      {dialogs}
    </>
  );
}
