'use client';

import { Settings } from 'lucide-react';
import { motion, type Variants } from 'motion/react';
import type { Route } from 'next';
import { usePathname } from 'next/navigation';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { MotionSurface } from '@codaco/fresco-ui/layout/Surface';
import { springs, stagger } from '@codaco/fresco-ui/motion';
import Spinner from '@codaco/fresco-ui/Spinner';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { cx } from '@codaco/fresco-ui/utils/cva';
import GuardedLink from '~/components/navigation/GuardedLink';
import FrescoLocaleSwitcher from '~/i18n/FrescoLocaleSwitcher';

import { MobileNavDrawer } from './MobileNavDrawer';
import { currentPlace } from './navigation/currentPlace';
import SkipLink from './navigation/SkipLink';
import UserMenu from './UserMenu';

const messages = defineMessages({
  brand: {
    id: 'fresco.navigation.brand',
    defaultMessage: 'Fresco',
    description: 'Product name. Keep Fresco unchanged in all languages.',
  },

  dashboard: {
    id: 'fresco.NavigationBar.dashboard',
    defaultMessage: 'Dashboard',
    description:
      'Link in the main navigation bar of the researcher dashboard that opens the dashboard home page with summary statistics and the activity feed.',
  },
  protocols: {
    id: 'fresco.NavigationBar.protocols',
    defaultMessage: 'Protocols',
    description:
      'Link in the main navigation bar of the researcher dashboard that opens the page listing the uploaded interview protocols.',
  },
  participants: {
    id: 'fresco.NavigationBar.participants',
    defaultMessage: 'Participants',
    description:
      'Link in the main navigation bar of the researcher dashboard that opens the page listing study participants.',
  },
  interviews: {
    id: 'fresco.NavigationBar.interviews',
    defaultMessage: 'Interviews',
    description:
      'Link in the main navigation bar of the researcher dashboard that opens the page listing interviews, including those in progress and finished.',
  },
  settings: {
    id: 'fresco.NavigationBar.settings',
    defaultMessage: 'Settings',
    description:
      'Link in the main navigation bar of the researcher dashboard that opens the installation settings page. Noun, not the verb.',
  },
  skipToContent: {
    id: 'fresco.NavigationBar.skipToContent',
    defaultMessage: 'Skip to the content',
    description:
      'Link at the start of every dashboard page, visible only while it has keyboard focus. It moves focus past the navigation bar to the content of the page.',
  },
  skipToProtocolMenu: {
    id: 'fresco.NavigationBar.skipToProtocolMenu',
    defaultMessage: 'Skip to the protocol menu',
    description:
      'Link at the start of every page of one protocol, visible only while it has keyboard focus. It moves focus past the navigation bar to the menu of the protocol.',
  },
});

