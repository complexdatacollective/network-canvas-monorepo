import {
  createElement,
  type ReactNode,
  useCallback,
  useId,
  useRef,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';
import { buttonVariants } from '@codaco/fresco-ui/Button';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  type FileAssetType,
  getAccepts,
} from '@codaco/protocol-builder-core/resources/importAsset';
import { COMMUNITY_FORUM_URL } from '@codaco/shared-consts';

import { documentationLinks } from '../display/documentationLinks.ts';
import ExternalLink from '../display/ExternalLink.tsx';
import type { ResourceImportFailure } from '../host/editorHost.ts';
import {
  useEditorHost,
  useEditorReadOnly,
} from '../host/EditorHostProvider.tsx';
import { useReadOnlyReasonId } from '../host/ReadOnlyReason.tsx';
import Dropzone from './Dropzone.tsx';
import { warnAboutDuplicateRows } from './duplicateRowsWarning.tsx';
import { useImportUnavailable } from './useImportUnavailable.ts';

// Rich-text tag renderers live at module scope so they keep one identity across
// renders (an inline arrow returning JSX is a component defined during render).
const renderResourceTypesLink = (chunks: ReactNode[]) => (
  <ExternalLink href={documentationLinks.supportedResourceTypes}>
    {chunks}
  </ExternalLink>
);

const renderCommunityLink = (chunks: ReactNode[]) => (
  <ExternalLink href={COMMUNITY_FORUM_URL}>{chunks}</ExternalLink>
);

const renderStrong = (chunks: ReactNode[]) => <strong>{chunks}</strong>;

const additionalMessages = defineMessages({
  pleaseSeeOurDocumentationPageOn: {
    id: 'protocolBuilder.additional.form.autoFileDrop.pleaseSeeOurDocumentationPageOn',
    defaultMessage:
      'Please see our <ExternalLink> documentation page </ExternalLink> on using external data by clicking the button below.',
    description:
      'Paragraph in the error dialog shown when an imported data file is invalid. ExternalLink wraps the words that link to the documentation page about using external data (CSV or JSON resources).',
  },
  ifYouBelieveYouAreSeeing: {
    id: 'protocolBuilder.additional.form.autoFileDrop.ifYouBelieveYouAreSeeing',
    defaultMessage:
      'If you believe you are seeing this message in error, please help us to troubleshoot this issue by creating a topic on our <ExternalLink> community website </ExternalLink> with further details.',
    description:
      'Paragraph in the error dialog shown when an imported data file is invalid. ExternalLink wraps the words that link to the Network Canvas community forum, where the researcher can report a problem.',
  },
  viewDocumentation: {
    id: 'protocolBuilder.additional.form.autoFileDrop.viewDocumentation',
    defaultMessage: 'View documentation',
    description:
      'Button-styled link in the error dialog for an invalid imported data file; opens the documentation page about supported resource types.',
  },
  theFileYouAttemptedToImport: {
    id: 'protocolBuilder.additional.form.autoFileDrop.theFileYouAttemptedToImport',
    defaultMessage:
      'The file you attempted to import contained invalid attribute names.',
    description:
      'First paragraph of the error dialog when an imported data file has column headings that are not valid variable names. A more specific message follows it.',
  },
  theFileYouAttemptedToImport6eebe: {
    id: 'protocolBuilder.additional.form.autoFileDrop.theFileYouAttemptedToImport6eebe',
    defaultMessage:
      'The file you attempted to import contained data with a different number of columns to the header row.',
    description:
      'First paragraph of the error dialog when an imported CSV data file has rows with a different number of columns than the heading row. A more specific message follows it.',
  },
});
const messages = defineMessages({
  oK: {
    id: 'protocolBuilder.form.autoFileDrop.oK',
    defaultMessage: 'OK',
    description:
      'Button that dismisses the error dialog shown when a file import fails.',
  },
  errorIsNotFormattedCorrectly: {
    id: 'protocolBuilder.form.autoFileDrop.errorIsNotFormattedCorrectly',
    defaultMessage: 'Error: {value1} is not formatted correctly',
    description:
      'Title of the error dialog shown when an imported data file is invalid. value1 is the file name.',
  },
  thatFileCouldNotBeAdded: {
    id: 'protocolBuilder.form.autoFileDrop.thatFileCouldNotBeAdded',
    defaultMessage: 'That file could not be added',
    description:
      'Title of the error dialog shown when importing a file as a resource fails for a reason other than invalid data formatting.',
  },
  couldNotBeAddedTo: {
    id: 'protocolBuilder.form.autoFileDrop.couldNotBeAddedTo',
    defaultMessage:
      '<strong>{value1}</strong> could not be added to your resource library.',
    description:
      "First paragraph of the error dialog shown when importing a file fails. strong makes the file name bold. value1 is the file name; the resource library is the researcher's uploaded files.",
  },
});

