import { expect, it } from 'vitest';

import {
  expectNoLocation,
  goTo,
  INTERVIEW,
  recordRequests,
  requestWith,
} from './recordPostHogRequests';

it('protects a report that was queued on an interview page', async () => {
  recordRequests();
  goTo(INTERVIEW);
  const { captureClientEvent, startPostHog } =
    await import('../posthog-client');
  captureClientEvent('QueuedInInterview');
  goTo('/dashboard');
  await startPostHog();

  const { isMarked, events } = await requestWith('QueuedInInterview');
  expect(isMarked).toBe(false);
  for (const { properties } of events) expectNoLocation(properties);
}, 15_000);
