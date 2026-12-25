import { CircleAlert, CircleCheck, CircleDashed } from 'lucide-react';
import { useId } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import ProgressBar from '@codaco/fresco-ui/ProgressBar';
import Spinner from '@codaco/fresco-ui/Spinner';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { DataFile } from '~/actions/upgradeProtocol';

const messages = defineMessages({
  title: {
    id: 'fresco.UpgradeProgress.title',
    defaultMessage: 'Checking “{name}”',
    description:
      'Title of the dialog shown while Fresco finds out what an upgrade of a protocol to the current protocol format would change. name is the name of the protocol.',
  },
  introduction: {
    id: 'fresco.UpgradeProgress.introduction',
    defaultMessage:
      'Fresco is checking what an upgrade would change in this protocol. Nothing is changed yet.',
    description:
      'Explains what Fresco does while the dialog that checks a protocol before its upgrade is open.',
  },
  files: {
    id: 'fresco.UpgradeProgress.files',
    defaultMessage: 'Data files',
    description:
      'Name of the list of data files of a protocol, such as rosters, that Fresco reads before it upgrades the protocol.',
  },
  progress: {
    id: 'fresco.UpgradeProgress.progress',
    defaultMessage:
      '{done, number} of {count, plural, one {# data file} other {# data files}} read',
    description:
      'Progress while Fresco reads the data files of a protocol. done is the number of files that were read; count is the number of all files.',
  },
  waiting: {
    id: 'fresco.UpgradeProgress.waiting',
    defaultMessage: 'Waiting',
    description: 'State of a data file that Fresco has not started to read.',
  },
  reading: {
    id: 'fresco.UpgradeProgress.reading',
    defaultMessage: 'Reading…',
    description: 'State of a data file that Fresco is reading now.',
  },
  ok: {
    id: 'fresco.UpgradeProgress.ok',
    defaultMessage: 'Read',
    description:
      'State of a data file that Fresco has read. “Read” is a past participle here.',
  },
  failed: {
    id: 'fresco.UpgradeProgress.failed',
    defaultMessage: 'Could not be read',
    description: 'State of a data file that Fresco could not read.',
  },
  notRead: {
    id: 'fresco.UpgradeProgress.notRead',
    defaultMessage:
      '{count, plural, one {# data file could not be read.} other {# data files could not be read.}} The upgrade needs all data files. Try again.',
    description:
      'Shown when Fresco could not read some data files of a protocol. There is a “Try again” button beside each of these files. count is the number of these files.',
  },
  retry: {
    id: 'fresco.UpgradeProgress.retry',
    defaultMessage: 'Try again',
    description:
      'Button that repeats an action that failed: reading one data file, or checking a protocol.',
  },
  retryFile: {
    id: 'fresco.UpgradeProgress.retryFile',
    defaultMessage: 'Try again: {file}',
    description:
      'Accessible name of the “Try again” button beside a data file that could not be read. It must start with the same words as the visible label of the button. file is the name of the file.',
  },
  stopped: {
    id: 'fresco.UpgradeProgress.stopped',
    defaultMessage: 'The protocol could not be checked',
    description:
      'Heading of an alert shown when an error occurred while Fresco found out what an upgrade of a protocol would change.',
  },
  stoppedDescription: {
    id: 'fresco.UpgradeProgress.stoppedDescription',
    defaultMessage: 'An error occurred. Check your connection, then try again.',
    description:
      'Explains what to do when Fresco could not check a protocol before its upgrade. A “Try again” button is in the same dialog.',
  },
});

export type FileState = 'waiting' | 'reading' | 'ok' | 'failed';
export type CheckedFile = Readonly<DataFile & { state: FileState }>;

const icons = {
  waiting: <CircleDashed aria-hidden className="size-5 shrink-0 opacity-70" />,
  reading: <Spinner size="xs" />,
  ok: <CircleCheck aria-hidden className="text-success size-5 shrink-0" />,
  failed: (
    <CircleAlert aria-hidden className="text-destructive size-5 shrink-0" />
  ),
};

/** A retry button disappears when it is pressed, and would take the focus. */
const keepFocusInDialog = (button: HTMLElement) =>
  button.closest<HTMLElement>('[role="dialog"]')?.focus();

/** The check of a protocol before its upgrade, which reads its data files. */
export default function UpgradeProgress({
  open,
  name,
  files,
  hasStopped,
  onRetryFile,
  onRetry,
  onCancel,
}: Readonly<{
  open: boolean;
  name: string;
  files: readonly CheckedFile[];
  /** An error occurred that is not about one file. */
  hasStopped: boolean;
  onRetryFile: (file: DataFile) => void;
  onRetry: () => void;
  onCancel: () => void;
}>) {
  const intl = useAppIntl();
  const listId = useId();
  const count = files.length;
  const done = files.filter(({ state }) => state === 'ok').length;
  const failed = files.filter(({ state }) => state === 'failed').length;
  const isBusy = files.some(
    ({ state }) => state === 'waiting' || state === 'reading',
  );
  const progress = intl.formatMessage(messages.progress, { done, count });

  return (
    <Dialog
      open={open}
      closeDialog={onCancel}
      title={intl.formatMessage(messages.title, { name })}
      description={intl.formatMessage(messages.introduction)}
      footer={
        <>
          <Button onClick={onCancel}>
            {intl.formatMessage(commonMessages.cancel)}
          </Button>
          {hasStopped && (
            <Button
              color="primary"
              onClick={({ currentTarget }) => {
                keepFocusInDialog(currentTarget);
                onRetry();
              }}
            >
              {intl.formatMessage(messages.retry)}
            </Button>
          )}
        </>
      }
    >
      {hasStopped ? (
        <Alert variant="destructive">
          <AlertTitle>{intl.formatMessage(messages.stopped)}</AlertTitle>
          <AlertDescription>
            {intl.formatMessage(messages.stoppedDescription)}
          </AlertDescription>
        </Alert>
      ) : (
        <ProgressBar
          orientation="horizontal"
          nudge={false}
          tone="info"
          indeterminate={count === 0 || done === count}
          percentProgress={count === 0 ? 0 : (done / count) * 100}
          label={
            count === 0
              ? intl.formatMessage(messages.title, { name })
              : progress
          }
          className="mb-3"
        />
      )}
      {count > 0 && (
        <>
          <Paragraph id={listId} margin="none" className="sr-only">
            {intl.formatMessage(messages.files)}
          </Paragraph>
          <Paragraph className="text-sm">{progress}</Paragraph>
          <ul
            aria-labelledby={listId}
            className="border-outline divide-outline mb-6 divide-y rounded-sm border"
          >
            {files.map(({ assetId, name: fileName, state }) => (
              <li
                key={assetId}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3"
              >
                <span
                  dir="auto"
                  className="text-match-parent min-w-0 flex-1 basis-40 font-bold wrap-anywhere"
                >
                  {fileName}
                </span>
                <span className="flex items-center gap-2 text-sm">
                  {icons[state]}
                  {intl.formatMessage(messages[state])}
                </span>
                {state === 'failed' && (
                  <Button
                    size="sm"
                    aria-label={intl.formatMessage(messages.retryFile, {
                      file: fileName,
                    })}
                    onClick={({ currentTarget }) => {
                      keepFocusInDialog(currentTarget);
                      onRetryFile({ assetId, name: fileName });
                    }}
                  >
                    {intl.formatMessage(messages.retry)}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      <div role="status">
        {failed > 0 && !isBusy && (
          <Paragraph>
            {intl.formatMessage(messages.notRead, { count: failed })}
          </Paragraph>
        )}
      </div>
    </Dialog>
  );
}
