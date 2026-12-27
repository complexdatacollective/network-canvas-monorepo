import { commonMessages } from '@codaco/app-i18n/common';
import { formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import { useInterfaceLanguage } from '@codaco/fresco-ui/interfaceLanguage';

import type { ResourceGatewayFailure } from '../types.ts';

export type ResourceFailureNoticeProps = Readonly<{
  failure: ResourceGatewayFailure;
  /** Repeats the identical call. Offered only for a retryable failure. */
  onRetry?: () => void;
  /**
   * Accessible name of the retry control. Several surfaces of one picker can
   * be failing at once — the library it is browsing, the resource it holds —
   * so each says what it would retry. Left unset it is the generic verb.
   */
  retryLabel?: string;
  busy?: boolean;
  /** `none` where the container already spaces its children with a gap. */
  margin?: 'default' | 'none';
}>;

/**
 * What went wrong, in the host's own researcher-facing words.
 *
 * The message is rendered verbatim and nothing else about the failure is:
 * the contract promises a message that names the researcher's situation rather
 * than a bucket, a database, or an HTTP status, and an editor that
 * embellished it would be inventing detail it does not have.
 *
 * "Verbatim" means "in the reader's own language" for the refusals this
 * package produces: they cross the contract's string-only `message` as an
 * encoded descriptor, and are decoded here. A host's plain-string failure —
 * which the contract still allows, and which a host has already localized
 * itself — does not decode, so it falls through unchanged.
 */
export default function ResourceFailureNotice({
  failure,
  onRetry,
  retryLabel,
  busy = false,
  margin = 'default',
}: ResourceFailureNoticeProps) {
  const intl = useAppIntl();
  // The interface's words, wherever the notice is drawn: a file that cannot
  // be shown says so in the text of a page being written in another language.
  const interfaceLanguage = useInterfaceLanguage();
  const canRetry = failure.retryable && onRetry !== undefined;
  const message = formatMessageError(failure.message, intl) ?? failure.message;

  return (
    <Alert
      {...interfaceLanguage}
      variant="destructive"
      className={margin === 'none' ? 'my-0' : 'my-2'}
    >
      <div className="flex flex-wrap items-center gap-3">
        <AlertDescription>{message}</AlertDescription>
        {canRetry && (
          <Button
            type="button"
            size="sm"
            color="destructive"
            disabled={busy}
            onClick={onRetry}
          >
            {retryLabel ?? intl.formatMessage(commonMessages.retry)}
          </Button>
        )}
      </div>
    </Alert>
  );
}
