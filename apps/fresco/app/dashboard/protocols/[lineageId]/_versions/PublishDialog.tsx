'use client';

import { createId } from '@paralleldrive/cuid2';
import {
  MessageCircleCheck,
  MessageCircleMore,
  MessageCirclePlus,
  RefreshCw,
  Rocket,
} from 'lucide-react';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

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
import { protocolPath } from '~/lib/protocol-editing/paths';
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
  interviews: {
    id: 'fresco.PublishDialog.interviews',
    defaultMessage: 'What happens to interviews',
    description:
      'Heading in the dialog that publishes a protocol, above the effect on new interviews and on interviews that exist.',
  },
  new: {
    id: 'fresco.PublishDialog.new',
    defaultMessage: 'New interviews',
    description:
      'Label in the dialog that publishes a protocol, above what the publication means for interviews that start later.',
  },
  newDescription: {
    id: 'fresco.PublishDialog.newDescription',
    defaultMessage:
      'They use version {version, number} as soon as you publish it. Links for participants stay the same.',
    description:
      'What the publication of a protocol means for new interviews. version is the number that the draft gets.',
  },
  inProgress: {
    id: 'fresco.PublishDialog.inProgress',
    defaultMessage:
      '{count, plural, =0 {No interviews in progress} one {# interview in progress} other {# interviews in progress}}',
    description:
      'Label in the dialog that publishes a protocol, with the number of interviews that have started and are not finished.',
  },
  inProgressDescription: {
    id: 'fresco.PublishDialog.inProgressDescription',
    defaultMessage: 'They continue on the version that they started with.',
    description:
      'What the publication of a protocol means for interviews that are in progress. A list with the number of interviews for each version follows.',
  },
  inProgressOn: {
    id: 'fresco.PublishDialog.inProgressOn',
    defaultMessage: '{count, number} on version {version, number}',
    description:
      'Item of the list of versions with interviews in progress. count is the number of interviews on that version.',
  },
  completed: {
    id: 'fresco.PublishDialog.completed',
    defaultMessage:
      '{count, plural, =0 {No completed interviews} one {# completed interview} other {# completed interviews}}',
    description:
      'Label in the dialog that publishes a protocol, with the number of interviews that are finished.',
  },
  completedDescription: {
    id: 'fresco.PublishDialog.completedDescription',
    defaultMessage: 'They do not change. You can export them as before.',
    description:
      'What the publication of a protocol means for interviews that are finished.',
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
      '{count, plural, =0 {No changes to the content since version {version}} one {# change since version {version}} other {# changes since version {version}}}',
    description:
      'Heading of the list of changes in the dialog that publishes a protocol. version is the version that new interviews use now. The number is 0 when only the files of the resources are different.',
  },
  first: {
    id: 'fresco.PublishDialog.first',
    defaultMessage: 'This is the first version',
    description:
      'Heading in the dialog that publishes a protocol, in place of the list of changes, when no version was published before.',
  },
  firstDescription: {
    id: 'fresco.PublishDialog.firstDescription',
    defaultMessage:
      'Participants can take part when it is published. You can continue to edit the draft afterwards, and publish it again.',
    description: 'Explains the publication of the first version of a protocol.',
  },
  notCompared: {
    id: 'fresco.PublishDialog.notCompared',
    defaultMessage: 'The changes cannot be listed',
    description:
      'Heading in the dialog that publishes a protocol, in place of the list of changes.',
  },
  notComparedDescription: {
    id: 'fresco.PublishDialog.notComparedDescription',
    defaultMessage:
      'Version {version, number} uses an older schema, so Fresco cannot compare it with the draft.',
    description:
      'Explains why there is no list of changes in the dialog that publishes a protocol. version is the version that new interviews use now. A schema is the format of a protocol file.',
  },
  data: {
    id: 'fresco.PublishDialog.data',
    defaultMessage: 'Data from earlier versions will differ',
    description:
      'Title of a warning before a protocol is published. A list of the data that new interviews will no longer collect in the same way follows.',
  },
  cancel: {
    id: 'fresco.PublishDialog.cancel',
    defaultMessage: 'Cancel',
    description:
      'Button that closes the dialog without publishing the protocol.',
  },
  close: {
    id: 'fresco.PublishDialog.close',
    defaultMessage: 'Close',
    description:
      'Button that closes the dialog that publishes a protocol, when publication is not possible now.',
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

const Effects = ({ review }: Readonly<{ review: PublishReview }>) => {
  const intl = useAppIntl();
  const { nextVersion, staying } = review;
  const countOf = (key: 'inProgress' | 'completed') =>
    staying.reduce((sum, version) => sum + version[key], 0);
  const inProgress = countOf('inProgress');
  const completed = countOf('completed');
  const rows = [
    {
      icon: MessageCirclePlus,
      title: intl.formatMessage(messages.new),
      text: intl.formatMessage(messages.newDescription, {
        version: nextVersion,
      }),
    },
    {
      icon: MessageCircleMore,
      title: intl.formatMessage(messages.inProgress, { count: inProgress }),
      text:
        inProgress > 0 && intl.formatMessage(messages.inProgressDescription),
      versions: staying.filter((version) => version.inProgress > 0),
    },
    {
      icon: MessageCircleCheck,
      title: intl.formatMessage(messages.completed, { count: completed }),
      text: completed > 0 && intl.formatMessage(messages.completedDescription),
    },
  ];
  return (
    <ul className="divide-outline mb-7 divide-y">
      {rows.map(({ icon: Icon, title, text, versions = [] }) => (
        <li key={title} className="flex gap-3.5 py-3">
          <Icon aria-hidden className="text-primary mt-1 size-5 shrink-0" />
          <div className="min-w-0">
            <p className="font-heading font-bold">{title}</p>
            {text && <p className="text-sm">{text}</p>}
            {versions.length > 0 && (
              <ul className="list-disc ps-5 text-sm">
                {versions.map(({ versionNumber, inProgress: count }) => (
                  <li key={versionNumber}>
                    {intl.formatMessage(messages.inProgressOn, {
                      count,
                      version: versionNumber,
                    })}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
};

const Changes = ({
  review: { changes, liveVersion },
}: Readonly<{ review: PublishReview }>) => {
  const intl = useAppIntl();
  const explained = (
    title: 'first' | 'notCompared',
    text: 'firstDescription' | 'notComparedDescription',
  ) => (
    <>
      <Heading level="h3" margin="none" className="mb-3 text-lg">
        {intl.formatMessage(messages[title])}
      </Heading>
      <Paragraph className="text-sm">
        {intl.formatMessage(messages[text], { version: liveVersion ?? 0 })}
      </Paragraph>
    </>
  );
  if (liveVersion === null) return explained('first', 'firstDescription');
  if (changes === null) {
    return explained('notCompared', 'notComparedDescription');
  }
  return (
    <>
      <Heading level="h3" margin="none" className="mb-3 text-lg">
        {intl.formatMessage(messages.changes, {
          count: changes.length,
          version: liveVersion,
        })}
      </Heading>
      <div className="mb-5">
        <ChangeList changes={changes} />
      </div>
    </>
  );
};

const Review = ({
  review,
  note,
  onNoteChange,
  onOpen,
}: Readonly<{
  review: PublishReview;
  note: string;
  onNoteChange: (note: string) => void;
  onOpen: (place: FrescoPlace) => void;
}>) => {
  const intl = useAppIntl();
  const { basedOnOlderThanLive: older, dataChanges, issues } = review;
  return (
    <>
      {older && (
        <Alert variant="warning">
          <AlertTitle>{intl.formatMessage(messages.older)}</AlertTitle>
          <AlertDescription>
            {intl.formatMessage(messages.olderDescription, older)}
          </AlertDescription>
        </Alert>
      )}
      <div className="tablet-portrait:grid-cols-2 grid gap-x-10 gap-y-6">
        <div className="min-w-0">
          <Heading level="h3" margin="none" className="mb-3 text-lg">
            {intl.formatMessage(messages.interviews)}
          </Heading>
          <Effects review={review} />
          <UnconnectedField
            name="note"
            label={intl.formatMessage(messages.note)}
            hint={intl.formatMessage(messages.noteHint)}
            component={TextAreaField}
            value={note}
            onChange={(value) => onNoteChange(value ?? '')}
            rows={3}
          />
        </div>
        <div className="min-w-0">
          <Changes review={review} />
          {dataChanges.length > 0 && (
            <Alert variant="warning">
              <AlertTitle>{intl.formatMessage(messages.data)}</AlertTitle>
              <AlertDescription className="text-sm">
                <ul className="list-disc ps-4">
                  {dataChanges.map((sentence) => (
                    <li key={sentence} className="wrap-anywhere">
                      {sentence}
                    </li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}
          <IssueGroup severity="advice" issues={issues} onOpen={onOpen} />
        </div>
      </div>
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
  const advice = useIssues().issues.filter(
    ({ severity }) => severity === 'advice',
  );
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
  const openPlace = (place: FrescoPlace) => {
    destination.current = protocolPath(summary.lineageId, source, place);
    close();
  };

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
      close();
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
  const isWide = view === 'loading' || view === 'ready';

  return (
    <Dialog
      open={open}
      closeDialog={close}
      dismissible={!isPublishing}
      size={isWide ? 'editor' : 'readable'}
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
          <Button onClick={close} disabled={isPublishing}>
            {intl.formatMessage(isWide ? messages.cancel : messages.close)}
          </Button>
          {view !== 'notEditing' && view !== 'unchanged' && (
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
        <div className="flex min-h-40 items-center justify-center">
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
            />
          )}
          {notice?.kind === 'failed' && (
            <Alert variant="destructive">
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
