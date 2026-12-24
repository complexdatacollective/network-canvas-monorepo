'use client';

import { LogOut, Menu } from 'lucide-react';
import { usePathname } from 'next/navigation';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@codaco/fresco-ui/Popover';
import { cx } from '@codaco/fresco-ui/utils/cva';
import GuardedLink from '~/components/navigation/GuardedLink';
import { signOutMessage } from '~/components/navigation/signOutMessage';
import { useSignOut } from '~/components/navigation/useSignOut';
import FrescoLocaleSwitcher from '~/i18n/FrescoLocaleSwitcher';

import {
  currentAt,
  mainPlaces,
  settingsPlace,
  type TopBarPlace,
} from './topBarPlaces';

const messages = defineMessages({
  menu: {
    id: 'fresco.TopBarMenu.menu',
    defaultMessage: 'Menu',
    description:
      'Button in the navigation bar of the dashboard on small screens. It opens the links to the pages of Fresco, the settings, the language and the button to sign out. It is also the accessible name of what it opens.',
  },
});

const itemClass =
  'focusable font-heading hover:bg-surface-1 hover:text-surface-1-contrast flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-sm px-4 py-2 text-start [&>svg]:size-5 [&>svg]:shrink-0';

/** What the top bar contains, behind one button, for a narrow screen. */
export default function TopBarMenu({
  triggerClassName,
  open,
  onOpenChange,
}: Readonly<{
  triggerClassName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}>) {
  const intl = useAppIntl();
  const pathname = usePathname();
  const signOut = useSignOut();
  const close = () => onOpenChange(false);

  const linkTo = (place: TopBarPlace) => {
    const current = currentAt(place, pathname);
    const Icon = place.icon;
    return (
      <li key={place.href}>
        <GuardedLink
          href={place.href}
          aria-current={current}
          className={cx(itemClass, current && 'bg-primary/10 font-bold')}
          onClick={close}
        >
          <Icon aria-hidden />
          {intl.formatMessage(place.label)}
        </GuardedLink>
      </li>
    );
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger className={triggerClassName}>
        <Menu aria-hidden className="size-5" />
        {intl.formatMessage(messages.menu)}
      </PopoverTrigger>
      <PopoverContent
        aria-label={intl.formatMessage(messages.menu)}
        align="end"
        spacing="none"
        className="w-64 max-w-[calc(100vw-1rem)] p-2"
      >
        <ul className="flex flex-col gap-1">{mainPlaces.map(linkTo)}</ul>
        <ul className="border-outline mt-2 flex flex-col gap-1 border-t pt-2">
          {linkTo(settingsPlace)}
          <li>
            <FrescoLocaleSwitcher
              display="label"
              renderTrigger={
                // Named by the switcher, which sets the language on it at runtime.
                // oxlint-disable-next-line jsx-a11y/control-has-associated-label
                <button
                  type="button"
                  className={cx(itemClass, '[&>svg:last-child]:ms-auto')}
                />
              }
            />
          </li>
          <li>
            <button
              type="button"
              className={itemClass}
              onClick={() => {
                close();
                void signOut();
              }}
            >
              <LogOut aria-hidden />
              {intl.formatMessage(signOutMessage)}
            </button>
          </li>
        </ul>
      </PopoverContent>
    </Popover>
  );
}
