'use client';

// The directive leads the file because a Next App Router Server Component may
// import this module directly — Fresco's root layout is exactly that shape —
// and without it Next treats the module as server code and rejects
// `createContext` and the hooks below.

import {
  createContext,
  Fragment,
  use,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import type { ReactNode } from 'react';

import { isPseudoLocale } from './locales.ts';
import type { AppLocale, CatalogMessages, CatalogSource } from './locales.ts';
import {
  createAppIntl,
  formatListParts,
  formatMessageError,
  isolateDirection,
} from './messages.ts';
import type {
  AppIntlErrorHandler,
  IntlShape,
  MessageDescriptor,
} from './messages.ts';
import { createPseudoIntl } from './pseudo.ts';

type AppI18nContextValue = Readonly<{
  intl: IntlShape;
  locale: AppLocale;
  locales: readonly AppLocale[];
  setLocale: (locale: string | null) => void;
  loadFailure: ShownLoadFailure | undefined;
}>;

/**
 * A language that could not be loaded (`locale`) and the language on screen
 * in its place (`shown`), both as registry entries, so a notice can name them.
 */
type ShownLoadFailure = Readonly<{
  locale: AppLocale;
  shown: AppLocale;
  error: unknown;
}>;

const AppI18nContext = createContext<AppI18nContextValue | null>(null);

/** The formatter an `AppIntlOverlay` puts in place of the one above it. */
const AppIntlOverlayContext = createContext<IntlShape | null>(null);

/** The direction an `AppDirectionOverride` shows every language beneath it in. */
const AppDirectionOverrideContext = createContext<
  AppLocale['direction'] | null
>(null);

/**
 * `<html lang>`/`<html dir>` have to be written in the layout phase, not after
 * paint. A passive effect lands one frame late, so an app booting into a
 * stored or negotiated locale paints its first frame under the static HTML's
 * direction — an RTL interface flashing LTR, which is exactly the flash the
 * synchronous negotiation upstream exists to prevent.
 *
 * Server renders have no layout phase and no document to write to, so they
 * fall back to the passive effect, which never runs there either.
 */
const useDocumentEffect =
  typeof document === 'undefined' ? useEffect : useLayoutEffect;

const sharedDefaultIntl = new Map<AppLocale['direction'], IntlShape>();

/**
 * The provider-less fallback: an English formatter over no catalog, so every
 * descriptor renders its defaultMessage. This is what lets shared packages
 * (fresco-ui, interview) adopt descriptors without requiring hosts to mount
 * anything. It shows English left to right unless an `AppDirectionOverride`
 * above says otherwise, and isolates values by that direction.
 */
const getDefaultIntl = (direction: AppLocale['direction']): IntlShape => {
  let intl = sharedDefaultIntl.get(direction);
  if (intl === undefined) {
    intl = createAppIntl({ locale: 'en', direction });
    sharedDefaultIntl.set(direction, intl);
  }
  return intl;
};

export type AppI18nProviderProps = Readonly<{
  /**
   * Active locale tag: one of `locales`, or a pseudo-locale.
   *
   * A tag the registry does not declare renders as `locales[0]` rather than
   * throwing. A provider wraps the whole application, so a bad tag — a stored
   * preference from a build that offered more locales, a hand-edited
   * `localStorage`, a host passing something through — must degrade to a
   * readable screen instead of a blank one. The negotiation in `./negotiate`
   * is what is supposed to guarantee the tag, and it only ever returns a
   * declared locale; this is the backstop for everything that does not go
   * through it.
   */
  locale: string;
  /** The app's declared registry. */
  locales: readonly AppLocale[];
  /** Merged catalogs for the active locale (common → shared → app). */
  messages?: CatalogMessages;
  /** The host's persistence hook; `null` means "revert to negotiation". */
  onLocaleChange?: (locale: string | null) => void;
  /**
   * The requested language whose catalog could not be loaded, while `locale`
   * stands in for it: `useLocaleCatalog`'s `failure`. Components read it with
   * `useLocaleLoadFailure` to tell the user.
   */
  loadFailure?: LocaleLoadFailure;
  /** Write `<html lang>`/`<html dir>` for the active locale. Default true. */
  manageDocument?: boolean;
  onError?: AppIntlErrorHandler;
  /**
   * IANA zone for date and time arguments; see `createAppIntl`. A Next host
   * must pass the same value here that its server formatter uses, or a
   * timestamp near midnight renders one date on the server and another after
   * hydration.
   */
  timeZone?: string;
  children: ReactNode;
}>;

export function AppI18nProvider(props: AppI18nProviderProps) {
  const {
    locale,
    locales,
    messages,
    onLocaleChange,
    loadFailure,
    manageDocument = true,
    onError,
    timeZone,
    children,
  } = props;

  if (locales.length === 0) {
    throw new Error('AppI18nProvider: the locale registry is empty');
  }
  const declared = locales.find((entry) => entry.locale === locale);
  const shown = declared ?? locales[0]!;
  // An override changes the direction the language is shown in and nothing
  // else about it, so everything below — the document, `useAppLocale`,
  // `useAppDirection` — reads the one entry and cannot disagree.
  const directionOverride = useContext(AppDirectionOverrideContext);
  const active = useMemo(
    () =>
      directionOverride === null || directionOverride === shown.direction
        ? shown
        : { ...shown, direction: directionOverride },
    [shown, directionOverride],
  );
  // The catalog was chosen for the locale that was asked for. When that tag
  // is not declared and the registry default stands in for it, keeping the
  // catalog would render one language's words under another's `lang` — so the
  // fallback falls back completely, to the default's own descriptors.
  const activeMessages = declared === undefined ? undefined : messages;

  const intl = useMemo(
    () =>
      isPseudoLocale(active.locale)
        ? createPseudoIntl({
            locale: active.locale,
            messages: activeMessages,
            onError,
            timeZone,
            direction: active.direction,
          })
        : createAppIntl({
            locale: active.locale,
            messages: activeMessages,
            onError,
            timeZone,
            direction: active.direction,
          }),
    [active.locale, active.direction, activeMessages, onError, timeZone],
  );

  const setLocale = useCallback(
    (next: string | null) => {
      onLocaleChange?.(next);
    },
    [onLocaleChange],
  );

  useDocumentEffect(() => {
    if (!manageDocument) return;
    const root = document.documentElement;
    root.lang = active.locale;
    root.dir = active.direction;
  }, [manageDocument, active.locale, active.direction]);

  const failedLocale = locales.find(
    (entry) => entry.locale === loadFailure?.locale,
  );
  const failedWith = loadFailure?.error;
  const failure = useMemo(
    () =>
      failedLocale === undefined
        ? undefined
        : { locale: failedLocale, shown: active, error: failedWith },
    [failedLocale, active, failedWith],
  );

  const value = useMemo<AppI18nContextValue>(
    () => ({ intl, locale: active, locales, setLocale, loadFailure: failure }),
    [intl, active, locales, setLocale, failure],
  );

  // An overlay above this provider worded the language above it, not this one.
  return (
    <AppI18nContext.Provider value={value}>
      <AppIntlOverlayContext.Provider value={null}>
        {children}
      </AppIntlOverlayContext.Provider>
    </AppI18nContext.Provider>
  );
}

type RenderedCatalog = Readonly<{ locale: string; messages: CatalogMessages }>;

/** A requested language whose catalog could not be loaded. */
type LocaleLoadFailure = Readonly<{ locale: string; error: unknown }>;

/**
 * Every package's descriptors are written in English, so English renders with
 * no catalog at all and is always there to fall back to.
 */
const SOURCE_LANGUAGE: RenderedCatalog = Object.freeze({
  locale: 'en',
  messages: Object.freeze({}),
});

type LoadOutcome = Readonly<{ messages: CatalogMessages } | { error: unknown }>;

const outcomes = new WeakMap<Promise<CatalogMessages>, Promise<LoadOutcome>>();

/**
 * A load as a promise that settles either way and is the same promise for the
 * same load, so a render can `use` it and read a failure rather than throw it.
 */
function outcomeOf(load: Promise<CatalogMessages>): Promise<LoadOutcome> {
  let outcome = outcomes.get(load);
  if (outcome === undefined) {
    outcome = load.then(
      (messages) => ({ messages }),
      (error: unknown) => ({ error }),
    );
    outcomes.set(load, outcome);
  }
  return outcome;
}

const FIRST_RETRY_MS = 1000;
const LONGEST_RETRY_MS = 30_000;

/**
 * Which locale to render, and its messages, for a host whose catalogs load on
 * demand from a `CatalogSource`. Pass `locale`, `messages` and `failure` to
 * `AppI18nProvider` (`failure` as `loadFailure`) in place of the requested
 * locale: the two differ while a switch is loading, and when a load fails.
 *
 * A switch keeps the language already on screen until the new one has
 * loaded, then changes over in one render — never through English, and
 * never with half the interface in each language.
 *
 * With nothing on screen yet there is no language to keep, so the first load
 * suspends rather than render English it would replace a moment later. A
 * client host avoids even that by awaiting `source.load(locale)` before its
 * first render; anywhere else (a component that mounts in a locale the page
 * has not loaded yet) needs a Suspense boundary above it. A server render
 * suspends the same way and streams the result, and hydration waits for the
 * same catalog instead of rendering a mismatch.
 *
 * A load that fails (offline, say) never stops the interface: a switch stays
 * in the language on screen, and a first load falls back to English. Either
 * way `failure` names the language that could not be loaded, for the host to
 * tell the user, and the hook keeps trying: at once when the device comes back
 * online, otherwise after a wait that doubles with each failure, up to 30
 * seconds. The language arrives without being chosen again, and choosing a
 * different one abandons it. A browser that keeps a failed module import for
 * the life of the page, as Chrome does, answers each retry from that failure,
 * so there it completes only after a reload.
 *
 * `preloaded` is a catalog delivered some other way — a server passing the
 * request locale's messages down as props — which renders without a load
 * while it matches `locale`.
 *
 * `restored` is a locale the host brought back from storage after mounting,
 * such as a choice kept from before a reload. The host only learns it once
 * something is on screen, but to the user it is the language the page opens
 * in, so while `locale` is `restored` a change to it suspends until it has
 * loaded, as a first load does, instead of keeping the language on screen.
 * Wording the host shows from elsewhere then changes over in the same render
 * as the catalog, rather than ahead of it. A restored locale that cannot be
 * loaded leaves the language on screen and is reported as `failure`.
 */
export function useLocaleCatalog(
  source: CatalogSource,
  locale: string,
  preloaded?: RenderedCatalog,
  restored?: string,
): RenderedCatalog & Readonly<{ failure?: LocaleLoadFailure }> {
  const peek = () => source.peek(locale);
  const loaded = useSyncExternalStore(source.subscribe, peek, peek);
  const ready = preloaded?.locale === locale ? preloaded.messages : loaded;

  const [rendered, setRendered] = useState<RenderedCatalog | null>(() =>
    ready === undefined ? null : { locale, messages: ready },
  );
  if (
    ready !== undefined &&
    (rendered?.locale !== locale || rendered.messages !== ready)
  ) {
    setRendered({ locale, messages: ready });
  }

  // A host keeps the requested locale in its own state, so choosing the same
  // language again changes nothing here. Counting failures is what re-arms the
  // load below; any change of locale, even to one already loaded, starts the
  // count again and forgets the last failure.
  const [failed, setFailed] = useState<{
    locale: string;
    count: number;
    failure?: LocaleLoadFailure;
  }>({ locale, count: 0 });
  if (failed.locale !== locale) setFailed({ locale, count: 0 });
  const current: { count: number; failure?: LocaleLoadFailure } =
    failed.locale === locale ? failed : { count: 0 };
  const failures = current.count;

  useEffect(() => {
    if (ready !== undefined) return undefined;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const retry = () => {
      if (!active) return;
      setFailed((state) =>
        state.locale === locale ? { ...state, count: failures + 1 } : state,
      );
    };
    source.load(locale).catch((error: unknown) => {
      if (!active) return;
      // The first failure is the one reported; a retry failing again does not
      // tell the host anything new.
      setFailed((state) =>
        state.locale !== locale || state.failure !== undefined
          ? state
          : { ...state, failure: { locale, error } },
      );
      timer = setTimeout(
        retry,
        Math.min(FIRST_RETRY_MS * 2 ** failures, LONGEST_RETRY_MS),
      );
      window.addEventListener('online', retry, { once: true });
    });
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener('online', retry);
    };
  }, [source, locale, ready, failures]);

  if (ready !== undefined) return { locale, messages: ready };
  if (
    rendered !== null &&
    (restored !== locale || current.failure !== undefined)
  ) {
    return current.failure === undefined
      ? rendered
      : { ...rendered, failure: current.failure };
  }
  const outcome = use(outcomeOf(source.attempt(locale)));
  if ('messages' in outcome) return { locale, messages: outcome.messages };
  // From here the fallback is on screen, so a later render must not suspend
  // again while the retries above are in flight. A first load falls back to
  // English; a restored locale keeps the language already shown.
  const failure = { locale, error: outcome.error };
  const shown = rendered ?? SOURCE_LANGUAGE;
  setRendered(shown);
  setFailed({ locale, count: 0, failure });
  return { ...shown, failure };
}

