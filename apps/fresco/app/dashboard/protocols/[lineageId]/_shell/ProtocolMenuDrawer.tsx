'use client';

import { ChevronDown } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Pattern } from '@codaco/art';
import NavDrawer from '@codaco/fresco-ui/navigation/NavDrawer';

import FollowerNote from '../_together/FollowerNote';
import { useProtocol } from './ProtocolContext';
import ProtocolMenu, { type ProtocolMenuProps } from './ProtocolMenu';
import SaveStatus from './SaveStatus';
import { placeOf } from './sections';
import { useSourceName } from './useSourceName';

const messages = defineMessages({
  open: {
    id: 'fresco.ProtocolMenuDrawer.open',
    defaultMessage: 'Open the menu of {name}',
    description:
      'Accessible name of the button that opens the menu of a protocol on a narrow screen. name is the name of the protocol.',
  },
  close: {
    id: 'fresco.ProtocolMenuDrawer.close',
    defaultMessage: 'Close the protocol menu',
    description:
      'Accessible name of the button that closes the menu of a protocol on a narrow screen.',
  },
  readOnly: {
    id: 'fresco.ProtocolMenuDrawer.readOnly',
    defaultMessage: '{source}, read only',
    description:
      'Shown on a narrow screen below the name of a protocol. source is the published version that is shown, for example “Version 2”.',
  },
});

/** On a narrow screen: a bar with the name, which opens the menu as a drawer. */
export default function ProtocolMenuDrawer({
  issues,
  ...props
}: ProtocolMenuProps) {
  const intl = useAppIntl();
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const { summary, source, readOnly } = useProtocol();
  const nameOf = useSourceName();
  const sourceName = nameOf(source);
  const { isStageOpen } = placeOf(pathname);

  return (
    <>
      <div
        data-protocol-bar
        className="tablet-landscape:hidden tablet-portrait:px-6 sticky top-(--top-bar-height) z-40 flex items-stretch gap-2 px-4 pt-2 print:hidden"
      >
        <div className="bg-surface text-text flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-sm shadow-md">
          <button
            type="button"
            id="protocol-menu"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label={intl.formatMessage(messages.open, {
              name: summary.name,
            })}
            onClick={() => setOpen(true)}
            className="focusable flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-sm py-1.5 ps-1.5 pe-2.5 text-start"
          >
            <span className="relative size-8 shrink-0 overflow-clip rounded-xs">
              <Pattern
                seed={summary.name}
                className="absolute inset-0 size-full"
              />
            </span>
            <span className="min-w-0 flex-1">
              <span className="font-heading line-clamp-2 text-sm leading-tight font-extrabold wrap-anywhere">
                <bdi>{summary.name}</bdi>
              </span>
              <span className="block text-xs leading-tight">
                {readOnly
                  ? intl.formatMessage(messages.readOnly, {
                      source: sourceName,
                    })
                  : sourceName}
              </span>
            </span>
            <ChevronDown aria-hidden className="size-5 shrink-0" />
          </button>
          <div className="max-w-1/3 shrink-0 pe-3 empty:hidden">
            <SaveStatus isStageOpen={isStageOpen} />
          </div>
        </div>
        {issues}
        <NavDrawer
          open={open}
          onOpenChange={setOpen}
          location={pathname}
          label={summary.name}
          closeLabel={intl.formatMessage(messages.close)}
        >
          <div className="flex min-h-full flex-col">
            <ProtocolMenu {...props} issues={null} drawer />
          </div>
        </NavDrawer>
      </div>
      <div className="tablet-landscape:hidden tablet-portrait:px-6 px-4 print:hidden">
        <FollowerNote />
      </div>
    </>
  );
}
