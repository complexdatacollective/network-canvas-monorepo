import { safeUpdateTag } from '~/lib/cache';

/** Refreshes everything that shows which versions a protocol has. */
export function updateCachedVersions() {
  safeUpdateTag('getProtocols');
  safeUpdateTag('getInterviews');
  safeUpdateTag('summaryStatistics');
  safeUpdateTag('activityFeed');
}
