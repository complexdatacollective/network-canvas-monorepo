'use client';

import { ArrowLeft } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import GuardedLink from '~/components/navigation/GuardedLink';

const messages = defineMessages({
  allProtocols: {
    id: 'fresco.AllProtocolsLink.allProtocols',
    defaultMessage: 'All protocols',
    description:
      'Link with an arrow that points back, at the top of the menu of a protocol. It leaves the protocol and leads to the list of all protocols. On a narrow screen there is room for only about ten characters in a line, on two lines.',
  },
});

/** The way out of a protocol. */
export default function AllProtocolsLink({
  className,
  onSurface = false,
}: Readonly<{
  className?: string;
  /** On the surface of the menu itself, where a white button is not visible. */
  onSurface?: boolean;
}>) {
  const intl = useAppIntl();
  return (
    <Button
      asChild
      size="sm"
      variant={onSurface ? 'default' : 'default-inverted'}
      color={onSurface ? 'default' : 'primary'}
      icon={<ArrowLeft aria-hidden className="rtl:-scale-x-100" />}
      className={className}
    >
      <GuardedLink href="/dashboard/protocols">
        {intl.formatMessage(messages.allProtocols)}
      </GuardedLink>
    </Button>
  );
}
