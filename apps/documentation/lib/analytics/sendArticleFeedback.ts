import {
  buildAppSuperProperties,
  sendAnonymousPostHogEvent,
} from '@codaco/shared-consts';

import { DOCUMENTATION_APP } from './appIdentity';
import { isProductionHost } from './isProductionHost';

const send = sendAnonymousPostHogEvent(
  buildAppSuperProperties(DOCUMENTATION_APP),
);

/**
 * Sends a reader's answer straight to the relay as an anonymous event, not
 * through posthog-js, so it carries no visitor identity and cannot be linked
 * to the reader's browsing or session recording. Rejects unless the relay
 * accepts it. Off the production site it sends nothing.
 */
export async function sendArticleFeedback(properties: Record<string, unknown>) {
  if (!isProductionHost(window.location.hostname)) return;
  await send('survey sent', properties);
}
