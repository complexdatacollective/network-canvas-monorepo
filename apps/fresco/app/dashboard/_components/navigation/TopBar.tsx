'use client';

import { LogOut } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { type ReactNode, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Spinner from '@codaco/fresco-ui/Spinner';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import { cx } from '@codaco/fresco-ui/utils/cva';
import GuardedLink from '~/components/navigation/GuardedLink';
import { signOutMessage } from '~/components/navigation/signOutMessage';
import { useSignOut } from '~/components/navigation/useSignOut';
import { useFrescoLocale } from '~/i18n/FrescoI18nProvider';
import FrescoLocaleSwitcher from '~/i18n/FrescoLocaleSwitcher';
import { frescoLocales } from '~/i18n/locales';

import SkipLink from './SkipLink';
import TopBarMenu from './TopBarMenu';
import { currentAt, mainPlaces, settingsPlace } from './topBarPlaces';
import { useFittingStep } from './useFittingStep';

const messages = defineMessages({
  brand: {
    id: 'fresco.navigation.brand',
    defaultMessage: 'Fresco',
    description: 'Product name. Keep Fresco unchanged in all languages.',
  },
  skipToContent: {
    id: 'fresco.TopBar.skipToContent',
    defaultMessage: 'Skip to the content',
    description:
      'Link at the start of every dashboard page, visible only while it has keyboard focus. It moves focus past the navigation bar to the content of the page.',
  },
  skipToProtocolMenu: {
    id: 'fresco.TopBar.skipToProtocolMenu',
    defaultMessage: 'Skip to the protocol menu',
    description:
      'Link at the start of every page of one protocol, visible only while it has keyboard focus. It moves focus past the navigation bar to the menu of the protocol.',
  },
  language: {
    id: 'fresco.TopBar.language',
    defaultMessage: 'Language: {language}',
    description:
      'Tooltip of the globe button in the navigation bar when there is no room for the name of the language. {language} is the current interface language, in its own words, such as Español.',
  },
});

const itemClass =
  'focusable font-heading flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-full text-sm font-bold whitespace-nowrap transition-colors [&>svg]:shrink-0';
const currentClass =
  'bg-primary-contrast text-primary [--focus-color:var(--primary-contrast)]';
const otherClass = 'hover:bg-primary-contrast/15';

type EndItemProps = Readonly<{
  /** What the item is called, for when there is no room to show it. */
  tip: string;
  iconOnly: boolean;
  children: ReactNode;
}>;

const EndItem = ({ tip, iconOnly, children }: EndItemProps) => (
  <Tooltip disabled={!iconOnly}>
    {children}
    <TooltipContent side="bottom">{tip}</TooltipContent>
  </Tooltip>
);

/** The navigation of Fresco. It is the same on every page of the dashboard. */
export default function TopBar() {
  const intl = useAppIntl();
  const pathname = usePathname();
  const signOut = useSignOut();
  const { locale } = useFrescoLocale();
  const [menuOpen, setMenuOpen] = useState(false);

  const settings = intl.formatMessage(settingsPlace.label);
  const signOutLabel = intl.formatMessage(signOutMessage);
  const language =
    frescoLocales.find((entry) => entry.locale === locale)?.label ?? locale;
  const labels = mainPlaces.map(({ label }) => intl.formatMessage(label));

  // First the items at the end lose their labels, then the places their icons.
  // At last the menu replaces them all.
  const menuStep = 3;
  const [ref, step] = useFittingStep<HTMLDivElement>(
    menuStep,
    [...labels, settings, language, signOutLabel, menuOpen].join('\n'),
  );
  // An open menu stays, although a change of its language can make the bar fit.
  const asMenu = step === menuStep || menuOpen;
  const iconOnly = step > 0;
  const endItemClass = cx(itemClass, iconOnly ? 'w-9 justify-center' : 'px-3');
  const settingsCurrent = currentAt(settingsPlace, pathname);
  const SettingsIcon = settingsPlace.icon;

  return (
    <header className="bg-background/90 tablet-portrait:px-4 sticky top-0 z-50 h-(--top-bar-height) shrink-0 px-2 pt-2 backdrop-blur-sm print:hidden">
      <SkipLink targetId="main-content">
        {intl.formatMessage(messages.skipToContent)}
      </SkipLink>
      {/* The router keeps pages that were left, hidden by an inline `display: none`. */}
      <SkipLink
        targetId="protocol-menu"
        className="hidden [body:has(#protocol-menu:not([style*='display:_none']_*,[style*='display:_none']))_&]:block"
      >
        {intl.formatMessage(messages.skipToProtocolMenu)}
      </SkipLink>
      <nav
        aria-label={intl.formatMessage(messages.brand)}
        className="bg-primary text-primary-contrast flex h-12 items-center gap-4 rounded-full ps-4 pe-2 shadow-md"
      >
        <GuardedLink
          href="/dashboard"
          className="focusable font-heading flex h-9 shrink-0 items-center gap-2 rounded-full pe-2 text-lg font-extrabold"
        >
          <Spinner size="xs" animationMode="hover" />
          {intl.formatMessage(messages.brand)}
        </GuardedLink>

        <div ref={ref} className="flex min-w-0 flex-1 items-center">
          {!asMenu && (
            <div className="tablet-portrait:flex hidden flex-1 items-center gap-1">
              {mainPlaces.map((place, index) => {
                const current = currentAt(place, pathname);
                const Icon = place.icon;
                return (
                  <GuardedLink
                    key={place.href}
                    href={place.href}
                    aria-current={current}
                    className={cx(
                      itemClass,
                      'px-3.5',
                      current ? currentClass : otherClass,
                    )}
                  >
                    {step < 2 && <Icon aria-hidden className="size-4.5" />}
                    {labels[index]}
                  </GuardedLink>
                );
              })}
              <div className="ms-auto flex shrink-0 items-center gap-0.5 ps-2">
                <EndItem tip={settings} iconOnly={iconOnly}>
                  <TooltipTrigger
                    render={
                      <GuardedLink
                        href={settingsPlace.href}
                        aria-label={iconOnly ? settings : undefined}
                        aria-current={settingsCurrent}
                        className={cx(
                          endItemClass,
                          settingsCurrent ? currentClass : otherClass,
                        )}
                      />
                    }
                  >
                    <SettingsIcon aria-hidden className="size-4.5" />
                    {!iconOnly && settings}
                  </TooltipTrigger>
                </EndItem>
                <EndItem
                  tip={intl.formatMessage(messages.language, { language })}
                  iconOnly={iconOnly}
                >
                  <FrescoLocaleSwitcher
                    display={iconOnly ? 'icon' : 'label'}
                    renderTrigger={
                      <TooltipTrigger
                        className={cx(
                          endItemClass,
                          otherClass,
                          'data-popup-open:bg-primary-contrast data-popup-open:text-primary [&>svg]:size-4.5',
                          !iconOnly && '[&>svg:last-child]:size-4',
                        )}
                      />
                    }
                  />
                </EndItem>
                <EndItem tip={signOutLabel} iconOnly={iconOnly}>
                  <TooltipTrigger
                    aria-label={iconOnly ? signOutLabel : undefined}
                    className={cx(endItemClass, otherClass)}
                    onClick={() => void signOut()}
                  >
                    <LogOut aria-hidden className="size-4.5" />
                    {!iconOnly && signOutLabel}
                  </TooltipTrigger>
                </EndItem>
              </div>
            </div>
          )}
          <div className={cx('ms-auto', !asMenu && 'tablet-portrait:hidden')}>
            <TopBarMenu
              open={menuOpen}
              onOpenChange={setMenuOpen}
              triggerClassName={cx(
                itemClass,
                otherClass,
                'aria-expanded:bg-primary-contrast aria-expanded:text-primary px-3',
              )}
            />
          </div>
        </div>
      </nav>
    </header>
  );
}
