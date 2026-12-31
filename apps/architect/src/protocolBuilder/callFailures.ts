import { createCallFailureReporter } from '@codaco/protocol-builder-core/host/callFailures';
import { posthog } from '~/analytics';

/** Told about every change or read of the open protocol that fails unexpectedly. */
export const { report: reportCallFailure } = createCallFailureReporter({
  capture: (event, failure) => posthog.capture(event, failure),
});
