import { ArrowRight, CircleCheck, PenLine, X } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';

import {
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { Badge, type BadgeTone } from '@codaco/fresco-ui/Badge';
import { Button } from '@codaco/fresco-ui/Button';
import CloseButton from '@codaco/fresco-ui/CloseButton';
import { PopoverTitle } from '@codaco/fresco-ui/Popover';
import ProgressBar from '@codaco/fresco-ui/ProgressBar';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import SegmentedSwitcher from '@codaco/fresco-ui/SegmentedSwitcher';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type {
  ReviewErrorCode,
  ReviewProvider,
} from '@codaco/protocol-builder-core/review/contract';
import {
  OWN_MODEL,
  type OwnModelErrorCode,
} from '@codaco/protocol-builder-core/review/ownModel';

import { useLanguageName } from '../display/useLanguageName.ts';
import type { EditorPlace } from '../host/editorHost.ts';
import {
  useEditorHost,
  useEditorReadOnly,
  useStageNumbers,
  useEditorProtocol,
} from '../host/EditorHostProvider.tsx';
import type { FixPlace } from './describeFix.ts';
import { formatOwnModelFailure } from './ownModelText.ts';
import ReviewComment from './ReviewComment.tsx';
import {
  GuardedButton,
  ProtocolPlaceLink,
  ReadOnlyRefusal,
} from './reviewControls.tsx';
import type {
  FindingDisplayStatus,
  ReviewFindingView,
} from './reviewFindings.ts';
import ReviewProblemView from './ReviewProblemView.tsx';
import { reviewProgressFraction, type ReviewRun } from './reviewRun.ts';
import type { ReviewSession } from './reviewSession.ts';
import {
  formatLocation,
  formatLocationLink,
  formatWhen,
  severityMessage,
  SeverityIcon,
} from './reviewText.tsx';
import { useReviewAvailability } from './useReviewAvailability.ts';
import { useReviewSessionState } from './useReviewSessionState.ts';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.review.popover.title',
    defaultMessage: 'Protocol review',
    description:
      'Heading of the panel that opens from the Review protocol toolbar button, showing the automated protocol review.',
  },
  notReviewed: {
    id: 'protocolBuilder.review.popover.notReviewed',
    defaultMessage: 'Not reviewed yet',
    description:
      'Line under the Protocol review heading before the protocol has ever been reviewed.',
  },
  ready: {
    id: 'protocolBuilder.review.popover.ready',
    defaultMessage:
      'A review lists the problems it finds in your protocol, most serious first. Nothing in your protocol changes until you choose to fix a problem.',
    description:
      'Shown in the review panel while the protocol has no review: what a review gives the researcher.',
  },
  startReview: {
    id: 'protocolBuilder.review.popover.startReview',
    defaultMessage: 'Start review',
    description:
      'Button in the review panel that opens the dialog a researcher goes through to start an automated review of the protocol.',
  },
  started: {
    id: 'protocolBuilder.review.popover.started',
    defaultMessage: 'Started at {time}',
    description:
      'Line under the Protocol review heading while a review runs. {time} is a time of day, already formatted.',
  },
  runningHeading: {
    id: 'protocolBuilder.review.popover.runningHeading',
    defaultMessage:
      'Reviewing {count, plural, one {# stage} other {# stages}} against your study details',
    description:
      'Heading while an automated review runs. {count} is how many stages the protocol has.',
  },
  runningBody: {
    id: 'protocolBuilder.review.popover.runningBody',
    defaultMessage:
      'This can take a few minutes. You can close this panel and keep working. While the panel is closed, the button shows how far the review has got, then a count of the problems found.',
    description:
      'Text while an automated review runs. "The button" is the Review protocol toolbar button.',
  },
  phaseThinking: {
    id: 'protocolBuilder.review.popover.phaseThinking',
    defaultMessage:
      'The reviewer is reading your protocol and thinking it through.',
    description:
      'Line under the progress bar during the first part of an automated review, before the reviewer (an AI model) has begun writing its answer.',
  },
  phaseWriting: {
    id: 'protocolBuilder.review.popover.phaseWriting',
    defaultMessage: 'The reviewer is writing up what it found.',
    description:
      'Line under the progress bar during the second part of an automated review, while the reviewer (an AI model) writes its answer.',
  },
  cancelReview: {
    id: 'protocolBuilder.review.popover.cancelReview',
    defaultMessage: 'Cancel review',
    description:
      'Button that stops the review in progress. Nothing is saved and it does not count towards the hourly limit.',
  },
  runningCaption: {
    id: 'protocolBuilder.review.popover.runningCaption',
    defaultMessage: 'Review {current, number} of {limit, number} this hour',
    description:
      'Caption while a review runs: which of the researcher’s reviews allowed this hour it is.',
  },
  resultsIntro: {
    id: 'protocolBuilder.review.popover.resultsIntro',
    defaultMessage:
      'The results of your review are shown below in order of importance.',
    description:
      'Line under the Protocol review heading, above the list of problems the review found.',
  },
  defaultLanguageOnly: {
    id: 'protocolBuilder.review.popover.defaultLanguageOnly',
    defaultMessage:
      'Fixes change the {language} text only. After a fix, check your other translations on the <page>Languages</page> page.',
    description:
      'Small note above the list of problems an automated review found, shown only when the protocol has more than one language. {language} is the name of the protocol’s default language, the only one a suggested fix rewords. The tag around "Languages" makes it a link to the page of that name, where translations are edited; keep the tag around that word, which must match the name of the page.',
  },
  noProblems: {
    id: 'protocolBuilder.review.popover.noProblems',
    defaultMessage: 'The review found no problems.',
    description: 'Shown in place of the list when a review found nothing.',
  },
  meta: {
    id: 'protocolBuilder.review.popover.meta',
    defaultMessage: '{severity} · {location}',
    description:
      'A problem’s severity and where it is, under its title in the list. {severity} is a word such as "Serious"; {location} is a place such as "Stage 10 · Who knows whom". The dot is a separator.',
  },
  fixed: {
    id: 'protocolBuilder.review.popover.fixed',
    defaultMessage: 'Fixed for you',
    description:
      'Status of a problem whose suggested fix was made in the protocol by Architect.',
  },
  mine: {
    id: 'protocolBuilder.review.popover.mine',
    defaultMessage: 'For you to fix',
    description:
      'Status of a problem the researcher chose to fix themselves ("I will fix this").',
  },
  done: {
    id: 'protocolBuilder.review.popover.done',
    defaultMessage: 'Fixed by you',
    description:
      'Status of a problem the researcher chose to fix themselves and then marked Done.',
  },
  dismissed: {
    id: 'protocolBuilder.review.popover.dismissed',
    defaultMessage: 'Dismissed',
    description: 'Status of a problem the researcher dismissed.',
  },
  undo: {
    id: 'protocolBuilder.review.popover.undo',
    defaultMessage: 'Undo',
    description:
      'Button beside "Fixed for you" that takes the fix back out of the protocol.',
  },
  undoDismiss: {
    id: 'protocolBuilder.review.popover.undoDismiss',
    defaultMessage: 'Undo dismiss',
    description:
      'Button beside a dismissed problem in the review list that returns it to the problems still to decide.',
  },
  filterAll: {
    id: 'protocolBuilder.review.popover.filterAll',
    defaultMessage: 'All problems',
    description:
      'Option of the switch above the list of problems: show every problem the review found.',
  },
  filterMine: {
    id: 'protocolBuilder.review.popover.filterMine',
    defaultMessage: 'For you to fix',
    description:
      'Option of the switch above the list of problems: show only those the researcher chose to fix themselves.',
  },
  filterMineHere: {
    id: 'protocolBuilder.review.popover.filterMineHere',
    defaultMessage: 'For you to fix here',
    description:
      'Option of the switch above the list of problems, when the review is opened from a stage or the Codebook page: show only the problems the researcher chose to fix themselves on that screen.',
  },
  nothingMineHere: {
    id: 'protocolBuilder.review.popover.nothingMineHere',
    defaultMessage: 'Nothing here is waiting for you to fix.',
    description:
      'Shown in place of the list of problems when it shows only those the researcher chose to fix themselves on this screen, and there are none.',
  },
  goThrough: {
    id: 'protocolBuilder.review.popover.goThrough',
    defaultMessage:
      'Go through {count, plural, one {# problem} other {# problems}}',
    description:
      'Button that opens the problems still to decide one at a time. {count} is how many there are.',
  },
  dismissReview: {
    id: 'protocolBuilder.review.popover.dismissReview',
    defaultMessage: 'Dismiss review',
    description:
      'Button under the list of problems that removes the review. The protocol is then as if it had not been reviewed, and a new review can be started.',
  },
  dismissRefused: {
    id: 'protocolBuilder.review.popover.dismissRefused',
    defaultMessage:
      'The review could not be dismissed, because this protocol is open for editing in another tab. Dismiss it in that tab.',
    description:
      'Notice when Dismiss review was refused because another browser tab holds this protocol for editing.',
  },
  tryAgain: {
    id: 'protocolBuilder.review.popover.tryAgain',
    defaultMessage: 'Try again',
    description:
      'Button that sends the same review again after the review service was not available.',
  },
  quota: {
    id: 'protocolBuilder.review.popover.quota',
    defaultMessage:
      '{remaining, number} of {limit, number} reviews left this hour',
    description:
      'Caption beside the review buttons: how many reviews the researcher may still start this hour.',
  },
  offlineTitle: {
    id: 'protocolBuilder.review.notice.offlineTitle',
    defaultMessage: 'You’re offline',
    description:
      'Title of the notice shown when there is no internet connection.',
  },
  offlineBodyNoReview: {
    id: 'protocolBuilder.review.notice.offlineBodyNoReview',
    defaultMessage:
      'Protocol review needs an internet connection. You can review this protocol when you are back online.',
    description:
      'Text of the offline notice, shown in the review panel while the protocol has no review.',
  },
  hourlyTitle: {
    id: 'protocolBuilder.review.notice.hourlyTitle',
    defaultMessage:
      'You have used your {limit, plural, one {# review} other {# reviews}} for this hour',
    description:
      'Title of the notice shown when the researcher has started as many reviews as are allowed in an hour. {limit} is that number.',
  },
  hourlyBody: {
    id: 'protocolBuilder.review.notice.hourlyBody',
    defaultMessage:
      'You can review again {when}. The limit keeps this free service available to everyone.',
    description:
      'Text of the hourly limit notice. {when} is a moment such as "today at 15:32".',
  },
  budgetTitle: {
    id: 'protocolBuilder.review.notice.budgetTitle',
    defaultMessage: 'The budget for {company} has been spent',
    description:
      'Title of the notice shown when a review could not start because the budget of the provider chosen to write it is spent. {company} is the provider’s name, "Anthropic" or "OpenAI", and is not translated.',
  },
  budgetBody: {
    id: 'protocolBuilder.review.notice.budgetBody',
    defaultMessage:
      'This is a free experimental service with a fixed budget for each provider, shared by everyone who uses it. Start the review again to choose another model. Nothing in your protocol was changed.',
    description:
      'Text of the notice shown when the chosen provider’s budget is spent and another provider still has budget. A provider is the company whose AI model writes the review (Anthropic or OpenAI); the researcher chooses a model in the last step of the dialog that starts a review.',
  },
  allSpentTitle: {
    id: 'protocolBuilder.review.notice.allSpentTitle',
    defaultMessage: 'Protocol review has reached its limit',
    description:
      'Title of the notice shown when the budget of every provider is spent, so no review can start for now.',
  },
  allSpentBody: {
    id: 'protocolBuilder.review.notice.allSpentBody',
    defaultMessage:
      'This is a free experimental service with a fixed budget for each provider, shared by everyone who uses it. Every provider’s budget has been spent.',
    description:
      'Text of the notice shown when the budget of every provider is spent. A provider is the company whose AI model writes the review (Anthropic or OpenAI).',
  },
  unavailableTitle: {
    id: 'protocolBuilder.review.notice.unavailableTitle',
    defaultMessage: 'Protocol review is not available right now',
    description:
      'Title of the notice shown when the review service failed or refused the request.',
  },
  unavailableBody: {
    id: 'protocolBuilder.review.notice.unavailableBody',
    defaultMessage:
      'The problem is with the review service, not with your protocol or your connection, and the Network Canvas team has been told. Nothing in your protocol was changed, and this attempt did not count towards your limit.',
    description:
      'Text of the service unavailable notice. "Network Canvas" is a product name and is not translated.',
  },
  tooLargeTitle: {
    id: 'protocolBuilder.review.notice.tooLargeTitle',
    defaultMessage: 'This protocol is too large to review',
    description:
      'Title of the notice shown when the protocol is larger than the review service accepts.',
  },
  tooLargeBody: {
    id: 'protocolBuilder.review.notice.tooLargeBody',
    defaultMessage:
      'The review service only accepts protocols up to a fixed size, and this one is larger. Nothing in your protocol was changed, and this attempt did not count towards your limit.',
    description: 'Text of the too-large notice.',
  },
  ownModelInstead: {
    id: 'protocolBuilder.review.ownModel.useInstead',
    defaultMessage: 'Use your own model instead',
    description:
      'Link in the review panel, shown while a review cannot be started with the models the Network Canvas service offers (offline, the hourly limit is reached, or the budget is spent). It opens the dialog that starts a review with "Your own model" chosen: a model the researcher runs themselves or that their institution provides.',
  },
  dismissNotice: {
    id: 'protocolBuilder.review.notice.dismiss',
    defaultMessage: 'Dismiss',
    description:
      'Button that hides the notice about a review that could not be completed.',
  },
});

