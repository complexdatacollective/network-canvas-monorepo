'use client';

import { FileX2 } from 'lucide-react';
import type { ReactNode } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { useLanguageName } from '@codaco/protocol-builder/display/useLanguageName';
import { describeProtocolProblems } from '@codaco/protocol-builder/issues/describeProtocolProblems';
import ProblemPlaces from '@codaco/protocol-builder/issues/ProblemPlaces';
import type { MigrationRefusal } from '~/lib/protocol-draft/migrateForEditing';
import type {
  Missing,
  MissingFile,
} from '~/lib/protocol-import/resolveResources';

import ChangeList from './upgrade/ChangeList';
import MigrationProblems from './upgrade/MigrationProblems';

const messages = defineMessages({
  draftTitle: {
    id: 'fresco.ImportProblemsDialog.draftTitle',
    defaultMessage: '“{name}” was imported as a draft',
    description:
      'Title of the dialog shown after an incomplete protocol file was imported. A draft is the version of a protocol that researchers edit and that no interview uses. name is the name of the protocol.',
  },
  draftIntroduction: {
    id: 'fresco.ImportProblemsDialog.draftIntroduction',
    defaultMessage:
      'The protocol file is not complete. You cannot publish the draft until you correct the following problems.',
    description:
      'Introduces the list of files that are missing, and the number of other problems, in a protocol that was imported as a draft.',
  },
  notImportedTitle: {
    id: 'fresco.ImportProblemsDialog.notImportedTitle',
    defaultMessage: '“{name}” was not imported',
    description:
      'Title of the dialog shown when a protocol file could not be imported. name is the name of the protocol.',
  },
  notImportedIntroduction: {
    id: 'fresco.ImportProblemsDialog.notImportedIntroduction',
    defaultMessage:
      'The protocol uses schema 8, and some of its files are missing. Fresco can import a schema 8 protocol only when all of its files are included. Export the protocol from Architect again, then import the new file.',
    description:
      'Explains why a protocol file could not be imported. Schema 8 is an older version of the protocol format. Architect is the application where protocols are made. A list of the missing files follows.',
  },
  refusedIntroduction: {
    id: 'fresco.ImportProblemsDialog.refusedIntroduction',
    defaultMessage:
      'The protocol uses schema 8, and it could not be upgraded to the schema that Fresco uses for drafts. You can import the file as a separate protocol instead, which does not need an upgrade.',
    description:
      'Explains why a protocol file could not become the next version of a stored protocol. A schema is a version of the protocol format.',
  },
  refusedOnlyNextVersion: {
    id: 'fresco.ImportProblemsDialog.refusedOnlyNextVersion',
    defaultMessage:
      'The protocol uses schema 8, and it could not be upgraded to the schema that Fresco uses for drafts. Correct the protocol in Architect, then import the corrected file.',
    description:
      'Explains why a protocol file could not become the next version of a stored protocol, when the file cannot be imported as a separate protocol either. A schema is a version of the protocol format. Architect is the application where protocols are made. A list of what needs to be corrected follows.',
  },
  missingFiles: {
    id: 'fresco.ImportProblemsDialog.missingFiles',
    defaultMessage: 'Missing files',
    description:
      'Heading of the list of images, videos and other files that a protocol uses but that its protocol file does not contain.',
  },
  otherProblems: {
    id: 'fresco.ImportProblemsDialog.otherProblems',
    defaultMessage:
      '{count, plural, one {The content of the protocol has # problem.} other {The content of the protocol has # problems.}}',
    description:
      'Follows the list of missing files of an imported protocol, or replaces it when no file is missing. count is the number of problems in the content of the protocol, such as an empty prompt.',
  },
  openDraft: {
    id: 'fresco.ImportProblemsDialog.openDraft',
    defaultMessage: 'Open the draft',
    description:
      'Button that opens the draft of an imported protocol, so that its problems can be corrected.',
  },
});

