import {
  type AnonymousFeedback,
  postAnonymousFeedback,
} from '@codaco/shared-consts';

/**
 * Posts feedback the user wrote anonymously on the community forum. Rejects
 * if it is not posted, as it will be while the device is offline.
 */
export async function sendFeedback(feedback: AnonymousFeedback) {
  // Builds under test post nothing to the forum.
  if (import.meta.env.VITE_DISABLE_ANALYTICS === 'true') return;
  await postAnonymousFeedback(feedback);
}
