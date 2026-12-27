import type { Route } from 'next';

const ACTIVITY_PATH = '/dashboard/activity' satisfies Route;

/** `true` on a page inside the place, whose link leads to the page above it. */
export const currentPlace = (
  href: Route,
  pathname: string,
): 'page' | 'true' | undefined => {
  if (pathname === href) return 'page';
  // The address of every page starts with that of the dashboard, but only the
  // page with all activity belongs to it.
  const inside = href === '/dashboard' ? ACTIVITY_PATH : `${href}/`;
  return pathname.startsWith(inside) ? 'true' : undefined;
};
