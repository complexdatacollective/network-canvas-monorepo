'use client';

import { type ReactNode, useId } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import Surface from '@codaco/fresco-ui/layout/Surface';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@codaco/fresco-ui/Table';
import { EnclosingHeadingLevel } from '@codaco/fresco-ui/typography/EnclosingHeadingLevel';
import Heading from '@codaco/fresco-ui/typography/Heading';
import {
  declaredTranslationText,
  type ProtocolLocalization,
} from '@codaco/protocol-builder/localization/localizedText';
import PersonMark from '~/app/dashboard/protocols/_components/status/PersonMark';

import { useProtocol } from '../_shell/ProtocolContext';
import ReasonButton from '../_shell/ReasonButton';
import { useEditAction } from '../_shell/useEditAction';
import {
  type ChangedSetting,
  type SettingBesideDraft,
  STAGE_NAME,
} from '../_stage/changedSettings';

const messages = defineMessages({
  takenOver: {
    id: 'fresco.TakenOverPage.takenOver',
    defaultMessage:
      '{username} is editing now, and your unsaved changes are kept',
    description:
      'Title of the message shown above an open stage when another person has started to edit the protocol while there were unsaved changes in the stage. username is the full user name of that person.',
  },
  otherTab: {
    id: 'fresco.TakenOverPage.otherTab',
    defaultMessage:
      'You are editing in another tab now, and your unsaved changes are kept',
    description:
      'Title of the message shown above an open stage with unsaved changes when the same person has started to edit the protocol in another tab or window of the browser.',
  },
  stopped: {
    id: 'fresco.TakenOverPage.stopped',
    defaultMessage:
      'You are no longer editing, and your unsaved changes are kept',
    description:
      'Title of the message shown above an open stage with unsaved changes when the person may no longer edit the protocol, for example because the computer was asleep. Nobody else is editing.',
  },
  returned: {
    id: 'fresco.TakenOverPage.returned',
    defaultMessage: 'You can edit again, and your unsaved changes are kept',
    description:
      'Title of the message shown above an open stage with unsaved changes when the person may edit the protocol again, and another person has changed the same things in the meantime.',
  },
  removed: {
    id: 'fresco.TakenOverPage.removed',
    defaultMessage: 'This stage was removed, and your unsaved changes are kept',
    description:
      'Title of the message shown above an open stage with unsaved changes when another person has removed the stage from the protocol.',
  },
  addedAgain: {
    id: 'fresco.TakenOverPage.addedAgain',
    defaultMessage:
      'This stage was removed and added again, and your unsaved changes are kept',
    description:
      'Title of the message shown above an open stage with unsaved changes when another person has removed the stage from the protocol and then put it back, for example with Undo.',
  },
  readOnly: {
    id: 'fresco.TakenOverPage.readOnly',
    defaultMessage:
      'The changes are only in this tab. Nobody else can see them, and nothing in the draft was overwritten.',
    description:
      'Body of the message shown above an open stage with unsaved changes when the person may no longer edit the protocol. “The changes” are the changes that this person has not saved.',
  },
  decide: {
    id: 'fresco.TakenOverPage.decide',
    defaultMessage:
      'Another person has changed this stage, or shared wording or an attribute that you also changed. Restore your changes or discard them before you continue.',
    description:
      'Body of the message shown above an open stage with unsaved changes when the person may edit the protocol again, and another person has changed the same things in the meantime.',
  },
  removedDescription: {
    id: 'fresco.TakenOverPage.removedDescription',
    defaultMessage:
      'The stage is not in the draft now, so your changes cannot be restored here. To keep them, copy or download the stage, or download the protocol. What you entered in an open dialog, and files that you added and did not save, are not included.',
    description:
      'Body of the message shown above an open stage with unsaved changes when another person has removed the stage from the protocol.',
  },
  addedAgainDescription: {
    id: 'fresco.TakenOverPage.addedAgainDescription',
    defaultMessage:
      'Your changes cannot be restored automatically. Copy the text that you need from the table, or download the stage or the protocol. What you entered in an open dialog, and files that you added and did not save, are not included. Then discard your changes to open the stage.',
    description:
      'Body of the message shown above an open stage with unsaved changes when another person has removed the stage from the protocol and then put it back. “Discard your changes” refers to the “Discard my changes” button on the same page.',
  },
  changes: {
    id: 'fresco.TakenOverPage.changes',
    defaultMessage: 'Your unsaved changes',
    description:
      'Heading of the table with the changes that a person has made to a stage and not saved.',
  },
  unchangedStage: {
    id: 'fresco.TakenOverPage.unchangedStage',
    defaultMessage:
      'Nobody else has changed the same things since you opened this stage. When you can edit again, your changes return to the form.',
    description:
      'Shown above the table of unsaved changes while the person cannot edit the protocol and nobody has changed the same things.',
  },
  changedStage: {
    id: 'fresco.TakenOverPage.changedStage',
    defaultMessage:
      'The draft has changed since you opened this stage. If you restore your changes, they are added to the draft. Where the same setting was changed twice, your version is used.',
    description:
      'Shown above the table of unsaved changes when another person has changed the same things in the meantime. “The draft” is the draft of the protocol. It says what the “Restore my changes” button does.',
  },
  setting: {
    id: 'fresco.TakenOverPage.setting',
    defaultMessage: 'Setting',
    description:
      'Heading of the first column of the table with unsaved changes to a stage. The column contains the names of the fields.',
  },
  inDraft: {
    id: 'fresco.TakenOverPage.inDraft',
    defaultMessage: 'Saved in the draft',
    description:
      'Heading of the second column of the table with unsaved changes to a stage. The column contains the values that are saved in the draft of the protocol.',
  },
  yours: {
    id: 'fresco.TakenOverPage.yours',
    defaultMessage: 'Your change',
    description:
      'Heading of the third column of the table with unsaved changes to a stage. The column contains the values that the person has entered and not saved.',
  },
  stageName: {
    id: 'fresco.TakenOverPage.stageName',
    defaultMessage: 'Stage name',
    description:
      'Name of a setting in the table with unsaved changes to a stage: the name of the stage itself.',
  },
  other: {
    id: 'fresco.TakenOverPage.other',
    defaultMessage: 'Other settings',
    description:
      'In the first column of the table with unsaved changes to a stage: all changes that belong to no field with a name, such as new variables.',
  },
  empty: {
    id: 'fresco.TakenOverPage.empty',
    defaultMessage: 'Empty',
    description:
      'In the table with unsaved changes to a stage, in place of a value: the setting has no text.',
  },
  asSaved: {
    id: 'fresco.TakenOverPage.asSaved',
    defaultMessage: 'As saved',
    description:
      'In the table with unsaved changes to a stage, in the column “Saved in the draft”: the value of the setting cannot be shown in the table.',
  },
  changed: {
    id: 'fresco.TakenOverPage.changed',
    defaultMessage: 'Changed',
    description:
      'In the table with unsaved changes to a stage, in the column “Your change”: the setting is changed, but its value cannot be shown in the table.',
  },
  changedTwice: {
    id: 'fresco.TakenOverPage.changedTwice',
    defaultMessage: 'Also changed by another person',
    description:
      'In the table with unsaved changes to a stage, below the saved value of a setting that another person has changed in the meantime.',
  },
  restore: {
    id: 'fresco.TakenOverPage.restore',
    defaultMessage: 'Restore my changes',
    description:
      'Button that puts the unsaved changes of a person back into the form of the stage. They still have to be saved.',
  },
  restoreLater: {
    id: 'fresco.TakenOverPage.restoreLater',
    defaultMessage: 'You can restore your changes when you can edit again.',
    description:
      'Reason why the “Restore my changes” button is unavailable: the person cannot edit the protocol now.',
  },
  download: {
    id: 'fresco.TakenOverPage.download',
    defaultMessage: 'Download the protocol',
    description:
      'Button that downloads the protocol as a file, with the unsaved changes of the person in it.',
  },
  discard: {
    id: 'fresco.TakenOverPage.discard',
    defaultMessage: 'Discard my changes',
    description:
      'Button that deletes the unsaved changes of a person to a stage, after a question.',
  },
  discardTitle: {
    id: 'fresco.TakenOverPage.discardTitle',
    defaultMessage: 'Discard your changes?',
    description:
      'Title of the dialog that asks whether the unsaved changes of a person to a stage should be deleted.',
  },
  discardDescription: {
    id: 'fresco.TakenOverPage.discardDescription',
    defaultMessage:
      'Your unsaved changes to this stage will be deleted. You cannot undo this.',
    description:
      'Body of the dialog that asks whether the unsaved changes of a person to a stage should be deleted.',
  },
  keep: {
    id: 'fresco.TakenOverPage.keep',
    defaultMessage: 'Keep my changes',
    description:
      'Button that closes the question whether the unsaved changes to a stage should be deleted, and keeps them.',
  },
});

