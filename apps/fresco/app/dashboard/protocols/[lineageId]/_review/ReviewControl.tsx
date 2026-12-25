'use client';

import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { useAccessibilityAnnouncements } from '@codaco/fresco-ui/dnd/useAccessibilityAnnouncements';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@codaco/fresco-ui/Popover';
import { useToast } from '@codaco/fresco-ui/Toast';
import ReviewPopoverContent from '@codaco/protocol-builder/review/ReviewPopoverContent';
import ReviewProgressRing from '@codaco/protocol-builder/review/ReviewProgressRing';
import type { ReviewSession } from '@codaco/protocol-builder/review/reviewSession';
import ReviewSparklesIcon from '@codaco/protocol-builder/review/ReviewSparklesIcon';
import { useStartReviewWizard } from '@codaco/protocol-builder/review/StartReviewWizard';

import { useProtocol } from '../_shell/ProtocolContext';
import ReasonButton from '../_shell/ReasonButton';

const messages = defineMessages({
  review: {
    id: 'fresco.ReviewControl.review',
    defaultMessage: 'Review protocol',
    description:
      'Button that opens the automated review of a protocol, or the dialog that starts one when the protocol has no review.',
  },
  undecided: {
    id: 'fresco.ReviewControl.undecided',
    defaultMessage:
      'Review protocol ({count, plural, one {# problem} other {# problems}} to decide)',
    description:
      'Button that opens the automated review of a protocol. count is the number of problems in the review for which the researcher has not yet chosen what to do.',
  },
  reviewing: {
    id: 'fresco.ReviewControl.reviewing',
    defaultMessage: 'Reviewing…',
    description:
      'Label of the button that opens the automated review of a protocol, while the review is being written.',
  },
  finished: {
    id: 'fresco.ReviewControl.finished',
    defaultMessage:
      'The review is finished. {count, plural, =0 {It found no problems.} one {It found # problem.} other {It found # problems.}}',
    description:
      'Said to people who use a screen reader when the automated review of a protocol is finished. count is the number of problems that it found.',
  },
  failed: {
    id: 'fresco.ReviewControl.failed',
    defaultMessage:
      'The review was not completed. The Review protocol button shows the reason.',
    description:
      'Said to people who use a screen reader when the automated review of a protocol could not be completed. “Review protocol” is the label of a button.',
  },
  notEditing: {
    id: 'fresco.ReviewControl.notEditing',
    defaultMessage: 'The review was not saved',
    description:
      'Title of the message shown when an automated review of a protocol was requested or finished while the person could not edit the protocol, for example because another person had started to edit it.',
  },
  notEditingDescription: {
    id: 'fresco.ReviewControl.notEditingDescription',
    defaultMessage:
      'A review can be saved only while you are editing the protocol. When you can edit again, start another review.',
    description:
      'Body of the message shown when an automated review of a protocol was requested or finished while the person could not edit the protocol.',
  },
});

/**
 * The button of the review, the dialog that starts one, and the panel that
 * shows a review while it is written and afterwards.
 */
export default function ReviewControl({
  session,
}: Readonly<{ session: ReviewSession }>) {
  const intl = useAppIntl();
  const { readOnlyReason } = useProtocol();
  const { recordRead, run, counts, summary } = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
  const openWizard = useStartReviewWizard(session);
  const { announce } = useAccessibilityAnnouncements();
  const { add } = useToast();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  // While the panel closes because the dialog opens, which then has focus.
  const handingOver = useRef(false);

  // The new review is stored a moment before the run ends, so the end of a
  // run is compared with the review that it began from.
  const reviewId = summary?.reviewId ?? null;
  const previous = useRef({ status: run.status, startedFrom: reviewId });
  useEffect(() => {
    const before = previous.current;
    const startedFrom =
      run.status === 'running' && before.status !== 'running'
        ? reviewId
        : before.startedFrom;
    previous.current = { status: run.status, startedFrom };
    if (before.status !== 'running' || run.status === 'running') return;
    const say = (message: string) =>
      announce(message, trigger.current ?? undefined);
    if (run.status === 'failed') {
      say(intl.formatMessage(messages.failed));
    } else if (reviewId !== startedFrom) {
      say(intl.formatMessage(messages.finished, { count: counts.total }));
    }
  }, [announce, counts.total, intl, reviewId, run.status]);

  const start = async () => {
    const { status } = await session.start();
    if (status === 'refused') {
      announce(
        intl.formatMessage(messages.failed),
        trigger.current ?? undefined,
      );
    }
    // A review can take minutes, so the message stays until it is closed.
    if (status === 'notEditing') {
      add({
        title: intl.formatMessage(messages.notEditing),
        description: intl.formatMessage(messages.notEditingDescription),
        variant: 'destructive',
        timeout: 0,
      });
    }
  };
  const returnFocus = useCallback(() => trigger.current, []);
  const request = async (options?: { preferOwnModel?: boolean }) => {
    handingOver.current = true;
    setOpen(false);
    const completed = await openWizard(returnFocus, options);
    handingOver.current = false;
    if (!completed) return;
    setOpen(true);
    await start();
  };

  if (!recordRead) return null;

  const nothingToShow = summary === null && run.status === 'idle';
  let icon: ReactNode = <ReviewSparklesIcon aria-hidden />;
  let label = intl.formatMessage(messages.review);
  if (run.status === 'running') {
    icon = (
      <ReviewProgressRing received={run.received} thinking={run.thinking} />
    );
    label = intl.formatMessage(messages.reviewing);
  } else if (counts.undecided > 0) {
    label = intl.formatMessage(messages.undecided, {
      count: counts.undecided,
    });
  }

  return (
    <Popover
      open={open && !(nothingToShow && readOnlyReason !== null)}
      onOpenChange={(next) => {
        if (next && nothingToShow) {
          if (readOnlyReason === null) void request();
          return;
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger
        render={
          <ReasonButton
            ref={trigger}
            color="primary"
            className="h-auto min-h-10 py-1.5 whitespace-normal"
            icon={icon}
            unavailable={nothingToShow ? readOnlyReason : null}
          />
        }
      >
        {label}
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="end"
        className="p-0"
        finalFocus={() => !handingOver.current}
      >
        <ReviewPopoverContent
          session={session}
          onClose={() => setOpen(false)}
          onRequestReview={() => void request()}
          onRetryReview={() => void start()}
          onUseOwnModel={() => void request({ preferOwnModel: true })}
          announce={announce}
        />
      </PopoverContent>
    </Popover>
  );
}
