import { useMemo } from 'react';
import { shallowEqual } from 'react-redux';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  OWN_MODEL,
  type OwnModelSettings,
  type ReviewWriter,
} from '@codaco/protocol-builder-core/review/ownModel';
import { REVIEW_LIMITS } from '@codaco/protocol-review-worker/contract';
import { useAppSelector } from '~/ducks/hooks';
import {
  getProtocolReviewQuota,
  getProtocolReviewRun,
  getProtocolReviewStartBlock,
  type ReviewProviderChoice,
  reviewProviderChoices,
  reviewTargetFor,
} from '~/ducks/modules/protocolReview';

import { formatWhen } from './reviewText';
import { useNowUntil, useOnline } from './useReviewClock';

const messages = defineMessages({
  offline: {
    id: 'architect.protocolReview.availability.offline',
    defaultMessage: 'Offline',
    description:
      'Why a review cannot be started: there is no internet connection.',
  },
  nextReviewAt: {
    id: 'architect.protocolReview.availability.nextReviewAt',
    defaultMessage: 'Next review {when}',
    description:
      'Why a review cannot be started: the hourly limit is used up. {when} is a time such as "today at 15:32".',
  },
  availableAgainAt: {
    id: 'architect.protocolReview.availability.availableAgainAt',
    defaultMessage: 'Available again {when}',
    description:
      'Why a review cannot be started: the budget of every provider that could write the review is spent, for the day or the month. {when} is the moment the first of them starts again, such as "tomorrow at 01:00" or "1 Dec 2026 at 01:00".',
  },
});

export type ReviewAvailability = {
  /** The time this was worked out for; moves on when a limit lifts. */
  now: number;
  online: boolean;
  limit: number;
  remaining: number;
  /** Every provider, and whether a review can be asked of it now. */
  providers: ReviewProviderChoice[];
  /** Who a review started now would be asked of. */
  provider: ReviewWriter;
  /** The researcher's own model endpoint, when this browser keeps one. */
  ownModel: OwnModelSettings | null;
  /** When the hourly limit lifts, while it is reached; otherwise null. */
  hourlyResetsAt: number | null;
  /**
   * Whether a review can be asked for now: the dialog that starts one may
   * open. Study details still to give do not stand in the way, since that
   * dialog is where they are given.
   */
  canRequest: boolean;
  /** Why not, in words, when there is something to tell the researcher. */
  reason: string | null;
  /**
   * Whether the service is what stands in the way: offline, at the hourly
   * limit, or with every provider's budget spent. The researcher's own model
   * can still write a review then.
   */
  serviceBlocked: boolean;
};

/**
 * Whether a review can be asked for, who would write it, and why not: the
 * engine's start block and being offline. Moves on by itself when a limit
 * lifts or a provider's budget starts again.
 */
export const useReviewAvailability = (): ReviewAvailability => {
  const intl = useAppIntl();
  const online = useOnline();
  const run = useAppSelector(getProtocolReviewRun);
  const storedQuota = useAppSelector((state) => state.protocolReview.quota);
  const spent = useAppSelector((state) => state.protocolReview.spent);
  const chosen = useAppSelector((state) => state.protocolReview.provider);
  const ownModel = useAppSelector((state) => state.protocolReview.ownModel);
  const retryAt =
    run.status === 'failed' &&
    run.provider !== OWN_MODEL &&
    run.retryAt !== null
      ? Date.parse(run.retryAt)
      : null;
  const now = useNowUntil([
    storedQuota ? Date.parse(storedQuota.resetsAt) : null,
    retryAt,
    ...Object.values(spent).map((provider) =>
      provider.retryAt === null ? null : Date.parse(provider.retryAt),
    ),
  ]);
  const providers = useMemo(
    () => reviewProviderChoices({ spent, run }, now),
    [spent, run, now],
  );
  const quota = useAppSelector(
    (state) => getProtocolReviewQuota(state, now),
    shallowEqual,
  );
  const block = useAppSelector(
    (state) => getProtocolReviewStartBlock(state, now),
    shallowEqual,
  );

  const limit = quota?.limit ?? REVIEW_LIMITS.perInstallationPerHour;
  const remaining = quota?.remaining ?? limit;
  const hourlyResetsAt =
    block?.code === 'hourly_limit'
      ? Date.parse(block.resetsAt)
      : run.status === 'failed' && run.code === 'hourly_limit'
        ? (retryAt ?? (quota ? Date.parse(quota.resetsAt) : null))
        : null;
  // Every provider's budget is spent: the first to start again is when a
  // review can.
  const budgetStartsAt =
    block?.code === 'budget_spent'
      ? providers.reduce<number | null>(
          (soonest, { retryAt: startsAt }) =>
            startsAt !== null && (soonest === null || startsAt < soonest)
              ? startsAt
              : soonest,
          null,
        )
      : null;

  const { provider } = reviewTargetFor(chosen, providers, ownModel);
  // The researcher's own model is not the service's to limit, and may be on
  // this computer: neither a limit nor being offline stands in its way.
  const own = provider === OWN_MODEL;

  let reason: string | null = null;
  if (own) {
    reason = null;
  } else if (!online) {
    reason = intl.formatMessage(messages.offline);
  } else if (block?.code === 'hourly_limit') {
    reason = intl.formatMessage(messages.nextReviewAt, {
      when: formatWhen(intl, Date.parse(block.resetsAt), now),
    });
  } else if (budgetStartsAt !== null) {
    reason = intl.formatMessage(messages.availableAgainAt, {
      when: formatWhen(intl, budgetStartsAt, now),
    });
  }

  return {
    now,
    online,
    limit,
    remaining,
    providers,
    provider,
    ownModel,
    hourlyResetsAt,
    canRequest:
      (online || own) &&
      (block === null || block.code === 'missing_study_context'),
    reason,
    serviceBlocked:
      !own &&
      (!online ||
        block?.code === 'hourly_limit' ||
        block?.code === 'budget_spent'),
  };
};
