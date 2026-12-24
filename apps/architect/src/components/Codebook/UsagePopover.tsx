import { type ReactNode, useRef, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@codaco/fresco-ui/Popover';
import Heading from '@codaco/fresco-ui/typography/Heading';

const messages = defineMessages({
  usedIn: {
    id: 'architect.codebook.entityType.usedIn',
    defaultMessage: 'Used in',
    description:
      'Heading of the small window on the Codebook page of Architect that lists the stages and other places that use the participant’s attributes, a node type, an edge type or a layout. It opens from the words “used in 3 stages” in the heading of that section. Read by the researcher who designs the protocol.',
  },
});

/**
 * How much of the protocol uses a section, in words that open the list of what
 * does: on hover, and on a press or from the keyboard, because the list has
 * links in it.
 */
export const UsagePopover = ({
  label,
  children,
}: Readonly<{
  label: string;
  /** The list. `close` is for a link to another place on the page. */
  children: (close: () => void) => ReactNode;
}>) => {
  const intl = useAppIntl();
  const [open, setOpen] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen, { reason }) => {
        // The pointer leaving does not take the list away from the keyboard.
        if (
          !nextOpen &&
          reason === 'trigger-hover' &&
          content.current?.contains(document.activeElement)
        ) {
          return;
        }
        setOpen(nextOpen);
      }}
    >
      <PopoverTrigger
        openOnHover
        delay={150}
        className="focusable cursor-pointer rounded-sm text-start underline decoration-dashed decoration-2 underline-offset-3"
      >
        {label}
      </PopoverTrigger>
      <PopoverContent
        ref={content}
        align="start"
        className="max-h-(--available-height) w-max max-w-[min(var(--available-width),var(--container-md))] overflow-y-auto text-sm"
      >
        <PopoverTitle
          render={
            <Heading level="h3" margin="none" className="mb-3! text-base" />
          }
        >
          {intl.formatMessage(messages.usedIn)}
        </PopoverTitle>
        {children(() => setOpen(false))}
      </PopoverContent>
    </Popover>
  );
};