type NoticeKind =
  | 'offline'
  | 'hourly'
  | 'budget'
  | 'all_spent'
  | 'unavailable'
  | 'too_large';

const failureNotices: Record<ReviewErrorCode, NoticeKind> = {
  hourly_limit: 'hourly',
  // Which of a provider's budgets is spent changes only when it starts
  // again, which the provider's own line in the footer says.
  daily_limit: 'budget',
  monthly_limit: 'budget',
  too_large: 'too_large',
  service_unavailable: 'unavailable',
  // Neither is the researcher's to fix: the service refused a request this
  // app built, which is the service's problem as far as they can tell.
  forbidden_origin: 'unavailable',
  invalid_request: 'unavailable',
};

type Notice =
  | { kind: Exclude<NoticeKind, 'budget'> }
  | { kind: 'budget'; provider: ReviewProvider }
  /** Why the researcher's own model did not answer. */
  | { kind: 'own_model'; code: OwnModelErrorCode };

const languagesLink = (onFollow: () => void) => (chunks: ReactNode[]) => (
  <ProtocolPlaceLink place={{ page: 'languages' }} onFollow={onFollow}>
    {chunks}
  </ProtocolPlaceLink>
);

const plainNotices = {
  offline: {
    title: messages.offlineTitle,
    body: messages.offlineBodyNoReview,
  },
  all_spent: { title: messages.allSpentTitle, body: messages.allSpentBody },
  unavailable: {
    title: messages.unavailableTitle,
    body: messages.unavailableBody,
  },
  too_large: { title: messages.tooLargeTitle, body: messages.tooLargeBody },
};