/**
 * The formatter every localized component uses. Works with or without a
 * mounted provider: without one, descriptors render their English
 * defaultMessage — shared components must use this, never react-intl's
 * useIntl (which throws without a provider).
 */
export function useAppIntl(): IntlShape {
  const overlay = useContext(AppIntlOverlayContext);
  const context = useContext(AppI18nContext);
  const directionOverride = useContext(AppDirectionOverrideContext);
  if (overlay !== null) return overlay;
  return context === null
    ? getDefaultIntl(directionOverride ?? 'ltr')
    : context.intl;
}

/**
 * The text an overlay shows for a message in place of its catalog's, or
 * undefined to leave the message to the catalog.
 */
export type AppMessageOverride = (
  message: MessageDescriptor,
  values: Parameters<IntlShape['formatMessage']>[1],
) => string | undefined;

/**
 * Shows other text for some messages beneath it: each message `override`
 * answers for, in place of its catalog's wording, and every other message as
 * the formatter above it would. A host uses it for wording that comes from
 * somewhere other than a package catalog, such as a protocol that words the
 * interface itself. Everything else about the formatter, the locale and the
 * direction included, is the one above it.
 *
 * The text `override` returns is shown as it is: the formatter above does not
 * isolate its values, so an override that puts names or other text that
 * someone wrote among its words must isolate them itself (see `isolateValue`),
 * by the direction of `useAppIntl().direction`.
 */
