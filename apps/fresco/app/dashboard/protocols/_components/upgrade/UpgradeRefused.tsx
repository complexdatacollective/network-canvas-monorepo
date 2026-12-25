import { Download, FileInput } from 'lucide-react';
import { type ReactNode, useRef } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { PROTOCOL_EXTENSION } from '~/fresco.config';
import type { MigrationRefusal } from '~/lib/protocol-draft/migrateForEditing';

import MigrationProblems from './MigrationProblems';
import UnchangedVersion, { type UpgradedVersion } from './UnchangedVersion';

const messages = defineMessages({
  title: {
    id: 'fresco.UpgradeRefused.title',
    defaultMessage: '“{name}” cannot be upgraded yet',
    description:
      'Title of the dialog shown when a protocol has problems that prevent its upgrade to the current protocol format. name is the name of the protocol.',
  },
  introduction: {
    id: 'fresco.UpgradeRefused.introduction',
    defaultMessage:
      'This protocol uses schema 8. It must be upgraded before you can edit it in Fresco, but the upgrade found problems that you must correct first. No draft was created.',
    description:
      'Explains why a protocol cannot be edited. A schema is a version of the protocol format. A draft is the version of a protocol that researchers edit.',
  },
  next: {
    id: 'fresco.UpgradeRefused.next',
    defaultMessage: 'What to do next',
    description:
      'Heading of the numbered steps that a researcher follows when a protocol cannot be upgraded.',
  },
  download: {
    id: 'fresco.UpgradeRefused.download',
    defaultMessage: 'Download this version',
    description:
      'Button that downloads the file of a published version of a protocol, and the first of the steps for a protocol that cannot be upgraded.',
  },
  correct: {
    id: 'fresco.UpgradeRefused.correct',
    defaultMessage: 'Correct the problems in Architect 8.',
    description:
      'The second step for a protocol that cannot be upgraded. Architect is the application where protocols are made; 8 is its version.',
  },
  load: {
    id: 'fresco.UpgradeRefused.load',
    defaultMessage: 'Load a corrected file',
    description:
      'Button that opens the file chooser, for the corrected file of a protocol that could not be upgraded.',
  },
  downloadStep: {
    id: 'fresco.UpgradeRefused.downloadStep',
    defaultMessage:
      'Download this version. You receive the protocol file of version {version, number}.',
    description:
      'The first step for a protocol that cannot be upgraded. It refers to the “Download this version” button.',
  },
  loadStep: {
    id: 'fresco.UpgradeRefused.loadStep',
    defaultMessage: 'Load the corrected file. Fresco then creates the draft.',
    description:
      'The last step for a protocol that cannot be upgraded. It refers to the “Load a corrected file” button.',
  },
  stillLive: {
    id: 'fresco.UpgradeRefused.stillLive',
    defaultMessage:
      '<strong>Version {version, number} is still live.</strong> {count, plural, =0 {New interviews can start as usual.} one {New interviews can start as usual, and its # interview is not affected.} other {New interviews can start as usual, and its # interviews are not affected.}}',
    description:
      'Reassures the researcher when a protocol could not be upgraded. The strong element is bold. Live means that new interviews use the version. count is the number of interviews of the version.',
  },
  unchanged: {
    id: 'fresco.UpgradeRefused.unchanged',
    defaultMessage:
      '<strong>Version {version, number} has not changed.</strong> {count, plural, =0 {} one {Its # interview is not affected.} other {Its # interviews are not affected.}}',
    description:
      'Reassures the researcher when an earlier version of a protocol, which new interviews do not use, could not be upgraded. The strong element is bold. count is the number of interviews of the version.',
  },
});

/** Why a version cannot be upgraded, and how a person can correct that. */
export default function UpgradeRefused({
  open,
  name,
  version,
  refusal,
  onDownload,
  onLoad,
  onClose,
  children,
}: Readonly<{
  open: boolean;
  name: string;
  version: UpgradedVersion;
  refusal: MigrationRefusal;
  onDownload: () => void;
  onLoad: (files: File[]) => void;
  onClose: () => void;
  /** Dialogs that open above this one. */
  children?: ReactNode;
}>) {
  const intl = useAppIntl();
  const chooser = useRef<HTMLInputElement>(null);
  return (
    <Dialog
      open={open}
      closeDialog={onClose}
      size="editor"
      title={intl.formatMessage(messages.title, { name })}
      description={intl.formatMessage(messages.introduction)}
      footer={
        <>
          <Button onClick={onClose}>
            {intl.formatMessage(commonMessages.close)}
          </Button>
          <Button
            icon={<FileInput aria-hidden />}
            onClick={() => chooser.current?.click()}
          >
            {intl.formatMessage(messages.load)}
          </Button>
          <Button
            color="primary"
            icon={<Download aria-hidden />}
            onClick={onDownload}
          >
            {intl.formatMessage(messages.download)}
          </Button>
        </>
      }
    >
      <input
        ref={chooser}
        type="file"
        hidden
        accept={PROTOCOL_EXTENSION}
        onChange={({ currentTarget }) => {
          const files = Array.from(currentTarget.files ?? []);
          // The same file can be chosen again after it was corrected.
          currentTarget.value = '';
          if (files.length > 0) onLoad(files);
        }}
      />
      <MigrationProblems refusal={refusal} />
      <Heading level="h3" className="text-base">
        {intl.formatMessage(messages.next)}
      </Heading>
      <ol className="mb-6 list-decimal space-y-1 ps-6">
        <li>
          {intl.formatMessage(messages.downloadStep, {
            version: version.versionNumber,
          })}
        </li>
        <li>{intl.formatMessage(messages.correct)}</li>
        <li>{intl.formatMessage(messages.loadStep)}</li>
      </ol>
      <UnchangedVersion
        message={version.isLive ? messages.stillLive : messages.unchanged}
        version={version}
      />
      {children}
    </Dialog>
  );
}
