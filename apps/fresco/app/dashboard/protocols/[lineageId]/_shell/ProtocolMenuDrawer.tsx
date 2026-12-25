'use client';

import { ChevronDown } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Pattern } from '@codaco/art';
import NavDrawer from '@codaco/fresco-ui/navigation/NavDrawer';

import FollowerNote from '../_together/FollowerNote';
import AllProtocolsLink from './AllProtocolsLink';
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
        className="tablet-landscape:hidden tablet-portrait:px-6 bg-background sticky top-(--top-bar-height) z-40 flex items-stretch gap-2 px-2 py-2 print:hidden"
      >
        <AllProtocolsLink className="phone-landscape:max-w-none phone-landscape:gap-2 phone-landscape:px-4 phone-landscape:text-sm h-auto max-w-24 shrink-0 gap-1.5 rounded-sm px-2 text-start text-xs leading-tight tracking-normal whitespace-normal shadow-md" />
        <div className="group/bar bg-surface text-text max-phone-landscape:flex-col max-phone-landscape:items-stretch max-phone-landscape:justify-center flex min-h-12 min-w-0 flex-1 items-center rounded-sm shadow-md">
          <button
            type="button"
            id="protocol-menu"
            // The walkthrough points here at the Preview button, which is in
            // the closed menu.
            data-walkthrough-control="preview"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label={intl.formatMessage(messages.open, {
              name: summary.name,
            })}
            onClick={() => setOpen(true)}
            className="focusable phone-landscape:flex-1 phone-landscape:py-1.5 phone-landscape:ps-1.5 max-phone-landscape:group-has-[[data-save-status]>*]/bar:pb-6 flex min-h-12 min-w-0 cursor-pointer items-center gap-2 rounded-sm py-1 ps-3 pe-2 text-start"
          >
            <span className="phone-landscape:block relative hidden size-8 shrink-0 overflow-clip rounded-xs">
              <Pattern
                seed={summary.name}
                className="absolute inset-0 size-full"
              />
            </span>
            <span className="min-w-0 flex-1">
              <span className="font-heading phone-landscape:line-clamp-2 line-clamp-1 text-sm leading-tight font-extrabold wrap-anywhere">
                <bdi>{summary.name}</bdi>
              </span>
              <span className="max-phone-landscape:group-has-[[data-save-status]>*]/bar:hidden block truncate text-xs leading-tight">
                {readOnly
                  ? intl.formatMessage(messages.readOnly, {
                      source: sourceName,
                    })
                  : sourceName}
              </span>
            </span>
            <ChevronDown aria-hidden className="size-5 shrink-0" />
          </button>
          {/* On a phone it is the second line of the button. */}
          <div
            data-save-status
            className="phone-landscape:max-w-1/3 max-phone-landscape:pointer-events-none max-phone-landscape:-mt-6 max-phone-landscape:ps-3 max-phone-landscape:pb-1 max-phone-landscape:[&>p]:text-xs shrink-0 pe-3 empty:hidden [&_button]:pointer-events-auto"
          >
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
      <div className="tablet-landscape:hidden tablet-portrait:px-6 px-3 print:hidden">
        <FollowerNote />
      </div>
    </>
  );
}