const noticeOf = (
  online: boolean,
  run: ReviewRun,
  hourlyLimitReached: boolean,
  anyProviderAvailable: boolean,
  /** Whether a review started now would be asked of the researcher's own model. */
  ownModel: boolean,
): Notice | null => {
  const failure = run.status === 'failed' ? run : null;
  // Their own model's failure is its endpoint's to explain, online or not.
  if (failure?.provider === OWN_MODEL) {
    return { kind: 'own_model', code: failure.code };
  }
  // Nothing of the service's stands in the way of their own model: it has
  // no limit or budget, and may be on this computer.
  if (ownModel) return null;
  if (!online) return { kind: 'offline' };
  if (failure) {
    const kind = failureNotices[failure.code];
    if (kind !== 'budget') return { kind };
    return anyProviderAvailable
      ? { kind, provider: failure.provider }
      : { kind: 'all_spent' };
  }
  if (!anyProviderAvailable) return { kind: 'all_spent' };
  if (hourlyLimitReached) return { kind: 'hourly' };
  return null;
};

const statusMessages: Record<
  Exclude<FindingDisplayStatus, 'undecided'>,
  { message: MessageDescriptor; icon: ReactNode; tone: BadgeTone }
> = {
  fixed: {
    message: messages.fixed,
    icon: <CircleCheck aria-hidden />,
    tone: 'success',
  },
  // Still waiting on the researcher.
  mine: {
    message: messages.mine,
    icon: <PenLine aria-hidden />,
    tone: 'warning',
  },
  // Resolved too, in another colour from "Fixed for you": who fixed it.
  done: {
    message: messages.done,
    icon: <CircleCheck aria-hidden />,
    tone: 'info',
  },
  dismissed: {
    message: messages.dismissed,
    icon: <X aria-hidden />,
    tone: 'neutral',
  },
};