export type ImportProblems = Readonly<
  { name: string } & (
    | {
        kind: 'draft';
        lineageId: string;
        missing: Missing;
        /** The document that the paths of the problems refer to. */
        protocol: unknown;
      }
    | { kind: 'filesMissing'; files: readonly MissingFile[] }
    | {
        kind: 'refused';
        refusal: MigrationRefusal;
        /** Whether the file can be imported as a separate protocol instead. */
        canBeSeparate: boolean;
      }
  )
>;

/** What an imported file lacks, or why it was not imported. */
export default function ImportProblemsDialog({
  open,
  problems,
  onOpenDraft,
  onClose,
  onExitComplete,
}: Readonly<{
  open: boolean;
  problems: ImportProblems;
  /** Without it, the draft can be opened only later. */
  onOpenDraft?: (lineageId: string) => void;
  onClose: () => void;
  onExitComplete?: () => void;
}>) {
  const intl = useAppIntl();
  const { name, kind } = problems;

  const footer = (action?: ReactNode) => (
    <>
      <Button color={action ? 'default' : 'primary'} onClick={onClose}>
        {intl.formatMessage(commonMessages.close)}
      </Button>
      {action}
    </>
  );
  const shared = { open, closeDialog: onClose, onExitComplete };

  if (kind === 'refused') {
    return (
      <Dialog
        {...shared}
        title={intl.formatMessage(messages.notImportedTitle, { name })}
        footer={footer()}
      >
        <Paragraph>
          {intl.formatMessage(
            problems.canBeSeparate
              ? messages.refusedIntroduction
              : messages.refusedOnlyNextVersion,
          )}
        </Paragraph>
        <MigrationProblems refusal={problems.refusal} />
      </Dialog>
    );
  }
  if (kind === 'filesMissing') {
    return (
      <Dialog
        {...shared}
        title={intl.formatMessage(messages.notImportedTitle, { name })}
        footer={footer()}
      >
        <Paragraph>
          {intl.formatMessage(messages.notImportedIntroduction)}
        </Paragraph>
        <MissingFiles files={problems.files} />
      </Dialog>
    );
  }
  const { files, issues } = problems.missing;
  return (
    <Dialog
      {...shared}
      title={intl.formatMessage(messages.draftTitle, { name })}
      footer={footer(
        onOpenDraft && (
          <Button
            color="primary"
            onClick={() => onOpenDraft(problems.lineageId)}
          >
            {intl.formatMessage(messages.openDraft)}
          </Button>
        ),
      )}
    >
      <Paragraph>{intl.formatMessage(messages.draftIntroduction)}</Paragraph>
      {files.length > 0 && <MissingFiles files={files} />}
      {issues.length > 0 && (
        <ContentProblems protocol={problems.protocol} issues={issues} />
      )}
    </Dialog>
  );
}

function ContentProblems({
  protocol,
  issues,
}: Readonly<{ protocol: unknown; issues: Missing['issues'] }>) {
  const intl = useAppIntl();
  const languageName = useLanguageName();
  const places = describeProtocolProblems(
    protocol,
    issues,
    intl,
    languageName,
    'Fresco',
    false,
  );
  return (
    <>
      <Paragraph>
        {intl.formatMessage(messages.otherProblems, {
          count: places.reduce((sum, { problems }) => sum + problems.length, 0),
        })}
      </Paragraph>
      <div className="bg-surface-1 text-surface-1-contrast publish-colors mb-4 rounded-sm px-5 py-4">
        <ProblemPlaces places={places} />
      </div>
    </>
  );
}

function MissingFiles({ files }: Readonly<{ files: readonly MissingFile[] }>) {
  const intl = useAppIntl();
  return (
    <ChangeList
      title={intl.formatMessage(messages.missingFiles)}
      icon={FileX2}
      isProblem
      items={files.map(({ assetId, name }) => ({
        key: assetId,
        content: <bdi>{name}</bdi>,
      }))}
    />
  );
}
