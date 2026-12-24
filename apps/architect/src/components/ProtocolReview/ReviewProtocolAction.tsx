import { Loader2 } from 'lucide-react';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { useAccessibilityAnnouncements } from '@codaco/fresco-ui/dnd/useAccessibilityAnnouncements';
import {
  defineToolbarChild,
  ToolbarButton,
  type ToolbarButtonProps,
  ToolbarPopover,
} from '@codaco/fresco-ui/SegmentedToolbar';
import { OWN_MODEL } from '@codaco/protocol-builder-core/review/ownModel';
import type { ProjectActionsMode } from '~/components/ProjectNav/ProjectActions';
import { useAppDispatch, useAppSelector, useAppStore } from '~/ducks/hooks';
import { getActiveProtocolId } from '~/ducks/modules/app';
import {
  getIsProtocolReviewRecordRead,
  getProtocolReviewCounts,
  getProtocolReviewProgress,
  getProtocolReviewRun,
  getProtocolReviewSummary,
  getProtocolReviewTarget,
  refreshReviewProviders,
  startReview,
} from '~/ducks/modules/protocolReview';
import { type ReviewPlace, reviewPlaceAt } from '~/protocolReview/reviewPlace';
import { getIsProtocolReviewEnabled } from '~/selectors/protocol';

import ReviewPopoverContent from './ReviewPopoverContent';
import ReviewProgressRing from './ReviewProgressRing';
import ReviewSparklesIcon from './ReviewSparklesIcon';
import { useStartReviewWizard } from './StartReviewWizard';
import { useReviewAvailability } from './useReviewAvailability';

const messages = defineMessages({
  reviewProtocol: {
    id: 'architect.protocolReview.button.reviewProtocol',
    defaultMessage: 'Review protocol',
    description:
      'Toolbar button on the Stages screen that opens the automated protocol review.',
  },
  reviewing: {
    id: 'architect.protocolReview.button.reviewing',
    defaultMessage: 'Reviewing…',
    description:
      'Label of the Review protocol toolbar button while an automated review runs.',
  },
});

type ReviewProtocolActionProps = {
  ref?: ToolbarButtonProps['ref'];
  /** The screen it is on, other than the Stages screen. */
  place?: ReviewPlace | null;
};

/**
 * The Review protocol toolbar control on the Stages screen: the button, the
 * dialog every review is asked for through, and the panel that shows a
 * review running and then its results.
 *
 * The review itself lives in the store, so it carries on when this closes or
 * the researcher leaves the page, and everything here shows its current
 * state when they come back.
 */
