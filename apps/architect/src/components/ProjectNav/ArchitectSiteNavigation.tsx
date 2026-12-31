import { useRef } from 'react';
import { Link, useLocation } from 'wouter';

import { useAppIntl } from '@codaco/app-i18n/react';
import SiteNavigation from '@codaco/fresco-ui/navigation/SiteNavigation';
import { defaultSiteLocale, isSiteLocale } from '@codaco/shared-consts';
import AppUpdatePill from '~/components/AppUpdate/AppUpdatePill';
import ArchitectLocaleSwitcher from '~/i18n/ArchitectLocaleSwitcher';
import ColorThemeSwitcher from '~/theme/ColorThemeSwitcher';

type ArchitectSiteNavigationProps = {
  /** The height of the row. It is as wide as the window, as on the websites. */
  className?: string;
};

/**
 * The header that the Network Canvas websites share, at the top of every page
 * of Architect. Its links open in a new tab, so that nobody loses their place
 * in Architect. Only Architect's own icon and name stay in it.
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
        productAccessory={<AppUpdatePill />}
        menusOpenOn="click"
        menuBar={menuBar}
        locale={isSiteLocale(locale) ? locale : defaultSiteLocale}
        containerClassName={className}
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
          </div>
        )}
      />
    </div>
  );
};

export default ArchitectSiteNavigation;
