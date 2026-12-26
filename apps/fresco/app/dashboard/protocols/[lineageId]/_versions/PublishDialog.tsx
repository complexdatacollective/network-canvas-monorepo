'use client';

import { createId } from '@paralleldrive/cuid2';
import { RefreshCw, Rocket } from 'lucide-react';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import TextAreaField from '@codaco/fresco-ui/form/fields/TextArea';
import Spinner from '@codaco/fresco-ui/Spinner';
import { useToast } from '@codaco/fresco-ui/Toast';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  useGuardedRouter,
  useLeaveCheck,
} from '~/components/navigation/LeaveGuard';
import { comparePath, protocolPath } from '~/lib/protocol-editing/paths';
import type {
  FrescoPlace,
  PublishReview,
} from '~/lib/protocol-editing/viewModels';

import { useIssues } from '../_issues/useIssues';
import { useProtocol } from '../_shell/ProtocolContext';
import ChangeList from './ChangeList';
import PublishRefused, { IssueGroup } from './PublishRefused';

const messages = defineMessages({
  loading: {
    id: 'fresco.PublishDialog.loading',
    defaultMessage: 'Checking the draft',
    description:
      'Title of the dialog that publishes a protocol while Fresco checks whether the draft can be published.',
  },
  failed: {
    id: 'fresco.PublishDialog.failed',
    defaultMessage: 'The draft could not be checked',
    description:
      'Title of the dialog that publishes a protocol when the check of the draft did not succeed. The body says why.',
  },
  notSaved: {
    id: 'fresco.PublishDialog.notSaved',
    defaultMessage:
      'Your last change is not saved yet. Close this dialog, save the change, then publish again.',
    description:
      'Body of the dialog that publishes a protocol when the last change to the draft could not be saved.',
  },
  notEditing: {
    id: 'fresco.PublishDialog.notEditing',
    defaultMessage: 'You are no longer editing',
    description:
      'Title of the dialog that publishes a protocol when another person has started to edit it, or when the person has stopped editing.',
  },
  leaseLost: {
    id: 'fresco.PublishDialog.leaseLost',
    defaultMessage: 'Only the person who is editing the draft can publish it.',
    description:
      'Body of the dialog that publishes a protocol when the person who opened it is no longer the one who edits the draft, and has not tried to publish it.',
  },
  notEditingDescription: {
    id: 'fresco.PublishDialog.notEditingDescription',
    defaultMessage:
      'Only the person who is editing the draft can publish it. The draft was not published.',
    description:
      'Body of the dialog that publishes a protocol when the person who opened it is no longer the one who edits the draft, and tried to publish it.',
  },
  unchanged: {
    id: 'fresco.PublishDialog.unchanged',
    defaultMessage: 'No changes to publish',
    description:
      'Title of the dialog that publishes a protocol when the draft is the same as a published version.',
  },
  unchangedDescription: {
    id: 'fresco.PublishDialog.unchangedDescription',
    defaultMessage:
      'The draft is the same as a version that is already published.',
    description:
      'Body of the dialog that publishes a protocol when there is nothing to publish.',
  },
  refused: {
    id: 'fresco.PublishDialog.refused',
    defaultMessage: 'Version {version, number} cannot be published yet',
    description:
      'Title of the dialog that publishes a protocol when problems of the draft prevent it. version is the number that the draft gets.',
  },
  title: {
    id: 'fresco.PublishDialog.title',
    defaultMessage: 'Publish version {version, number}',
    description:
      'Title of the dialog that publishes the draft of a protocol, and the button in it that does so. version is the number that the draft gets.',
  },
  publishing: {
    id: 'fresco.PublishDialog.publishing',
    defaultMessage: 'Publishing version {version, number}…',
    description:
      'Shown on the button that publishes a protocol while Fresco publishes it.',
  },
  changedMeanwhile: {
    id: 'fresco.PublishDialog.changedMeanwhile',
    defaultMessage: 'The draft has changed',
    description:
      'Title of a notice in the dialog that publishes a protocol: the draft is not the one that the person has read about.',
  },
  changedMeanwhileDescription: {
    id: 'fresco.PublishDialog.changedMeanwhileDescription',
    defaultMessage:
      'Nothing was published. Read the new list of changes, then publish again. Your version note is kept.',
    description:
      'Body of the notice that the draft changed while a person was about to publish it.',
  },
  notPublished: {
    id: 'fresco.PublishDialog.notPublished',
    defaultMessage: 'Fresco cannot confirm that the version is published',
    description:
      'Title of the message in the dialog that publishes a protocol when the server gave no answer. The body asks the person to try again.',
  },
  safeToRepeat: {
    id: 'fresco.PublishDialog.safeToRepeat',
    defaultMessage: 'You can publish again. Only one version will be created.',
    description:
      'Added to the message that the server gave no answer when a person published a protocol.',
  },
  older: {
    id: 'fresco.PublishDialog.older',
    defaultMessage: 'The draft is based on an earlier version',
    description:
      'Title of a warning before a protocol is published: the draft started from a version that is older than the one that new interviews use.',
  },
  olderDescription: {
    id: 'fresco.PublishDialog.olderDescription',
    defaultMessage:
      'The draft started from version {based, number}, but version {live, number} is live. Changes that were made in version {live, number} are not in the draft, unless somebody made them again.',
    description:
      'Warning before a protocol is published. based is the version that the draft started from, and live is the later version that new interviews use.',
  },
  lead: {
    id: 'fresco.PublishDialog.lead',
    defaultMessage:
      'New interviews use version {version, number} as soon as it is published. Participant links stay the same.',
    description:
      'First sentence of the dialog that publishes a protocol. version is the number that the draft gets.',
  },
  firstLead: {
    id: 'fresco.PublishDialog.firstLead',
    defaultMessage:
      'Participants can take part as soon as version {version, number} is published. If you change the protocol later, you can publish it again as a new version.',
    description:
      'First sentence of the dialog that publishes a protocol when no version was published before. version is the number that the draft gets.',
  },
  stayingInProgress: {
    id: 'fresco.PublishDialog.stayingInProgress',
    defaultMessage:
      '{inProgress, plural, one {# interview in progress stays} other {# interviews in progress stay}} on {versions, plural, =1 {version {version, number}} other {the versions that they started with}}.',
    description:
      'What the publication of a protocol means for interviews that have started and are not finished. inProgress is their number. versions is the number of versions that they use, and version is the version when there is only one.',
  },
  stayingCompleted: {
    id: 'fresco.PublishDialog.stayingCompleted',
    defaultMessage:
      '{completed, plural, one {# completed interview stays} other {# completed interviews stay}} on {versions, plural, =1 {version {version, number}} other {the versions that they started with}}.',
    description:
      'What the publication of a protocol means for interviews that are finished. completed is their number. versions is the number of versions that they use, and version is the version when there is only one.',
  },
  stayingBoth: {
    id: 'fresco.PublishDialog.stayingBoth',
    defaultMessage:
      '{inProgress, plural, one {# interview in progress} other {# interviews in progress}} and {completed, plural, one {# completed interview} other {# completed interviews}} stay on {versions, plural, =1 {version {version, number}} other {the versions that they started with}}.',
    description:
      'What the publication of a protocol means for the interviews that exist. inProgress is the number of interviews that have started and are not finished, and completed is the number of finished interviews. versions is the number of versions that they use, and version is the version when there is only one.',
  },
  note: {
    id: 'fresco.PublishDialog.note',
    defaultMessage: 'Version note (optional)',
    description:
      'Label of the field for a note about the version of a protocol that is about to be published.',
  },
  noteHint: {
    id: 'fresco.PublishDialog.noteHint',
    defaultMessage: 'Your team sees this note in the list of versions.',
    description: 'Hint for the field for a note about a version of a protocol.',
  },
  changes: {
    id: 'fresco.PublishDialog.changes',
    defaultMessage:
      '{count, plural, one {# change since version {version, number}} other {# changes since version {version, number}}}',
    description:
      'Heading of the list of changes in the dialog that publishes a protocol. version is the version that new interviews use now.',
  },
  compare: {
    id: 'fresco.PublishDialog.compare',
    defaultMessage: 'Compare in detail',
    description:
      'Button beside the number of changes in the dialog that publishes a protocol. It opens the page that compares the draft with the version that new interviews use now.',
  },
  onlyFiles: {
    id: 'fresco.PublishDialog.onlyFiles',
    defaultMessage:
      'Only the files of resources have changed since version {version, number}.',
    description:
      'Shown in the dialog that publishes a protocol, in place of the list of changes, when nothing else is different. version is the version that new interviews use now.',
  },
  notCompared: {
    id: 'fresco.PublishDialog.notCompared',
    defaultMessage:
      'The changes cannot be listed, because version {version, number} uses an older schema.',
    description:
      'Shown in the dialog that publishes a protocol, in place of the list of changes. version is the version that new interviews use now. A schema is the format of a protocol file.',
  },
  data: {
    id: 'fresco.PublishDialog.data',
    defaultMessage: 'Data from earlier versions will differ',
    description:
      'Title of a warning before a protocol is published. A list of the data that new interviews will no longer collect in the same way follows.',
  },
  checkAgain: {
    id: 'fresco.PublishDialog.checkAgain',
    defaultMessage: 'Check again',
    description:
      'Button that checks again whether the draft of a protocol can be published.',
  },
  published: {
    id: 'fresco.PublishDialog.published',
    defaultMessage: 'Version {version, number} is live',
    description: 'Title of the message shown after a protocol was published.',
  },
  publishedDescription: {
    id: 'fresco.PublishDialog.publishedDescription',
    defaultMessage: 'New interviews use it from now on.',
    description: 'Body of the message shown after a protocol was published.',
  },
  leave: {
    id: 'fresco.PublishDialog.leave',
    defaultMessage: 'Leave without publishing?',
    description:
      'Title of the question shown when a person leaves the page after writing a note in the dialog that publishes a protocol.',
  },
  leaveDescription: {
    id: 'fresco.PublishDialog.leaveDescription',
    defaultMessage: 'The version note that you wrote will be lost.',
    description:
      'Body of the question shown when a person leaves the page after writing a note in the dialog that publishes a protocol.',
  },
  leaveConfirm: {
    id: 'fresco.PublishDialog.leaveConfirm',
    defaultMessage: 'Leave',
    description: 'Button that leaves the page, so that the note is lost.',
  },
  stay: {
    id: 'fresco.PublishDialog.stay',
    defaultMessage: 'Stay',
    description: 'Button that keeps the page and the note open.',
  },
});