const containerVariants: Variants = {
  hidden: {
    y: '-150%',
  },
  visible: {
    y: 0,
    transition: {
      ...springs.pop,
      delayChildren: 0.5,
      staggerChildren: stagger.loose,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: '-100%' },
  visible: {
    opacity: 1,
    y: 0,
    transition: springs.pop,
  },
};

const navItemClassName =
  'focusable relative rounded-full font-semibold whitespace-nowrap focus-visible:outline-offset-10';

/** Every page of one protocol has the menu of the protocol. */
const protocolPage = /^\/dashboard\/protocols\/[^/]+\/./u;

const NavButton = ({
  label,
  name,
  href,
}: {
  label: React.ReactNode;
  /** For a label that is not always shown. */
  name?: string;
  href: Route;
}) => {
  const current = currentPlace(href, usePathname());

  return (
    <motion.li
      layout
      variants={itemVariants}
      className="relative flex flex-col justify-start"
    >
      <GuardedLink
        href={href}
        aria-label={name}
        aria-current={current}
        className={cx(navItemClassName, !current && 'hover:text-sea-green')}
      >
        {current && (
          <motion.div
            layoutId="active-outline"
            className="absolute -inset-x-4 -inset-y-2 rounded-full ring-2 ring-current/20"
          />
        )}
        <span className="relative">{label}</span>
      </GuardedLink>
    </motion.li>
  );
};

export function NavigationBar() {
  const intl = useAppIntl();

  const inProtocol = protocolPage.test(usePathname());

  return (
    // As high as what it covers of a page, with the space around the bar. A page
    // scrolls behind it. Only in a protocol, where the menu is directly below
    // the bar, is the page hidden here.
    <header
      className={cx(
        'tablet-landscape:px-6 laptop:px-12 sticky top-0 z-50 flex h-(--top-bar-height) shrink-0 items-start justify-center px-2 pt-4 print:hidden',
        inProtocol ? 'bg-background' : 'pointer-events-none',
      )}
    >
      <SkipLink targetId="main-content">
        {intl.formatMessage(messages.skipToContent)}
      </SkipLink>
      {inProtocol && (
        <SkipLink targetId="protocol-menu">
          {intl.formatMessage(messages.skipToProtocolMenu)}
        </SkipLink>
      )}
      <MotionSurface
        as="nav"
        aria-label={intl.formatMessage(messages.brand)}
        spacing="none"
        className={cx(
          'text-primary-contrast tablet-portrait:gap-4 bg-primary pointer-events-auto flex max-w-5xl grow items-center justify-between gap-2 overflow-visible rounded-full px-6 py-2 shadow-lg shadow-black/25 backdrop-blur-sm',
        )}
        variants={containerVariants}
        // Preference-independent on purpose. motion resolves `initial` into an
        // inline style in the server markup, and the server cannot know this
        // visitor's preference (`usePrefersReducedMotion()` answers `null` there and
        // `true`/`false` on the client), so choosing any of these props by the
        // preference would make the bar a hydration mismatch for a researcher
        // who prefers reduced motion.
        //
        // The app-root `<MotionConfig reducedMotion="user">` honours the
        // preference instead: `containerVariants` only moves `y`, a transform
        // key, so under the preference motion gives it `type: false` and the
        // bar arrives in place without travelling.
        initial="hidden"
        animate="visible"
        noContainer
      >
        <GuardedLink
          href="/"
          aria-label={intl.formatMessage(messages.brand)}
          className="focusable flex items-center gap-2 rounded-sm"
        >
          <Spinner size="sm" animationMode="hover" playOnMount />
          <Heading
            level="h4"
            className="laptop:block hidden font-extrabold"
            margin="none"
          >
            {intl.formatMessage(messages.brand)}
          </Heading>
        </GuardedLink>
        <ul className="tablet-landscape:flex tablet-portrait:gap-10 hidden items-center gap-4">
          <NavButton
            href="/dashboard"
            label={intl.formatMessage(messages.dashboard)}
          />
          <NavButton
            label={intl.formatMessage(messages.protocols)}
            href="/dashboard/protocols"
          />
          <NavButton
            label={intl.formatMessage(messages.participants)}
            href="/dashboard/participants"
          />
          <NavButton
            label={intl.formatMessage(messages.interviews)}
            href="/dashboard/interviews"
          />
        </ul>
        <div className="tablet-landscape:gap-6 flex items-center gap-2">
          <ul className="tablet-landscape:flex hidden">
            <NavButton
              label={
                <div className="flex items-center gap-2">
                  <Settings className="inline-block" />
                  <span className="laptop:inline hidden">
                    {intl.formatMessage(messages.settings)}
                  </span>
                </div>
              }
              name={intl.formatMessage(messages.settings)}
              href="/dashboard/settings"
            />
          </ul>

          <motion.div
            variants={itemVariants}
            className="tablet-landscape:flex hidden"
          >
            <FrescoLocaleSwitcher
              renderTrigger={
                // Named by the switcher, which sets the language on it at runtime.
                // oxlint-disable-next-line jsx-a11y/control-has-associated-label
                <button
                  type="button"
                  className={cx(
                    navItemClassName,
                    'hover:text-sea-green data-popup-open:text-sea-green flex cursor-pointer items-center',
                  )}
                />
              }
            />
          </motion.div>

          <motion.div
            variants={itemVariants}
            className="tablet-landscape:block hidden"
          >
            <UserMenu />
          </motion.div>

          <div className="tablet-landscape:hidden">
            <MobileNavDrawer />
          </div>
        </div>
      </MotionSurface>
    </header>
  );
}