export function AppIntlOverlay({
  override,
  children,
}: Readonly<{ override: AppMessageOverride; children: ReactNode }>) {
  const parent = useAppIntl();
  const intl = useMemo((): IntlShape => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- FormatMessage is an overload set that no single implementation signature satisfies; the one here serves its untyped overload
    const formatMessage = ((
      message: MessageDescriptor,
      values?: Parameters<IntlShape['formatMessage']>[1],
      options?: Parameters<IntlShape['formatMessage']>[2],
    ) =>
      override(message, values) ??
      parent.formatMessage(
        message,
        values,
        options,
      )) as IntlShape['formatMessage'];
    return { ...parent, formatMessage, $t: formatMessage };
  }, [parent, override]);
  return (
    <AppIntlOverlayContext.Provider value={intl}>
      {children}
    </AppIntlOverlayContext.Provider>
  );
}

/**
 * Locale state for switch UI. Requires a provider: a host that mounts no
 * AppI18nProvider has no locale to switch.
 */
export function useAppLocale(): Readonly<{
  locale: string;
  direction: 'ltr' | 'rtl';
  locales: readonly AppLocale[];
  setLocale: (locale: string | null) => void;
}> {
  const context = useContext(AppI18nContext);
  if (context === null) {
    throw new Error('useAppLocale requires an AppI18nProvider ancestor');
  }
  return {
    locale: context.locale.locale,
    direction: context.locale.direction,
    locales: context.locales,
    setLocale: context.setLocale,
  };
}