const ReviewProtocolAction = defineToolbarChild(function ReviewProtocolAction({
  ref,
  place = null,
}: ReviewProtocolActionProps) {
  const intl = useAppIntl();
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const { online, canRequest } = useReviewAvailability();
  const recordRead = useAppSelector(getIsProtocolReviewRecordRead);
  const run = useAppSelector(getProtocolReviewRun);
  const progress = useAppSelector(getProtocolReviewProgress);
  const counts = useAppSelector(getProtocolReviewCounts);
  const summary = useAppSelector(getProtocolReviewSummary);
  const openWizard = useStartReviewWizard();
  const protocolId = useAppSelector(getActiveProtocolId);
  const { announce } = useAccessibilityAnnouncements();

  // Whether any provider has budget left decides what the button opens, so
  // the service is asked as soon as the button is on screen, and again when
  // the connection comes back; not first when it is pressed.
  useEffect(() => {
    if (online) void dispatch(refreshReviewProviders());
  }, [dispatch, online]);

  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // Set while the popover closes to hand the researcher to a dialog: focus
  // then belongs to the dialog, not back on the button.
  const handingOff = useRef(false);
  const returnToTrigger = useCallback(() => triggerRef.current, []);

  // A run that ends is said aloud: the popover may be closed, and the
  // button's own change is silent.
  // The review a run began from: the new one is saved a moment before the
  // run is marked finished, so the comparison is with where it started.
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
    if (run.status === 'failed') {
      announce(
        'Protocol review could not be completed. Open Review protocol to see why.',
      );
    } else if (reviewId !== null && reviewId !== startedFrom) {
      announce(
        `Protocol review finished. ${
          counts.total === 0
            ? 'It found no problems.'
            : `It found ${counts.total} ${counts.total === 1 ? 'problem' : 'problems'}.`
        }`,
      );
    }
  }, [announce, counts.total, reviewId, run.status]);

  // A refused start changes nothing on screen, so it is said aloud; the
  // popover shows why.
  // Started for the protocol that was open when the researcher asked. The
  // dialog waits on a save before it gets here, and a protocol opened in
  // that time is not the one they asked to have reviewed.
  const start = useCallback(async () => {
    const result = await dispatch(startReview(protocolId ?? undefined));
    if (result.status === 'refused') {
      announce('The review could not start. Review protocol says why.');
    }
  }, [announce, dispatch, protocolId]);

  // Every review is asked for through the dialog. Completing it opens the
  // panel, where the review is seen running; leaving it returns the
  // researcher to the button.
  const requestReview = useCallback(
    async (options: { preferOwnModel?: boolean } = {}) => {
      handingOff.current = true;
      setOpen(false);
      const completed = await openWizard(returnToTrigger, options);
      handingOff.current = false;
      if (!completed) return;
      setOpen(true);
      // Offline, the dialog saved the study details and nothing can be sent;
      // but for the researcher's own model, which may be on this computer.
      // Who writes the review was chosen in the dialog, so it is read now.
      if (
        online ||
        getProtocolReviewTarget(store.getState()).provider === OWN_MODEL
      ) {
        await start();
      }
    },
    [online, openWizard, returnToTrigger, start, store],
  );

  const running = run.status === 'running';
  let icon: ReactNode = <ReviewSparklesIcon aria-hidden />;
  let label: ReactNode = intl.formatMessage(messages.reviewProtocol);
  // The count of problems still to decide: kept beside the icon while the
  // toolbar draws this control as its icon alone (`collapsible`).
  let badge: ReactNode;
  if (running && open) {
    icon = <Loader2 className="motion-safe:animate-spin" aria-hidden />;
    label = intl.formatMessage(messages.reviewing);
  } else if (running) {
    icon = <ReviewProgressRing fraction={progress ?? 0} />;
    label = intl.formatMessage(messages.reviewing);
  } else if (summary && counts.undecided > 0) {
    badge = (
      <span className="bg-primary text-primary-contrast ms-1 inline-flex min-w-6 items-center justify-center rounded-full px-1.5 text-xs leading-6 font-bold">
        {intl.formatNumber(counts.undecided)}
      </span>
    );
    label = (
      <>
        {intl.formatMessage(messages.reviewProtocol)}
        {/* Screen-reader text: English, after the translated visible label. In
            parentheses because browsers put a space before a hidden span. */}{' '}
        <span className="sr-only" lang="en">
          {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text */}
          {`(${counts.undecided} ${counts.undecided === 1 ? 'problem' : 'problems'} still to decide)`}
        </span>
      </>
    );
  }

  return (
    <>
      <ToolbarPopover
        ref={ref}
        open={open}
        onOpenChange={(next) => {
          // With no review, none running and nothing in the way of asking
          // for one, there is nothing for the panel to show: the button
          // goes straight to the dialog.
          if (
            next &&
            recordRead &&
            summary === null &&
            run.status === 'idle' &&
            canRequest
          ) {
            void requestReview();
            return;
          }
          if (next) handingOff.current = false;
          setOpen(next);
        }}
        contentProps={{
          'side': 'top',
          'className': 'p-0',
          // Named by its own heading, not by the button's label.
          'aria-label': undefined,
          'showArrow': true,
          'finalFocus': () => !handingOff.current,
        }}
        trigger={
          <ToolbarButton
            ref={triggerRef}
            icon={icon}
            variant="gradient-outline"
            collapsible
            badge={badge}
            aria-busy={running || undefined}
          >
            {label}
          </ToolbarButton>
        }
      >
        <ReviewPopoverContent
          onClose={() => setOpen(false)}
          onRequestReview={() => void requestReview()}
          onRetryReview={() => void start()}
          onUseOwnModel={() => void requestReview({ preferOwnModel: true })}
          announce={announce}
          place={place}
        />
      </ToolbarPopover>
    </>
  );
});

/**
 * The Review protocol control for a toolbar at `location`, while the protocol
 * has the experiment on and this tab may edit it: on the Stages screen, where
 * reviews are asked for, and, once there is a review, in a stage's editor and
 * on the Codebook page, where its problems are fixed. Undefined everywhere
 * else.
 */
export const useReviewProtocolToolbarAction = (
  location: string,
  mode: ProjectActionsMode,
): ReactNode | undefined => {
  const enabled = useAppSelector(getIsProtocolReviewEnabled);
  const reviewed = useAppSelector(
    (state) => getProtocolReviewSummary(state) !== null,
  );
  if (!enabled || mode !== 'authoring') return undefined;
  if (location === '/protocol') {
    return <ReviewProtocolAction key="protocol-review" />;
  }
  const place = reviewPlaceAt(location);
  if (place === null || !reviewed) return undefined;
  return <ReviewProtocolAction key="protocol-review" place={place} />;
};