const DocumentationMessage = () => {
  const intl = useAppIntl();
  return (
    <>
      <Paragraph>
        {intl.formatMessage(
          additionalMessages.pleaseSeeOurDocumentationPageOn,
          {
            ExternalLink: renderResourceTypesLink,
          },
        )}
      </Paragraph>
      <Paragraph>
        {intl.formatMessage(additionalMessages.ifYouBelieveYouAreSeeing, {
          ExternalLink: renderCommunityLink,
        })}
      </Paragraph>
      <Paragraph>
        <ExternalLink
          href={documentationLinks.supportedResourceTypes}
          className={buttonVariants()}
          unstyled
        >
          {intl.formatMessage(additionalMessages.viewDocumentation)}
        </ExternalLink>
      </Paragraph>
    </>
  );
};
// Refusals about the content of a data file, which the documentation explains.
const FORMAT_PROBLEMS = new Map([
  ['VARIABLE_NAME', additionalMessages.theFileYouAttemptedToImport],
  ['COLUMN_MISMATCHED', additionalMessages.theFileYouAttemptedToImport6eebe],
]);

const failureDialog = ({ code, fileName, message }: ResourceImportFailure) => {
  const formatProblem = FORMAT_PROBLEMS.get(code);
  return formatProblem === undefined
    ? {
        title: <AppMessage message={messages.thatFileCouldNotBeAdded} />,
        children: (
          <>
            <Paragraph>
              {createElement(AppMessage, {
                message: messages.couldNotBeAddedTo,
                values: { value1: fileName, strong: renderStrong },
              })}
            </Paragraph>
            <Paragraph>{message}</Paragraph>
          </>
        ),
      }
    : {
        title: (
          <AppMessage
            message={messages.errorIsNotFormattedCorrectly}
            values={{ value1: fileName }}
          />
        ),
        children: (
          <>
            <Paragraph>
              <AppMessage message={formatProblem} />
            </Paragraph>
            <Paragraph>{message}</Paragraph>
            <DocumentationMessage />
          </>
        ),
      };
};

type ResourceImportProps = Readonly<{
  /** The one type of file to accept. Every type is accepted without it. */
  accept?: FileAssetType;
  /** The ids of the resources, once every chosen file has been added. */
  onImported?: (resourceIds: readonly string[]) => void;
}>;

/** Adds files to the protocol as resources, dropped or chosen. */
export default function ResourceImport({
  accept,
  onImported,
}: ResourceImportProps) {
  const { resources } = useEditorHost();
  const { openDialog } = useDialog();
  const readOnly = useEditorReadOnly();
  const readOnlyReasonId = useReadOnlyReasonId();
  const unavailable = useImportUnavailable();
  const unavailableId = useId();
  // Where focus goes when either dialog below is dismissed.
  //
  // `openDialog` prefers whatever was focused when it was called and uses this
  // as the fallback, which between them covers both ways an import starts:
  // clicking or pressing Enter on the upload control leaves that control
  // focused, so it IS the opener; a file dropped onto the page moves no focus
  // at all, and then this is the only answer. Resolved lazily, when focus is
  // actually being returned.
  const dropzoneRef = useRef<HTMLElement | null>(null);
  const finalFocus = useCallback(() => dropzoneRef.current, []);
  const handleDrop = useCallback(
    async (files: File[]) => {
      const ids: string[] = [];
      for (const file of files) {
        const outcome = await resources.importFile({ file });
        if (outcome.status === 'failed') {
          void openDialog({
            type: 'acknowledge',
            intent: 'destructive',
            ...failureDialog(outcome.failure),
            actions: {
              primary: {
                label: <AppMessage message={messages.oK} />,
                value: true,
              },
            },
            finalFocus,
          });
          return;
        }
        ids.push(outcome.resourceId);
        warnAboutDuplicateRows(openDialog, {
          fileName: file.name,
          duplicateRows: outcome.duplicateRows,
          finalFocus,
        });
      }
      onImported?.(ids);
    },
    [finalFocus, onImported, openDialog, resources],
  );

  return (
    <>
      {unavailable !== null && (
        <Paragraph id={unavailableId}>{unavailable}</Paragraph>
      )}
      <Dropzone
        accepts={getAccepts(accept)}
        onDrop={handleDrop}
        disabled={readOnly || unavailable !== null}
        disabledReasonId={
          unavailable === null ? readOnlyReasonId : unavailableId
        }
        rootRef={dropzoneRef}
      />
    </>
  );
}