/** The value as a sentence of its own, or null for one that is not text. */
const textOf = (
  { name }: ChangedSetting,
  value: unknown,
  localization: ProtocolLocalization,
): string | null => {
  if (name === STAGE_NAME) return typeof value === 'string' ? value : '';
  return declaredTranslationText(value, localization) || null;
};

const cell =
  'w-auto px-2 py-2 align-top text-sm whitespace-normal first:ps-3 last:pe-3 phone-landscape:px-4 phone-landscape:first:ps-4 phone-landscape:last:pe-4';

const Value = ({ children }: { children: string }) => (
  <span dir="auto" className="text-match-parent block wrap-anywhere">
    {children}
  </span>
);

/** The person can be anywhere in a long form when the message appears. */
const scrollIntoView = (message: HTMLDivElement | null) =>
  message?.scrollIntoView({ block: 'center' });

/**
 * The changes that a person had not saved when they lost the right to edit,
 * with every way to keep them. The stage itself is below, read only.
 */
export default function TakenOverPage({
  changes,
  localization,
  isDraftChanged,
  rescuedFrom,
  copyActions,
  onRestore,
  onDownload,
  onDiscard,
}: Readonly<{
  changes: readonly SettingBesideDraft[];
  localization: ProtocolLocalization;
  /** Whether another person has changed the stage, or what it shares. */
  isDraftChanged: boolean;
  /** Set when the stage was removed, with whether it is in the draft again. */
  rescuedFrom: 'removed' | 'addedAgain' | null;
  /** The buttons that copy or download only the stage. */
  copyActions: ReactNode;
  onRestore?: () => void;
  onDownload: () => void;
  onDiscard: () => void;
}>) {
  const intl = useAppIntl();
  const titleId = useId();
  const headingId = useId();
  const { openDialog } = useDialog();
  const { lease } = useProtocol();
  const editAction = useEditAction();
  const isEditing = lease.status === 'editing';
  const editor =
    lease.status === 'following' && lease.tab === 'other-user'
      ? lease.editor
      : null;

  const title = () => {
    if (rescuedFrom !== null) {
      return intl.formatMessage(messages[rescuedFrom]);
    }
    if (isEditing) return intl.formatMessage(messages.returned);
    if (editor !== null) {
      return intl.formatMessage(messages.takenOver, {
        username: editor.username,
      });
    }
    return intl.formatMessage(
      lease.status === 'following' ? messages.otherTab : messages.stopped,
    );
  };
  const description = () => {
    if (rescuedFrom === 'removed') return messages.removedDescription;
    if (rescuedFrom === 'addedAgain') return messages.addedAgainDescription;
    return isEditing ? messages.decide : messages.readOnly;
  };

  const discard = async () => {
    const answer = await openDialog({
      type: 'choice',
      intent: 'destructive',
      title: intl.formatMessage(messages.discardTitle),
      description: intl.formatMessage(messages.discardDescription),
      actions: {
        primary: { label: intl.formatMessage(messages.discard), value: true },
        cancel: { label: intl.formatMessage(messages.keep), value: false },
      },
    });
    if (answer === true) onDiscard();
  };

  const labelOf = ({ name, label }: ChangedSetting): string => {
    if (name === STAGE_NAME) return intl.formatMessage(messages.stageName);
    return label ?? intl.formatMessage(messages.other);
  };
  const valuesOf = (
    change: SettingBesideDraft,
  ): readonly [ReactNode, ReactNode] => {
    const saved = textOf(change, change.inDraft, localization);
    const mine = textOf(change, change.changed, localization);
    // The difference can also be in another language, or in what is not text.
    if (saved === mine) {
      return [
        intl.formatMessage(messages.asSaved),
        intl.formatMessage(messages.changed),
      ];
    }
    const empty = intl.formatMessage(messages.empty);
    return [
      <Value key="saved">{saved || empty}</Value>,
      <Value key="mine">{mine || empty}</Value>,
    ];
  };

  return (
    <div className="mb-8 flex flex-col gap-4">
      <EnclosingHeadingLevel level="h1">
        <Alert
          key={rescuedFrom}
          ref={scrollIntoView}
          variant="info"
          role="alert"
          aria-labelledby={titleId}
          className="m-0"
        >
          <AlertTitle
            id={titleId}
            dir="auto"
            className="text-match-parent wrap-anywhere"
          >
            {title()}
          </AlertTitle>
          <AlertDescription>
            <p>{intl.formatMessage(description())}</p>
            {!isEditing && rescuedFrom === null && (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {editor !== null && <PersonMark person={editor} />}
                {editAction !== null && (
                  // The bar has the same action in the main color.
                  <ReasonButton
                    wrap
                    size="md"
                    className="px-4"
                    icon={editAction.icon}
                    unavailable={editAction.unavailable}
                    onClick={editAction.onClick}
                  >
                    {editAction.label}
                  </ReasonButton>
                )}
              </div>
            )}
          </AlertDescription>
        </Alert>
      </EnclosingHeadingLevel>
      <Surface
        noContainer
        maxWidth="none"
        spacing="none"
        shadow="sm"
        as="section"
        aria-labelledby={headingId}
        className="rounded"
      >
        <div className="phone-landscape:px-4 px-3 pt-4">
          <Heading level="h2" variant="subheading" id={headingId} margin="none">
            {intl.formatMessage(messages.changes)}
          </Heading>
          {rescuedFrom === null && (
            <p className="mt-1 text-sm leading-5">
              {intl.formatMessage(
                isDraftChanged
                  ? messages.changedStage
                  : messages.unchangedStage,
              )}
            </p>
          )}
        </div>
        <Table
          className="w-full table-fixed"
          surfaceProps={{ className: 'mt-4 rounded-none border-x-0' }}
        >
          <TableHeader>
            <TableRow>
              <TableHead className={cell}>
                {intl.formatMessage(messages.setting)}
              </TableHead>
              <TableHead className={cell}>
                {intl.formatMessage(messages.inDraft)}
              </TableHead>
              <TableHead className={cell}>
                {intl.formatMessage(messages.yours)}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {changes.map((change) => {
              const [saved, mine] = valuesOf(change);
              return (
                <TableRow key={change.name}>
                  <TableCell className={`${cell} font-bold wrap-anywhere`}>
                    {labelOf(change)}
                  </TableCell>
                  <TableCell className={cell}>
                    {saved}
                    {change.isChangedTwice && (
                      <span className="mt-1 block text-xs font-bold">
                        {intl.formatMessage(messages.changedTwice)}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className={cell}>{mine}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <div className="phone-landscape:px-4 flex flex-wrap items-center gap-2 px-3 py-4">
          {onRestore !== undefined && (
            <ReasonButton
              size="md"
              color={isEditing ? 'primary' : 'default'}
              unavailable={
                isEditing ? null : intl.formatMessage(messages.restoreLater)
              }
              onClick={onRestore}
            >
              {intl.formatMessage(messages.restore)}
            </ReasonButton>
          )}
          {copyActions}
          <ReasonButton size="sm" unavailable={null} onClick={onDownload}>
            {intl.formatMessage(messages.download)}
          </ReasonButton>
          <ReasonButton
            size="sm"
            variant="text"
            color="destructive"
            className="ms-auto"
            unavailable={null}
            onClick={() => void discard()}
          >
            {intl.formatMessage(messages.discard)}
          </ReasonButton>
        </div>
      </Surface>
    </div>
  );
}
