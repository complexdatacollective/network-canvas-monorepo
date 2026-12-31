/** The pages of the start screen. */
export type Page = 'cover' | 'create' | 'templates' | 'open';

/** The address of each page. */
export const PAGE_PATHS: Record<Page, string> = {
  cover: '/',
  create: '/new',
  templates: '/new/template',
  open: '/open',
};

/**
 * Matches the address of every page. They share one route, so that the page
 * that leaves and the page that arrives can both be there for a moment.
 */
export const START_SCREEN_ROUTE = /^\/(?:new(?:\/template)?|open)?\/?$/;

/** The page at an address, or null at the address of something else. */
export const pageAt = (pathname: string): Page | null => {
  switch (pathname.replace(/\/$/, '')) {
    case '':
      return 'cover';
    case PAGE_PATHS.create:
      return 'create';
    case PAGE_PATHS.templates:
      return 'templates';
    case PAGE_PATHS.open:
      return 'open';
    default:
      return null;
  }
};
