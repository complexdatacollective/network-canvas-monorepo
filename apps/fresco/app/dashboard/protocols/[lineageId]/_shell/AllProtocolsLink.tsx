'use client';

import { ArrowLeft } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import { cx } from '@codaco/fresco-ui/utils/cva';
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
  iconOnly = false,
}: Readonly<{
  className?: string;
  /** On the surface of the menu itself, where a white button is not visible. */
  onSurface?: boolean;
  /** In the collapsed menu, where only the arrow has room. */
  iconOnly?: boolean;
}>) {
  const intl = useAppIntl();
  const name = intl.formatMessage(messages.allProtocols);
  return (
    <Tooltip disabled={!iconOnly}>
      <TooltipTrigger
        render={
          <Button
            asChild
            size="sm"
            variant={onSurface ? 'default' : 'default-inverted'}
            color={onSurface ? 'default' : 'primary'}
            icon={<ArrowLeft aria-hidden className="rtl:-scale-x-100" />}
            className={cx(
              className,
              iconOnly && '-mx-0.5 size-10 shrink-0 px-0',
            )}
          >
            <GuardedLink href="/dashboard/protocols">
              <span className={iconOnly ? 'sr-only' : undefined}>{name}</span>
            </GuardedLink>
          </Button>
        }
      />
      <TooltipContent side="inline-end">{name}</TooltipContent>
    </Tooltip>
  );
}