/**
 * The writing direction of the language on screen: the direction of the
 * formatter that `useAppIntl` returns, so the layout and the text that the
 * formatter isolates cannot disagree. Works with or without a mounted
 * provider, as `useAppIntl` does: without one the text is the descriptors'
 * English, which is left to right unless an `AppDirectionOverride` says
 * otherwise.
 */
export function useAppDirection(): AppLocale['direction'] {
  return useAppIntl().direction;
}

/**
 * Shows every language beneath it in one writing direction, whatever each
 * language's own is; `null` leaves them as declared. Every `AppI18nProvider`
 * beneath it, however deeply nested, then shows its language in that
 * direction: its formatter isolates values by it, and it writes it to the
 * document and reports it from `useAppLocale` and `useAppDirection`. Without
 * a provider beneath it, the English that `useAppIntl` falls back to is shown
 * in that direction too. An override has no effect between a provider and
 * the components beneath it: those keep the provider's direction.
 *
 * It exists for tools that have to look at an interface in a direction its
 * language does not have, such as Storybook's direction control, which reads
 * English right to left. An app never needs it: an app's direction is its
 * language's.
 */
export function AppDirectionOverride({
  direction,
  children,
}: Readonly<{
  direction: AppLocale['direction'] | null;
  children: ReactNode;
}>) {
  return (
    <AppDirectionOverrideContext.Provider value={direction}>
      {children}
    </AppDirectionOverrideContext.Provider>
  );
}

