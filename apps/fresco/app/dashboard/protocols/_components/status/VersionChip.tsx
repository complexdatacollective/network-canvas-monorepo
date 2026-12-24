'use client';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';

const messages = defineMessages({
  short: {
    id: 'fresco.VersionChip.short',
    defaultMessage: 'v{version, number}',
    description:
      'Short form of the number of a published version of a protocol, such as “v3”, in a small badge. The accessible name of the badge says “Version 3”.',
  },
  name: {
    id: 'fresco.VersionChip.name',
    defaultMessage: 'Version {version, number}',
    description:
      'Accessible name of the small badge that shows the number of a published version of a protocol in a short form, such as “v3”.',
  },
});

/** The number of a published version, where there is no room for the word. */
export default function VersionChip({
  version,
  neutral = false,
}: Readonly<{
  version: number;
  /** For a version that is not the live one. */
  neutral?: boolean;
}>) {
  const intl = useAppIntl();
  return (
    <Badge
      role="img"
      aria-label={intl.formatMessage(messages.name, { version })}
      tone={neutral ? 'neutral' : 'success'}
      appearance="outline"
    >
      {intl.formatMessage(messages.short, { version })}
    </Badge>
  );
}