type Reviewed = Readonly<{
  status: 'reviewed';
  review: PublishReview;
  /** The same for each attempt to publish this review, so that only one works. */
  requestId: string;
}>;
type State =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'failed'; error: string }>
  | Reviewed;

const LOADING: State = { status: 'loading' };

const Lead = ({
  review: { nextVersion, liveVersion, staying },
}: Readonly<{ review: PublishReview }>) => {
  const intl = useAppIntl();
  const used = staying.filter(
    ({ inProgress, completed }) => inProgress + completed > 0,
  );
  const countOf = (key: 'inProgress' | 'completed') =>
    used.reduce((sum, version) => sum + version[key], 0);
  const inProgress = countOf('inProgress');
  const completed = countOf('completed');
  const existing =
    completed === 0
      ? messages.stayingInProgress
      : inProgress === 0
        ? messages.stayingCompleted
        : messages.stayingBoth;
  const sentences = [
    intl.formatMessage(
      liveVersion === null ? messages.firstLead : messages.lead,
      { version: nextVersion },
    ),
    used[0] &&
      intl.formatMessage(existing, {
        inProgress,
        completed,
        versions: used.length,
        version: used[0].versionNumber,
      }),
  ];
  return <Paragraph>{sentences.filter(Boolean).join(' ')}</Paragraph>;
};

