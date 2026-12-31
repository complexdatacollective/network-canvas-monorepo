import { expect, it } from 'vitest';

import {
  expectNoLocation,
  goTo,
  INTERVIEW,
  recordRequests,
  requestWith,
} from './recordPostHogRequests';

it('protects a batch with events from the dashboard and an interview', async () => {
  recordRequests();
  goTo('/dashboard');
  const { captureClientEvent, startPostHog } =
    await import('../posthog-client');
  await startPostHog();
  captureClientEvent('OnDashboard');
  const alone = await requestWith('OnDashboard');
  expect(alone.isMarked).toBe(true);
  const onDashboard = alone.events.find(({ event }) => event === 'OnDashboard');
  expect(onDashboard?.properties).toHaveProperty(
    '$timezone',
    'America/Chicago',
  );

  captureClientEvent('BeforeInterview');
  await Promise.resolve();
  goTo(INTERVIEW);
  captureClientEvent('InInterview');
  const batch = await requestWith('InInterview');
  // The time zone shows that this event was captured on the dashboard.
  expect(
    batch.events.find(({ event }) => event === 'BeforeInterview')?.properties,
  ).toHaveProperty('$timezone', 'America/Chicago');
  expect(batch.isMarked).toBe(false);
  expectNoLocation(
    batch.events.find(({ event }) => event === 'InInterview')?.properties,
  );
}, 25_000);