type ReviewPopoverContentProps = {
  session: ReviewSession;
  onClose: () => void;
  /** Opens the dialog every review is asked for through. */
  onRequestReview: () => void;
  /** Sends the review that failed again, as it was asked for. */
  onRetryReview: () => void;
  /** Opens the dialog with the researcher's own model as the choice. */
  onUseOwnModel: () => void;
  announce: (message: string) => void;
  /**
   * The stage's editor or the Codebook page, when the review was opened there.
   * The list starts on the problems for the researcher to fix there.
   */
  place?: EditorPlace | null;
};

type ListFilter = 'all' | 'mine';

/** Whether a fix made at `fixPlace` is made at `place`. */
const isFixedAt = (place: EditorPlace, fixPlace: FixPlace) =>
  place.page === 'stage'
    ? fixPlace.kind === 'stage' && fixPlace.stageId === place.stageId
    : place.page === 'codebook' && fixPlace.kind === 'codebook';

const isMineAt = (finding: ReviewFindingView, place: EditorPlace | null) =>
  finding.status === 'mine' && (!place || isFixedAt(place, finding.fixPlace));

/** What the panel shows of a review: all its problems, or one of them. */
type PanelView = { kind: 'list' } | { kind: 'problem'; findingId: string };

/**
 * What the Review protocol popover shows, by the state of the review: none
 * yet, running, or its results; with any notice about a review that could
 * not run above. The results are a list of problems, and opening one shows
 * it in the list's place.
 */