const Changes = ({
  review: { changes, liveVersion },
  onCompare,
}: Readonly<{
  review: PublishReview;
  onCompare: (liveVersion: number) => void;
}>) => {
  const intl = useAppIntl();
  if (liveVersion === null) return null;
  if (changes === null || changes.length === 0) {
    return (
      <Paragraph>
        {intl.formatMessage(
          changes === null ? messages.notCompared : messages.onlyFiles,
          { version: liveVersion },
        )}
      </Paragraph>
    );
  }
  return (
    <section className="my-6">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-x-4">
        <Heading level="h3" margin="none" className="text-base">
          {intl.formatMessage(messages.changes, {
            count: changes.length,
            version: liveVersion,
          })}
        </Heading>
        <Button size="sm" variant="link" onClick={() => onCompare(liveVersion)}>
          {intl.formatMessage(messages.compare)}
        </Button>
      </div>
      <ChangeList changes={changes} />
    </section>
  );
};

const Review = ({
  review,
  note,
  onNoteChange,
  onOpen,
  onCompare,
}: Readonly<{
  review: PublishReview;
  note: string;
  onNoteChange: (note: string) => void;
  onOpen: (place: FrescoPlace) => void;
  onCompare: (liveVersion: number) => void;
}>) => {
  const intl = useAppIntl();
  const { basedOnOlderThanLive: older, dataChanges, issues } = review;
  return (
    <>
      <Lead review={review} />
      <Changes review={review} onCompare={onCompare} />
      {older && (
        <Alert variant="warning">
          <AlertTitle>{intl.formatMessage(messages.older)}</AlertTitle>
          <AlertDescription>
            {intl.formatMessage(messages.olderDescription, older)}
          </AlertDescription>
        </Alert>
      )}
      {dataChanges.length > 0 && (
        <Alert variant="warning">
          <AlertTitle>{intl.formatMessage(messages.data)}</AlertTitle>
          <AlertDescription>
            <ul className="divide-outline divide-y">
              {dataChanges.map((sentence) => (
                <li key={sentence} className="py-2.5 wrap-anywhere last:pb-0">
                  {sentence}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      <IssueGroup severity="advice" issues={issues} onOpen={onOpen} />
      <UnconnectedField
        name="note"
        label={intl.formatMessage(messages.note)}
        hint={intl.formatMessage(messages.noteHint)}
        component={TextAreaField}
        value={note}
        onChange={(value) => onNoteChange(value ?? '')}
        rows={2}
        className="[&_textarea]:min-h-0"
      />
    </>
  );
};

const titles = {
  loading: messages.loading,
  notEditing: messages.notEditing,
  failed: messages.failed,
  unchanged: messages.unchanged,
  refused: messages.refused,
  ready: messages.title,
} as const;

// The end of a long review can be out of sight when its button is pressed.
const scrollIntoSight = (element: HTMLElement | null) =>
  element?.scrollIntoView({ block: 'nearest' });

const viewOf = (state: State): Exclude<keyof typeof titles, 'notEditing'> => {
  if (state.status !== 'reviewed') return state.status;
  const { unchanged, issues } = state.review;
  if (unchanged) return 'unchanged';
  return issues.some(({ severity }) => severity === 'blocks-publishing')
    ? 'refused'
    : 'ready';
};

/** Shows what publishing the draft means, and then publishes it. */
export default function PublishDialog({
  open,
  onOpenChange,
}: Readonly<{ open: boolean; onOpenChange: (open: boolean) => void }>) {
  const intl = useAppIntl();
  const { add } = useToast();
  const { openDialog } = useDialog();
  const router = useRouter();
  const { push } = useGuardedRouter();
  const { client, lease, summary, source } = useProtocol();
  const [state, setState] = useState<State>(LOADING);
  const [note, setNote] = useState('');
  const [isPublishing, setIsPublishing] = useState(false);
  const [notice, setNotice] = useState<
    | { kind: 'changed' | 'notEditing' }
    | { kind: 'failed'; error: string }
    | null
  >(null);
  const destination = useRef<Route | null>(null);
  // The answer to an earlier check can arrive after a later check has begun.
  const latestCheck = useRef(0);
  // A publication was sent, and it is not known whether the version exists. The
  // dialog keeps the request until it is, because only a repeat can tell.
  const isUnanswered = useRef(false);
  // The check on the server finds only what prevents a publication.
  const advice = useIssues().filter(({ severity }) => severity === 'advice');
  const isEditing = lease.status === 'editing';
  const isLost =
    notice?.kind === 'notEditing' ||
    (!isEditing &&
      lease.status !== 'connecting' &&
      !isPublishing &&
      notice?.kind !== 'failed');

  const check = useCallback(async () => {
    latestCheck.current += 1;
    const current = latestCheck.current;
    const { data, error } = (await client.saves.settled())
      ? await client.publish.review()
      : { data: null, error: intl.formatMessage(messages.notSaved) };
    if (latestCheck.current !== current) return;
    setState(
      error === null
        ? { status: 'reviewed', review: data, requestId: createId() }
        : { status: 'failed', error },
    );
  }, [client, intl]);

  useEffect(() => {
    if (open && isEditing && !isUnanswered.current) void check();
  }, [open, isEditing, check]);

  useLeaveCheck({
    hasUnsaved: () => open && note !== '',
    ask: async () =>
      (await openDialog({
        type: 'choice',
        intent: 'warning',
        title: intl.formatMessage(messages.leave),
        description: intl.formatMessage(messages.leaveDescription),
        actions: {
          primary: {
            label: intl.formatMessage(messages.leaveConfirm),
            value: true,
          },
          cancel: { label: intl.formatMessage(messages.stay), value: false },
        },
      })) === true,
  });

  const checkAgain = () => {
    setState(LOADING);
    setNotice(null);
    void check();
  };
  const close = () => onOpenChange(false);
  const leaveFor = (to: Route) => {
    destination.current = to;
    close();
  };
  const openPlace = (place: FrescoPlace) =>
    leaveFor(protocolPath(summary.lineageId, source, place));

  const publish = async ({ review, requestId }: Reviewed) => {
    if (isPublishing) return;
    setIsPublishing(true);
    isUnanswered.current = true;
    // A check that is not finished would replace the request.
    latestCheck.current += 1;
    const { data, error } = await client.publish.confirm({
      reviewedSequence: review.sequence,
      note,
      requestId,
    });
    setIsPublishing(false);
    // Also after a failure, because the version may exist without an answer.
    router.refresh();
    if (error === null) {
      isUnanswered.current = false;
      setNote('');
      setState(LOADING);
      setNotice(null);
      leaveFor(
        protocolPath(summary.lineageId, `v${data.versionNumber}`, {
          page: 'overview',
        }),
      );
      add({
        title: (
          <AppMessage
            message={messages.published}
            values={{ version: data.versionNumber }}
          />
        ),
        description: <AppMessage message={messages.publishedDescription} />,
        variant: 'success',
      });
      return;
    }
    if (error === 'draft-changed') {
      isUnanswered.current = false;
      checkAgain();
      setNotice({ kind: 'changed' });
      return;
    }
    if (error === 'not-editor') {
      isUnanswered.current = false;
      setNotice({ kind: 'notEditing' });
      return;
    }
    setNotice({ kind: 'failed', error });
  };

  const view = isLost ? 'notEditing' : viewOf(state);
  const version =
    state.status === 'reviewed' ? state.review.nextVersion : undefined;
  const review = state.status === 'reviewed' && {
    ...state.review,
    issues: [...state.review.issues, ...advice],
  };
  const canPublish = view === 'loading' || view === 'ready';
  const isOnlyClose = view === 'notEditing' || view === 'unchanged';

  return (
    <Dialog
      open={open}
      closeDialog={close}
      dismissible={!isPublishing}
      title={intl.formatMessage(titles[view], { version })}
      onExitComplete={() => {
        if (!isUnanswered.current) {
          setState(LOADING);
          setNotice(null);
        }
        const to = destination.current;
        destination.current = null;
        if (to !== null) void push(to);
      }}
      footer={
        <>
          <Button
            color={isOnlyClose ? 'primary' : 'default'}
            onClick={close}
            disabled={isPublishing}
          >
            {intl.formatMessage(
              canPublish ? commonMessages.cancel : commonMessages.close,
            )}
          </Button>
          {!isOnlyClose && (
            // One button in every state, so that it keeps the focus.
            <Button
              color="primary"
              icon={view === 'ready' ? <Rocket /> : <RefreshCw />}
              aria-disabled={view === 'loading' || isPublishing || undefined}
              onClick={() => {
                if (view === 'loading' || isPublishing) return;
                if (view === 'ready' && state.status === 'reviewed') {
                  void publish(state);
                } else {
                  checkAgain();
                }
              }}
            >
              {view === 'loading' && intl.formatMessage(messages.loading)}
              {view === 'ready' &&
                intl.formatMessage(
                  isPublishing ? messages.publishing : messages.title,
                  { version },
                )}
              {(view === 'failed' || view === 'refused') &&
                intl.formatMessage(messages.checkAgain)}
            </Button>
          )}
        </>
      }
    >
      {view === 'loading' && (
        <div className="flex min-h-64 items-center justify-center">
          <Spinner />
        </div>
      )}
      {view === 'notEditing' && (
        <Paragraph>
          {intl.formatMessage(
            notice?.kind === 'notEditing'
              ? messages.notEditingDescription
              : messages.leaseLost,
          )}
        </Paragraph>
      )}
      {view === 'unchanged' && (
        <Paragraph>
          {intl.formatMessage(messages.unchangedDescription)}
        </Paragraph>
      )}
      {view === 'failed' && state.status === 'failed' && (
        <Paragraph>{state.error}</Paragraph>
      )}
      {!isLost && review && view !== 'unchanged' && (
        <>
          {notice?.kind === 'changed' && (
            <Alert variant="warning">
              <AlertTitle>
                {intl.formatMessage(messages.changedMeanwhile)}
              </AlertTitle>
              <AlertDescription>
                {intl.formatMessage(messages.changedMeanwhileDescription)}
              </AlertDescription>
            </Alert>
          )}
          {view === 'refused' && (
            <PublishRefused review={review} onOpen={openPlace} />
          )}
          {view === 'ready' && (
            <Review
              review={review}
              note={note}
              onNoteChange={setNote}
              onOpen={openPlace}
              onCompare={(liveVersion) =>
                leaveFor(
                  comparePath(summary.lineageId, source, `v${liveVersion}`),
                )
              }
            />
          )}
          {notice?.kind === 'failed' && (
            <Alert ref={scrollIntoSight} variant="destructive">
              <AlertTitle>
                {intl.formatMessage(messages.notPublished)}
              </AlertTitle>
              <AlertDescription>
                {notice.error} {intl.formatMessage(messages.safeToRepeat)}
              </AlertDescription>
            </Alert>
          )}
        </>
      )}
    </Dialog>
  );
}