/**
 * The language the user asked for whose catalog could not be loaded, and the
 * one on screen in its place; undefined otherwise, and without a provider.
 */
export function useLocaleLoadFailure(): ShownLoadFailure | undefined {
  return useContext(AppI18nContext)?.loadFailure;
}

/**
 * A subscribed message node for queued notifications and dialogs. Keeping the
 * descriptor in a React node lets existing content follow a locale switch;
 * formatting to a string when a task starts would freeze the old language.
 * Like useAppIntl, this renders English defaults without a provider.
 */
export function AppMessage({
  message,
  values,
}: Readonly<{
  message: MessageDescriptor;
  values?: Parameters<IntlShape['formatMessage']>[1];
}>) {
  const intl = useAppIntl();
  return <>{intl.formatMessage(message, values)}</>;
}

/** A stored string error that follows the active locale without rerunning its operation. */
export function AppErrorMessage({ error }: Readonly<{ error: string }>) {
  const intl = useAppIntl();
  return <>{formatMessageError(error, intl) ?? error}</>;
}

/**
 * `items` joined as `intl`'s language joins a list, with each item drawn as
 * the React node that `renderItem` returns (a pill, a link, a `<bdi>`): the
 * words that join the items, and each node in its place.
 *
 * `items` are the words that the reader sees for each item, because a
 * language can choose the words that join a list by the first sound of an
 * item (Spanish writes "Ana e Isabel" but "Ana y Juan"); see
 * `formatListParts`. `renderItem` is given each of them, its index, and the
 * `dir` that an element isolating it in the sentence takes
 * (`isolateDirection`), so that an item such as "2024" reads right to left in
 * a right-to-left list as it would in the list's text.
 */
export function formatListNodes(
  intl: Pick<IntlShape, 'formatListToParts' | 'direction'>,
  items: readonly string[],
  renderItem: (
    item: string,
    index: number,
    dir: ReturnType<typeof isolateDirection>,
  ) => ReactNode,
  options?: Parameters<IntlShape['formatListToParts']>[1],
): ReactNode[] {
  return formatListParts(
    intl,
    items,
    (item, index) => (
      // The list is drawn whole each time, so an item's place is its key.
      <Fragment key={`item-${index}`}>
        {renderItem(item, index, isolateDirection(item, intl.direction))}
      </Fragment>
    ),
    options,
  );
}
