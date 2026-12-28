import type { ComponentProps } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import SiteNavigation from '@codaco/fresco-ui/navigation/SiteNavigation';
import { defaultSiteLocale, isSiteLocale } from '@codaco/shared-consts';

type ArchitectSiteNavigationProps = Pick<
  ComponentProps<typeof SiteNavigation>,
  'containerClassName' | 'menuBar' | 'renderUtility'
>;

/**
 * The header that the Network Canvas websites share, as Architect shows it: in
 * Architect's language, with Architect as the current software. Every link
 * opens in a new tab, so that nobody loses their place in Architect.
 */
const ArchitectSiteNavigation = (props: ArchitectSiteNavigationProps) => {
  const { locale } = useAppIntl();
  return (
    <SiteNavigation
      {...props}
      site="external"
      product="architect"
      menusOpenOn="click"
      locale={isSiteLocale(locale) ? locale : defaultSiteLocale}
      renderLink={({ children, ...link }) => (
        <a {...link} target="_blank" rel="noreferrer">
          {children}
        </a>
      )}
    />
  );
};

export default ArchitectSiteNavigation;
