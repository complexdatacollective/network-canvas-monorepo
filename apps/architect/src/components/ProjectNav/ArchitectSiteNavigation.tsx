import { useRef } from 'react';
import { Link, useLocation } from 'wouter';

import { useAppIntl } from '@codaco/app-i18n/react';
import SiteNavigation from '@codaco/fresco-ui/navigation/SiteNavigation';
import { defaultSiteLocale, isSiteLocale } from '@codaco/shared-consts';
import AppUpdatePill from '~/components/AppUpdate/AppUpdatePill';
import ArchitectLocaleSwitcher from '~/i18n/ArchitectLocaleSwitcher';
import ColorThemeSwitcher from '~/theme/ColorThemeSwitcher';
import { cx } from '~/utils/cva';

type ArchitectSiteNavigationProps = {
  /** The height of the row, and anything else that the page decides. */
  className?: string;
};

/**
 * The header that the Network Canvas websites share, as Architect shows it at
 * the top of every page: in Architect's language, with Architect as the current
 * software, and with the controls that belong to the whole app. Architect's icon
 * and name lead to the start screen. Every other link opens in a new tab, so that
 * nobody loses their place in Architect.
 */
const ArchitectSiteNavigation = ({
  className,
}: ArchitectSiteNavigationProps) => {
  const { locale } = useAppIntl();
  const [location] = useLocation();
  const menuBar = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={menuBar}
      className="[--site-navigation-page-height:var(--architect-route-height,100dvh)]"
    >
      <SiteNavigation
        site="external"
        product="architect"
        renderProductLink={(link) => (
          // On the first page, without another entry in the browser's history.
          <Link {...link} href="/" replace={location === '/'} />
        )}
        menusOpenOn="click"
        menuBar={menuBar}
        locale={isSiteLocale(locale) ? locale : defaultSiteLocale}
        // The icon of the menu button, and not its box, ends at the edge.
        containerClassName={cx(
          'tablet-landscape:px-0 w-auto px-0 @max-[46rem]:-me-4 @min-[30rem]:px-0',
          className,
        )}
        renderLink={({ children, ...link }) => (
          <a {...link} target="_blank" rel="noreferrer">
            {children}
          </a>
        )}
        renderUtility={({ view }) => (
          <div className="flex flex-wrap items-center gap-4">
            <ArchitectLocaleSwitcher
              display={view === 'desktop' ? 'icon' : 'label'}
            />
            <ColorThemeSwitcher view={view} />
            <AppUpdatePill />
          </div>
        )}
      />
    </div>
  );
};

export default ArchitectSiteNavigation;