const ReviewPopoverContent = ({
  session,
  onClose,
  onRequestReview,
  onRetryReview,
  onUseOwnModel,
  announce,
  place = null,
}: ReviewPopoverContentProps) => {
  const intl = useAppIntl();
  const { appName, review } = useEditorHost();
  const stageNumbers = useStageNumbers();
  const canChoose = !useEditorReadOnly();
  const { run, summary, findings, counts } = useReviewSessionState(session);
  // Opened where the researcher is fixing problems themselves, the list
  // starts on those; anywhere else, or with none there, on all of them.
  const [filter, setFilter] = useState<ListFilter>(() =>
    place && findings.some((finding) => isMineAt(finding, place))
      ? 'mine'
      : 'all',
  );
  const listed =
    filter === 'all'
      ? findings
      : findings.filter((finding) => isMineAt(finding, place));
  const stageCount = useEditorProtocol((protocol) => protocol.stages.length);
  const localization = useEditorProtocol((protocol) => protocol.localization);
  const languageName = useLanguageName();
  const {
    now,
    online,
    limit,
    remaining,
    providers,
    provider,
    hourlyResetsAt,
    canRequest,
    reason: blockedReason,
    serviceBlocked,
  } = useReviewAvailability(session);
  const captionId = useId();

  const [view, setView] = useState<PanelView>({ kind: 'list' });
  // The problem last shown, whose row takes focus when the list comes back.
  const returnTo = useRef<string | null>(null);
  const [dismissRefused, setDismissRefused] = useState(false);
  // What is being typed, while the box for written feedback is open.
  const [commentDraft, setCommentDraft] = useState<string | null>(null);

  const openFinding = (findingId: string) => {
    setView({ kind: 'problem', findingId });
  };
  const showList = () => {
    if (view.kind === 'problem') returnTo.current = view.findingId;
    setView({ kind: 'list' });
  };

  // Which providers have budget left is the service's to say, so it is asked
  // each time this opens, and again when the connection comes back.
  useEffect(() => {
    if (online) void session.refreshProviders();
  }, [session, online]);

  const running = run.status === 'running';
  // A notice is about a review that cannot be asked for or did not finish.
  // With results on screen there is nothing to ask for until they are
  // dismissed, so none is shown.
  const notice =
    summary && !running
      ? null
      : noticeOf(
          online,
          run,
          hourlyResetsAt !== null,
          providers.some((choice) => choice.available),
          provider === OWN_MODEL,
        );

  const subline = (() => {
    if (running) {
      return intl.formatMessage(messages.started, {
        time: intl.formatTime(run.startedAt, {
          hour: 'numeric',
          minute: '2-digit',
        }),
      });
    }
    if (!summary) return intl.formatMessage(messages.notReviewed);
    return findings.length === 0
      ? null
      : intl.formatMessage(messages.resultsIntro);
  })();

  const noticeContent = (
    shown: Notice,
  ): { title: string; body: string | null } => {
    if (shown.kind === 'own_model') {
      return formatOwnModelFailure(intl, shown.code, appName);
    }
    if (shown.kind === 'hourly') {
      return {
        title: intl.formatMessage(messages.hourlyTitle, { limit }),
        body:
          hourlyResetsAt === null
            ? null
            : intl.formatMessage(messages.hourlyBody, {
                when: formatWhen(intl, hourlyResetsAt, now),
              }),
      };
    }
    if (shown.kind === 'budget') {
      return {
        title: intl.formatMessage(messages.budgetTitle, {
          company: review.hosted?.providerNames[shown.provider].company ?? '',
        }),
        body: intl.formatMessage(messages.budgetBody),
      };
    }
    const { title, body } = plainNotices[shown.kind];
    return { title: intl.formatMessage(title), body: intl.formatMessage(body) };
  };

  const renderNotice = () => {
    if (notice === null) return null;
    const dismiss =
      run.status === 'failed' ? (
        <Button variant="text" onClick={session.dismissFailure}>
          {intl.formatMessage(messages.dismissNotice)}
        </Button>
      ) : null;
    const content = noticeContent(notice);
    return (
      <div className="px-6 pb-4">
        <Alert variant="warning" className="my-0">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <AlertTitle headingLevel="h3">{content.title}</AlertTitle>
            {content.body !== null && (
              <AlertDescription className="text-sm">
                {content.body}
              </AlertDescription>
            )}
            {dismiss && <div className="flex justify-end">{dismiss}</div>}
          </div>
        </Alert>
      </div>
    );
  };

  const renderRow = (finding: ReviewFindingView) => {
    const status = finding.status === 'undecided' ? null : finding.status;
    const link =
      finding.status === 'mine' || finding.status === 'done'
        ? formatLocationLink(intl, finding.fixPlace, stageNumbers)
        : null;
    return (
      <li
        key={finding.id}
        className="border-outline has-[>button:hover]:bg-surface-1 border-t"
      >
        <button
          type="button"
          ref={(row) => {
            if (row === null || returnTo.current !== finding.id) return;
            returnTo.current = null;
            row.focus();
          }}
          onClick={() => openFinding(finding.id)}
          className="focusable flex w-full items-start gap-3 px-6 py-3 text-start"
        >
          <SeverityIcon severity={finding.severity} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="font-heading leading-snug font-bold wrap-break-word">
              {finding.title}
            </span>
            <span className="text-sm text-current/70">
              {intl.formatMessage(messages.meta, {
                severity: intl.formatMessage(severityMessage(finding.severity)),
                location: formatLocation(intl, finding.location, stageNumbers),
              })}
            </span>
          </span>
          <ArrowRight
            className="mt-1 size-4 shrink-0 rtl:rotate-180"
            aria-hidden
          />
        </button>
        {status !== null && (
          <div className="flex flex-wrap items-center gap-3 ps-17 pe-6 pb-3">
            <Badge
              render={<span />}
              appearance="outline"
              tone={statusMessages[status].tone}
              icon={statusMessages[status].icon}
              className="[&_svg]:size-3.5"
            >
              {intl.formatMessage(statusMessages[status].message)}
            </Badge>
            {canChoose && finding.canUndo && (
              <Button
                variant="link"
                onClick={async () => {
                  const result = await session.undoFix(finding.id);
                  if (result.ok) {
                    announce(`Fix undone: ${finding.title}`);
                  }
                }}
              >
                {intl.formatMessage(messages.undo)}
              </Button>
            )}
            {link && (
              <ProtocolPlaceLink
                place={link.place}
                onFollow={onClose}
                className="text-sm"
              >
                {link.label}
              </ProtocolPlaceLink>
            )}
            {canChoose &&
              finding.canRestore &&
              finding.status === 'dismissed' && (
                <Button
                  variant="link"
                  onClick={() => void session.decide(finding.id, 'undecided')}
                >
                  {intl.formatMessage(messages.undoDismiss)}
                </Button>
              )}
          </div>
        )}
      </li>
    );
  };

  const firstUndecided = findings.find(
    (finding) => finding.status === 'undecided',
  );
  // A review the service could not answer is sent again as it was asked
  // for. Every other start goes through the dialog.
  const retry =
    run.status === 'failed' &&
    run.provider !== OWN_MODEL &&
    failureNotices[run.code] === 'unavailable';

  const shownIndex =
    view.kind === 'problem' && summary && !running
      ? findings.findIndex((finding) => finding.id === view.findingId)
      : -1;
  const shown = shownIndex === -1 ? undefined : findings[shownIndex];

  const dismiss = async () => {
    const dismissed = await session.dismiss();
    setDismissRefused(!dismissed);
    if (!dismissed) return;
    announce('Review dismissed.');
    onClose();
  };

  const body = running ? (
    <div className="flex flex-col gap-4 px-6 pb-4">
      <Heading level="h3" margin="none" className="text-lg">
        {intl.formatMessage(messages.runningHeading, {
          count: stageCount,
        })}
      </Heading>
      <Paragraph margin="none">
        {intl.formatMessage(messages.runningBody)}
      </Paragraph>
      <ProgressBar
        orientation="horizontal"
        tone="info"
        nudge={false}
        // oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text
        label="Review progress"
        percentProgress={Math.round(
          reviewProgressFraction(run.received, run.thinking) * 100,
        )}
      />
      {/* A status, so the change from thinking to writing is read out once. */}
      <Paragraph margin="none" role="status" className="text-sm">
        {intl.formatMessage(
          run.received > 0 ? messages.phaseWriting : messages.phaseThinking,
        )}
      </Paragraph>
    </div>
  ) : !summary ? (
    <div className="px-6 pb-4">
      <Paragraph margin="none">{intl.formatMessage(messages.ready)}</Paragraph>
    </div>
  ) : findings.length === 0 ? (
    <div className="px-6 pb-4">
      <Paragraph margin="none">
        {intl.formatMessage(messages.noProblems)}
      </Paragraph>
    </div>
  ) : (
    <>
      {localization.locales.length > 1 && (
        <div className="px-6 pb-4">
          <Paragraph intent="smallText" margin="none">
            {intl.formatMessage(messages.defaultLanguageOnly, {
              language: languageName(
                summary.defaultLocale ?? localization.defaultLocale,
              ),
              page: languagesLink(onClose),
            })}
          </Paragraph>
        </div>
      )}
      {(counts.mine > 0 || filter === 'mine') && (
        <div className="px-6 pb-4">
          <SegmentedSwitcher
            size="sm"
            aria-label="Show"
            value={filter}
            onValueChange={setFilter}
            options={[
              { value: 'all', label: intl.formatMessage(messages.filterAll) },
              {
                value: 'mine',
                label: intl.formatMessage(
                  place ? messages.filterMineHere : messages.filterMine,
                ),
              },
            ]}
          />
        </div>
      )}
      {listed.length === 0 ? (
        <div className="px-6 pb-4">
          <Paragraph margin="none">
            {intl.formatMessage(messages.nothingMineHere)}
          </Paragraph>
        </div>
      ) : (
        <ScrollArea className="min-h-0 flex-1" fade>
          <ol
            aria-label="Problems found"
            lang="en"
            className="m-0 list-none p-0"
          >
            {listed.map(renderRow)}
          </ol>
        </ScrollArea>
      )}
    </>
  );

  // The hourly limit is the service's: a review the researcher's own model
  // writes is not counted, so nothing is said of it.
  const caption = running
    ? run.provider === OWN_MODEL
      ? null
      : intl.formatMessage(messages.runningCaption, {
          current: Math.min(limit, limit - remaining + 1),
          limit,
        })
    : (blockedReason ??
      (provider === OWN_MODEL
        ? null
        : intl.formatMessage(messages.quota, { remaining, limit })));
  // While the service's models cannot be asked, the researcher's own still
  // can: the dialog opens with it as the choice.
  const offerOwnModel = !canRequest && serviceBlocked;

  // The panel stays above the button and scrolls inside when it is tall. Its
  // height stops a little short of the room there is: a popup that fills the
  // room exactly is one the positioner moves to another side of the button,
  // which a problem longer than the list before it would otherwise do.
  // It widens while a text of several lines is being edited in a rich text
  // editor, whose toolbar needs more room than the list does.
  const frame =
    'flex max-h-[min(54rem,calc(var(--available-height,100dvh)-0.5rem))] w-[min(32rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-[inherit] has-[[data-wide-editor]]:w-[min(48rem,calc(100vw-2rem))]';

  if (shown) {
    return (
      <div key={shown.id} className={frame}>
        <ReviewProblemView
          session={session}
          finding={shown}
          index={shownIndex}
          total={findings.length}
          onOpenFinding={openFinding}
          onBack={showList}
          onClose={onClose}
          announce={announce}
        />
      </div>
    );
  }

  return (
    <div key="list" className={frame}>
      <div className="flex items-start gap-4 px-6 pt-6 pb-4">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <PopoverTitle
            render={<Heading level="h2" margin="none" className="text-xl" />}
          >
            {intl.formatMessage(messages.title)}
          </PopoverTitle>
          {subline !== null && (
            <span className="text-sm text-current/70">{subline}</span>
          )}
        </div>
        <CloseButton onClick={onClose} />
      </div>
      {renderNotice()}
      {dismissRefused && (
        <div className="px-6 pb-4">
          <Alert variant="warning" className="my-0">
            <AlertDescription className="text-sm">
              <ReadOnlyRefusal ownOtherTab={messages.dismissRefused} />
            </AlertDescription>
          </Alert>
        </div>
      )}
      {body}
      {summary && !running && review.feedback !== undefined && (
        <ReviewComment
          session={session}
          draft={commentDraft}
          onDraftChange={setCommentDraft}
          announce={announce}
        />
      )}
      <div className="border-outline flex flex-col gap-3 border-t px-6 py-4">
        {running ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={session.cancel}>
                {intl.formatMessage(messages.cancelReview)}
              </Button>
            </div>
            {caption !== null && (
              <span className="text-sm text-current/70">{caption}</span>
            )}
          </>
        ) : summary ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button onClick={() => void dismiss()}>
              {intl.formatMessage(messages.dismissReview)}
            </Button>
            {counts.undecided > 0 && firstUndecided && (
              <Button
                color="primary"
                icon={<ArrowRight className="rtl:rotate-180" aria-hidden />}
                iconPosition="right"
                onClick={() => openFinding(firstUndecided.id)}
              >
                {intl.formatMessage(messages.goThrough, {
                  count: counts.undecided,
                })}
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <GuardedButton
                color="primary"
                unavailable={!canRequest}
                aria-describedby={blockedReason ? captionId : undefined}
                onClick={retry ? onRetryReview : onRequestReview}
              >
                {intl.formatMessage(
                  retry ? messages.tryAgain : messages.startReview,
                )}
              </GuardedButton>
              {offerOwnModel && (
                <Button variant="link" onClick={onUseOwnModel}>
                  {intl.formatMessage(messages.ownModelInstead)}
                </Button>
              )}
            </div>
            {caption !== null && (
              <span id={captionId} className="text-sm text-current/70">
                {caption}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default ReviewPopoverContent;
