import { getLocalizedPathname } from '~/lib/i18n/clientLocale';
import { isLocale, locales, type Locale } from '~/lib/i18n/locales';
import {
  protocolGalleryOrigin,
  protocolGalleryPathPrefix,
} from '~/lib/protocolGalleryHosting';

const canonicalDocumentationUrl = 'https://documentation.networkcanvas.com';
const canonicalNetworkCanvasUrl = 'https://networkcanvas.com';

/**
 * Which host is serving the page whose links are being resolved. The gallery
 * shares this app and this Netlify deploy, so a link that stays inside the site
 * on one host leaves it on the other.
 */
export type SiteHost = 'website' | 'protocolGallery';

function parseOrigin(configuredUrl: string, variableName: string) {
  const url = new URL(configuredUrl);

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error(`${variableName} must use HTTP or HTTPS.`);
  }

  if (
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      `${variableName} must be an origin without credentials, a path, a query, or a fragment.`,
    );
  }

  return url;
}

function getDocumentationRoot() {
  return parseOrigin(
    // oxlint-disable-next-line node/no-process-env -- the build replaces this with its value, and this site has no `env` module
    process.env.NEXT_PUBLIC_DOCUMENTATION_URL || canonicalDocumentationUrl,
    'NEXT_PUBLIC_DOCUMENTATION_URL',
  );
}

/**
 * The subdomain exists only where the deployment declares it. Local
 * development and deploy previews serve a single host, so there the gallery
 * stays a route of this site and every gallery URL keeps its `/protocol-gallery`
 * prefix.
 */
function getProtocolGalleryRoot() {
  // oxlint-disable-next-line node/no-process-env -- the build replaces this with its value, and this site has no `env` module
  const configuredUrl = process.env.NEXT_PUBLIC_PROTOCOL_GALLERY_URL;
  if (!configuredUrl) return undefined;

  return parseOrigin(configuredUrl, 'NEXT_PUBLIC_PROTOCOL_GALLERY_URL');
}

function isProtocolGalleryHosted() {
  return getProtocolGalleryRoot() !== undefined;
}

/**
 * The address of one website page in every language the site offers, for the
 * page's `alternates.languages`: `/updates` gives `https://networkcanvas.com/es/updates`
 * for Spanish, and so on. The home page's path is empty.
 */
export function websiteLocaleAlternates(path = '') {
  return Object.fromEntries(
    locales.map((locale) => [
      locale,
      `${canonicalNetworkCanvasUrl}/${locale}${path}`,
    ]),
  );
}

export function documentationUrl(path = '/') {
  return new URL(path, getDocumentationRoot()).toString();
}

/**
 * Same-origin path to a gallery page, for use by the gallery's own pages.
 */
export function protocolGalleryHref(locale: string, slug?: string) {
  const prefix = isProtocolGalleryHosted() ? '' : protocolGalleryPathPrefix;
  const detail = slug ? `/${slug}` : '';

  return `/${locale}${prefix}${detail}/`;
}

/**
 * Same-origin path to a protocol's in-browser preview. The preview page
 * exists per slug; a wave other than the first is selected by query.
 */
export function protocolGalleryPreviewHref(
  locale: string,
  slug: string,
  wave = 1,
) {
  const query = wave === 1 ? '' : `?wave=${wave}`;
  return `${protocolGalleryHref(locale, slug)}preview/${query}`;
}

/**
 * Absolute URL of a gallery page, for canonicals and alternates.
 */
export function protocolGalleryUrl(locale: string, slug?: string) {
  const root = getProtocolGalleryRoot();
  const detail = slug ? `/${slug}` : '';

  return root
    ? `${root.origin}/${locale}${detail}/`
    : `${canonicalNetworkCanvasUrl}/${locale}${protocolGalleryPathPrefix}${detail}/`;
}

/**
 * The locale cookie is host-scoped, so a link that crosses hosts has to carry
 * the visitor's locale itself or the other host renegotiates it from the
 * browser language.
 */
function crossHostUrl(url: URL, locale: Locale) {
  url.pathname = getLocalizedPathname(locale, url.pathname);
  return url.toString();
}

/**
 * Adapt the shared navigation to the active deployment without changing the
 * production URLs owned by the environment-agnostic Fresco component.
 */
export function resolveWebsiteNavigationUrl(
  href: string,
  locale: Locale,
  host: SiteHost = 'website',
) {
  // The shared navigation emits the website's own routes as site-relative
  // paths, which point at the gallery once it has its own origin.
  const crossHost = host === 'protocolGallery' && isProtocolGalleryHosted();

  let url: URL;
  try {
    url = new URL(href);
  } catch {
    if (!crossHost) return href;

    try {
      return crossHostUrl(new URL(href, canonicalNetworkCanvasUrl), locale);
    } catch {
      return href;
    }
  }

  if (url.origin === canonicalDocumentationUrl) {
    const root = getDocumentationRoot();
    url.protocol = root.protocol;
    url.host = root.host;
    return url.toString();
  }

  if (url.origin === protocolGalleryOrigin) {
    // Without the subdomain the gallery is a route of this site. With it,
    // the deployment's configured origin wins over the canonical one the
    // shared navigation was written against.
    const root = getProtocolGalleryRoot();
    if (!root) return protocolGalleryPathPrefix;
    url.protocol = root.protocol;
    url.host = root.host;
    return crossHostUrl(url, locale);
  }

  if (url.origin === canonicalNetworkCanvasUrl) {
    if (crossHost) return crossHostUrl(url, locale);

    const path = `${url.pathname}${url.search}${url.hash}`;
    return path === '/' ? '/' : path;
  }

  return href;
}

/**
 * The site path an absolute URL on the website points at, without any locale
 * segment, so a link written as a full address still keeps the visitor's
 * language. Anything not on the website gives undefined.
 */
export function websitePathFromUrl(href: string) {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return undefined;
  }
  if (url.origin !== canonicalNetworkCanvasUrl) return undefined;

  const [, first = '', ...rest] = url.pathname.split('/');
  const pathname = isLocale(first) ? `/${rest.join('/')}` : url.pathname;
  return `${pathname}${url.search}${url.hash}`;
}

/**
 * Link to one of the website's own pages from any host, carrying the locale.
 */
export function websitePageHref(
  locale: Locale,
  pathname: string,
  host: SiteHost = 'website',
) {
  return resolveWebsiteNavigationUrl(
    new URL(
      getLocalizedPathname(locale, pathname),
      canonicalNetworkCanvasUrl,
    ).toString(),
    locale,
    host,
  );
}

/**
 * Whether a resolved navigation destination stays on the current deployment.
 * Site-relative paths always do; on the gallery host, so does an absolute
 * URL back onto the gallery's own origin, which the shared navigation would
 * otherwise treat as an external link and open in a new tab.
 */
export function isSameSiteNavigationUrl(
  href: string,
  host: SiteHost = 'website',
) {
  if (href.startsWith('/')) return true;
  if (host !== 'protocolGallery') return false;

  const root = getProtocolGalleryRoot();
  if (!root) return false;

  try {
    return new URL(href).origin === root.origin;
  } catch {
    return false;
  }
}
