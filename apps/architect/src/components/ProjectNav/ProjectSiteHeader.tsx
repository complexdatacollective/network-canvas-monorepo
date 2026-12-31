import { useEffect } from 'react';

import { usePublishedBlockHeight } from '@codaco/protocol-builder/stagePage/usePublishedBlockHeight';
import {
  setSiteNavShown,
  SITE_NAV_HEIGHT_VARIABLE,
} from '~/utils/siteNavHeight';

import ArchitectSiteNavigation from './ArchitectSiteNavigation';

/**
 * The part of the header that has to be in view. More than nothing, because the
 * header stops right above the top edge, which counts as touching it.
 */
const SEEN = 0.01;

type ProjectSiteHeaderProps = {
  /** Called when a control in the header takes the focus. */
  onControlFocus?: () => void;
};

/**
 * The header of the websites above the navigation bar of an open protocol's
 * pages. It scrolls away with the page, because the editors need the height,
 * and the bar stays.
 */
const ProjectSiteHeader = ({ onControlFocus }: ProjectSiteHeaderProps) => {
  const header = usePublishedBlockHeight<HTMLDivElement>(
    SITE_NAV_HEIGHT_VARIABLE,
  );

  // oxlint-disable-next-line codaco/no-unreasoned-state-sync -- observes the header's DOM node, and publishes on the document root whether it is in view, for what is fixed to the window
  useEffect(() => {
    if (!header.current) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const last = entries.at(-1);
        if (last) setSiteNavShown(last.intersectionRatio >= SEEN);
      },
      { threshold: SEEN },
    );
    observer.observe(header.current);
    return () => {
      observer.disconnect();
      setSiteNavShown(null);
    };
  }, [header]);

  return (
    <div
      ref={header}
      data-part="site-header"
      // In front of the bar, which its menus open over.
      className="pointer-events-auto relative z-30 print:hidden"
      onFocus={onControlFocus}
    >
      <ArchitectSiteNavigation className="py-3" />
    </div>
  );
};

export default ProjectSiteHeader;
