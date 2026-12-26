'use client';

import { Collapsible } from '@base-ui/react/collapsible';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';

import FollowerNote from '../_together/FollowerNote';
import AllProtocolsLink from './AllProtocolsLink';
import { useProtocol } from './ProtocolContext';
import ProtocolMenu, { type ProtocolMenuProps } from './ProtocolMenu';

const messages = defineMessages({
  collapse: {
    id: 'fresco.ProtocolSidebar.collapse',
    defaultMessage: 'Collapse menu',
    description:
      'Button at the bottom of the menu beside a protocol. It makes the menu narrow, so that only its icons are visible.',
  },
  expand: {
    id: 'fresco.ProtocolSidebar.expand',
    defaultMessage: 'Expand menu',
    description:
      'Button at the bottom of the narrow menu beside a protocol. It makes the menu wide again, so that its text is visible.',
  },
});

/**
 * The menu beside the page. Collapsed, it is a column of icons that still leads
 * to every section. Its width is `--menu`, which the workspace sets.
 */
export default function ProtocolSidebar({
  isOpen,
  onOpenChange,
  ...menu
}: Pick<ProtocolMenuProps, 'sectionsWithIssues'> &
  Readonly<{
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
  }>) {
  const intl = useAppIntl();
  const { summary } = useProtocol();
  const label = intl.formatMessage(
    isOpen ? messages.collapse : messages.expand,
  );
  const ToggleIcon = isOpen ? PanelLeftClose : PanelLeftOpen;

  return (
    <Collapsible.Root
      open={isOpen}
      onOpenChange={onOpenChange}
      render={<aside />}
      id="protocol-menu"
      tabIndex={-1}
      aria-label={summary.name}
      className="max-tablet-landscape:hidden border-text/15 bg-surface text-text flex w-(--menu) shrink-0 flex-col overflow-clip border-e transition-[width] duration-200 focus:outline-none motion-reduce:transition-none print:hidden"
    >
      <div className="flex h-16 shrink-0 items-center px-3 [@media(max-height:800px)]:h-13">
        <AllProtocolsLink iconOnly={!isOpen} />
      </div>
      <ProtocolMenu {...menu} layout={isOpen ? 'sidebar' : 'icons'} />
      {/* The icons leave no room for the note, but a screen reader still says who
          is editing. */}
      {!isOpen && (
        <div className="sr-only">
          <FollowerNote />
        </div>
      )}
      <div className="border-text/15 shrink-0 border-t p-2">
        <Tooltip disabled={isOpen}>
          <TooltipTrigger
            render={
              <Collapsible.Trigger className="focusable font-heading hover:bg-text/5 flex w-full cursor-pointer items-center gap-3 overflow-clip rounded-sm px-3 py-2 text-start text-sm font-bold focus-visible:-outline-offset-2 [@media(max-height:800px)]:py-1.5" />
            }
          >
            <ToggleIcon
              aria-hidden
              className="size-5 shrink-0 rtl:-scale-x-100"
            />
            <span className={isOpen ? 'min-w-32 flex-1' : 'sr-only'}>
              {label}
            </span>
          </TooltipTrigger>
          <TooltipContent side="inline-end">{label}</TooltipContent>
        </Tooltip>
      </div>
    </Collapsible.Root>
  );
}
