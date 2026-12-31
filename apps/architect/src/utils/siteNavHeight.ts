import { ROUTE_HEIGHT_VARIABLE } from './routeHeight';

/**
 * The height of the header that the Network Canvas websites share, at the top of
 * an open protocol's pages, as a CSS custom property on the document root.
 * `ProjectSiteHeader` measures it. Its first value is in `architect-theme.css`.
 */
export const SITE_NAV_HEIGHT_VARIABLE = '--architect-site-nav-height';

/**
 * The same height while any part of that header can be seen, and `0px` after it
 * has scrolled away. For what is fixed to the window below the navigation bar,
 * which is that much lower until then. What sticks to the top of a page does
 * not need it: it comes to rest only after the header has gone.
 */
const SITE_NAV_SHOWN_VARIABLE = '--architect-site-nav-shown';

export const setSiteNavShown = (isShown: boolean | null) => {
  const { style } = document.documentElement;
  if (isShown === null) style.removeProperty(SITE_NAV_SHOWN_VARIABLE);
  else {
    style.setProperty(
      SITE_NAV_SHOWN_VARIABLE,
      isShown ? `var(${SITE_NAV_HEIGHT_VARIABLE})` : '0px',
    );
  }
};

/** What a bar covers of a protocol's page, with the header above it while it is seen. */
export const belowSiteNav = (variable: string) =>
  `calc(var(${variable}) + var(${SITE_NAV_SHOWN_VARIABLE}))`;

/** How far down the window that is, with the notices above every page. */
export const belowSiteNavInWindow = (variable: string) =>
  `calc(100dvh - var(${ROUTE_HEIGHT_VARIABLE}, 100dvh) + ${belowSiteNav(variable)})`;
