import { Check, Copy } from 'lucide-react';
import { type ComponentProps, useEffect, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import { ensureError } from '@codaco/shared-consts';

const messages = defineMessages({
  copied: {
    id: 'protocolBuilder.copyButton.copied',
    defaultMessage: 'Copied!',
    description:
      'Label of a button that copies something, such as technical details or an API key, for the two seconds after it has been copied to the clipboard.',
  },
  couldNotCopy: {
    id: 'protocolBuilder.copyButton.couldNotCopy',
    defaultMessage: 'Could not copy',
    description:
      'Label of a button that copies something, such as technical details or an API key, for the two seconds after the browser refused to copy it to the clipboard.',
  },
});

type CopyButtonProps = {
  value: string;
  /** What the button copies: “Copy error”. */
  label: string;
  /** Told why, when the browser refuses to copy. */
  onCopyError: (error: Error) => void;
} & Pick<ComponentProps<typeof Button>, 'size' | 'variant' | 'color'>;

/** Copies `value`, and says for two seconds whether it was copied. */
export default function CopyButton({
  value,
  label,
  onCopyError,
  ...buttonProps
}: CopyButtonProps) {
  const intl = useAppIntl();
  const [result, setResult] = useState<'copied' | 'failed' | null>(null);

  useEffect(() => {
    if (result === null) return undefined;
    const timer = setTimeout(() => setResult(null), 2000);
    return () => clearTimeout(timer);
  }, [result]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setResult('copied');
    } catch (error) {
      setResult('failed');
      onCopyError(ensureError(error));
    }
  };

  const outcome =
    result === null
      ? null
      : intl.formatMessage(
          result === 'copied' ? messages.copied : messages.couldNotCopy,
        );

  return (
    <>
      <Button
        {...buttonProps}
        icon={
          result === 'copied' ? (
            <Check aria-hidden="true" />
          ) : (
            <Copy aria-hidden="true" />
          )
        }
        onClick={() => void copy()}
      >
        {outcome ?? label}
      </Button>
      <span aria-live="polite" className="sr-only">
        {outcome}
      </span>
    </>
  );
}
