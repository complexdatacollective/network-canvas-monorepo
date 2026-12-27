'use client';

import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Command,
  Ellipsis,
  LoaderCircle,
  Search,
  TriangleAlert,
} from 'lucide-react';
import {
  cloneElement,
  Fragment,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentType,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react';

import InputField, {
  inputFieldControlVariants,
} from '../form/fields/InputField';
import Kbd from '../Kbd';
import { MotionSurface } from '../layout/Surface';
import Modal from '../Modal';
import ModalPopup from '../Modal/ModalPopup';
import { usePrefersReducedMotion } from '../reducedMotion';
import { ScrollArea } from '../ScrollArea';
import { cva, cx } from '../utils/cva';
import { segmentLabel } from './everythingBarMatching';
import type { EverythingBarEntry } from './everythingBarMerge';
import {
  type EverythingBarGroup,
  type EverythingBarProvider,
} from './everythingBarModel';
import {
  DEFAULT_RECENTS_LIMIT,
  useEverythingBarRecents,
} from './everythingBarRecents';
import { inlineIconClass } from './inlineIcons';
import {
  DEFAULT_GROUP_BOUND,
  useEverythingBarResults,
  type EverythingBarRow,
} from './useEverythingBarResults';

export {
  EVERYTHING_BAR_GROUPS,
  qualifiedKey,
  type EverythingBarActivation,
  type EverythingBarGroup,
  type EverythingBarItem,
  type EverythingBarProvider,
  type EverythingBarRank,
  type EverythingBarSearchPage,
} from './everythingBarModel';
export type { EverythingBarRecentRef } from './everythingBarRecents';

/**
 * Every user-facing string the bar renders, already translated by the
 * consumer. They are whole strings: nothing here is concatenated from
 * fragments, and the keyboard keys the footer and chord hints render are keys,
 * not prose.
 */
export type EverythingBarLabels = {
  /** Placeholder shown in the header trigger. */
  triggerPlaceholder: string;
  /** Accessible name of the trigger on macOS, naming the ⌘K binding. */
  triggerMac: string;
  /** Accessible name of the trigger elsewhere, naming the Ctrl+K binding. */
  triggerOther: string;
  /** Accessible name of the dialog. */
  dialog: string;
  /** Accessible name of the search input. */
  searchLabel: string;
  /** Placeholder shown in the search input. */
  searchPlaceholder: string;
  /** Accessible name of the results listbox. */
  results: string;
  /** Heading of the recent-activations section. */
  recents: string;
  /** Headings of the three result groups. */
  groups: Record<EverythingBarGroup, string>;
  /** Row that reveals a group's next bounded slice. */
  showMore: string;
  /** Rendered while a group's provider is still searching. */
  pending: string;
  /** Rendered, and retried on activation, when a provider's search failed. */
  error: string;
  /** Rendered when a settled query matched nothing. */
  noResults: string;
  /** Politely announced once per settled query. */
  resultCount: (count: number) => string;
  /**
   * What a result's chord hint means, as one whole translated string —
   * "Shortcut: G then P". Written as a function of the keys rather than a
   * fixed string because the keys are data, exactly as `resultCount` is a
   * function of its count; a translator writes one message with a placeholder,
   * never a sentence assembled from fragments.
   */
  chordHint: (keys: string[]) => string;
  footerNavigate: string;
  footerSelect: string;
  footerClose: string;
  /** Names the ↑ and ↓ caps in the footer for assistive technology. */
  footerNavigateKeys: string;
  /** Names the ↵ cap in the footer for assistive technology. */
  footerSelectKeys: string;
};

/**
 * Props handed to the consumer's link component for one result row. The bar is
 * router-agnostic: spread these onto a router link exactly as `SiteNavigation`
 * does, and the row's activation becomes an ordinary navigation the app's
 * router — and its dirty-state blocker — already understands.
 *
 * Every prop must reach the rendered element: `id`, `role` and `aria-selected`
 * are what make the row an option the combobox can point
 * `aria-activedescendant` at.
 *
 * `onClick` must run BEFORE the link performs its own navigation, and that
 * navigation must be skipped when `event.defaultPrevented` — which is what
 * every router's `Link` already does. The bar relies on it for an `open`
 * activation, where the consumer's `onOpenSurface` performs the one navigation
 * and the link's plain navigation to the same route must not race it.
 */
export type EverythingBarLinkRenderProps = {
  'href': string;
  'children': ReactNode;
  'className': string;
  'id': string;
  'role': 'option';
  'aria-selected': boolean;
  'tabIndex': -1;
  'onClick': (event: MouseEvent<HTMLElement>) => void;
  'target'?: '_blank';
  'rel'?: string;
  'data-highlighted'?: '';
};

export type EverythingBarProps = {
  /**
   * The sources the bar searches. Providers own what exists and whether the
   * researcher may see it.
   *
   * Hold each provider in a stable reference (a module constant, a `useMemo`)
   * and re-create it exactly when what it can see changes — permissions, the
   * current study or team. Replacing a provider object refetches, which is
   * what keeps a previous context's results off the screen; a provider
   * re-created on every render would therefore search on every render. The
   * array around them is free to be a fresh literal.
   */
  providers: EverythingBarProvider[];
  labels: EverythingBarLabels;
  /** Renders one result row as the app's router link. */
  renderLink: (props: EverythingBarLinkRenderProps) => ReactElement;
  /**
   * Called when a result whose activation is `open` is activated, with the
   * owning route and the surface identifier that route's screen registers. The
   * bar reports the activation; the destination screen performs it.
   */
  onOpenSurface?: (activation: { href: string; surface: string }) => void;
  /** Controlled open state, for an app whose shortcut registry owns ⌘K. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Locale used for folding, collation and matching. */
  locale?: string;
  /** Results shown per group before "show more". */
  groupBound?: number;
  /** Debounce applied to remote providers only. */
  debounceMs?: number;
  /**
   * Which modifier the shortcut hint names. Detected from the browser when
   * omitted; pass it explicitly when rendering on a server.
   */
  platform?: 'mac' | 'other';
  /** `localStorage` key for recents. Scope it per researcher. */
  recentsStorageKey?: string;
  recentsLimit?: number;
  /** Classes for the header trigger. */
  className?: string;
};

const rowVariants = cva({
  base: cx(
    'flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-xs px-4 py-2',
    'text-surface-popover-contrast text-start text-sm font-semibold no-underline',
  ),
  variants: {
    highlighted: {
      // A soft wash across the whole row, so the row reads as selected without
      // inverting its text — the match underline and the icon tint have to
      // stay legible in this state, and an inverted row loses both.
      true: 'bg-primary/12',
      false: '',
    },
    motion: {
      /**
       * A short, flat colour tween — deliberately NOT one of the shared
       * `spring-*` presets. Those are `transition: all` with a spring easing
       * whose `linear()` curve overshoots to ~1.53 before settling, which on a
       * background colour is a visible swing of the wash rather than a move of
       * the highlight (and, at the preset's 1.7s, a slow one). Springs belong
       * on transforms.
       */
      true: 'transition-colors duration-75 ease-out',
      false: '',
    },
  },
});

/** The mockup's tinted rounded square, one hue per group. */
const iconVariants = cva({
  base: cx(
    'flex size-7 shrink-0 items-center justify-center rounded-xs',
    // The face is the glyph's own colour at low alpha, so one token per group
    // sets both and every theme stays in step.
    'bg-current/12 [&_svg]:size-4',
  ),
  variants: {
    tone: {
      'go-to': 'text-primary-ink',
      'commands': 'text-sea-green',
      'documentation': 'text-mustard-dark',
      'neutral': 'text-current/60',
    },
  },
  defaultVariants: { tone: 'neutral' },
});

const messageRowVariants = cx(
  'flex items-center gap-2 px-4 py-2 text-sm text-current/70 italic',
);

/** Nothing is ever iconless: a provider may say what a row is, or accept this. */
const defaultGroupIcons: Record<
  EverythingBarGroup,
  ComponentType<{ className?: string }>
> = {
  // oxlint-disable-next-line direction/inline-arrow-turns -- drawn with inlineIconClass(ItemIcon), which turns it right to left
  'go-to': ArrowRight,
  'commands': Command,
  'documentation': BookOpen,
};

function detectPlatform(): 'mac' | 'other' {
  if (typeof navigator === 'undefined') return 'other';
  const descriptor = `${navigator.platform ?? ''} ${navigator.userAgent}`;
  return /mac|iphone|ipad|ipod/i.test(descriptor) ? 'mac' : 'other';
}

/**
 * A single search-and-command surface: a dialog holding the ARIA combobox
 * pattern over one bounded, grouped result list.
 *
 * The bar is a launcher. It renders what its providers offer, reports the
 * declarative activation of whatever the researcher chose, and performs
 * nothing itself — navigation belongs to `renderLink`'s router, an `open`
 * activation to `onOpenSurface`, and an `external` one to the new tab the link
 * itself opens.
 *
 * ```tsx
 * <EverythingBar
 *   providers={providers}
 *   labels={labels}
 *   renderLink={(props) => <Link {...props} />}
 *   onOpenSurface={({ href, surface }) => router.navigate({ to: href, search: { surface } })}
 *   open={open}
 *   onOpenChange={setOpen}
 * />
 * ```
 *
 * The `⌘K` binding is deliberately not bound here: an app's shortcut registry
 * owns every binding, and drives this component through `open`.
 */
/** The live region before anything has been announced, and after a close. */
const NOTHING_ANNOUNCED: { generation: number | null; text: string } = {
  generation: null,
  text: '',
};

export default function EverythingBar({
  providers,
  labels,
  renderLink,
  onOpenSurface,
  open: openProp,
  onOpenChange,
  locale,
  groupBound = DEFAULT_GROUP_BOUND,
  debounceMs = 150,
  platform,
  recentsStorageKey = 'fresco-ui:everything-bar:recents',
  recentsLimit = DEFAULT_RECENTS_LIMIT,
  className,
}: EverythingBarProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [query, setQuery] = useState('');
  // What the live region says, and the result generation it was said for.
  const [announced, setAnnounced] = useState<{
    generation: number | null;
    text: string;
  }>(NOTHING_ANNOUNCED);
  const [detectedPlatform] = useState(detectPlatform);
  const baseId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const shouldReduceMotion = usePrefersReducedMotion() ?? false;

  const open = openProp ?? uncontrolledOpen;
  const resolvedPlatform = platform ?? detectedPlatform;

  const recents = useEverythingBarRecents({
    providers,
    open,
    storageKey: recentsStorageKey,
    limit: recentsLimit,
  });
  const results = useEverythingBarResults({
    providers,
    open,
    query,
    recents: recents.entries,
    locale,
    bound: groupBound,
    debounceMs,
  });

  const { highlightKey, options, resultCount, settled, generation } = results;

  const setOpen = useCallback(
    (next: boolean) => {
      if (!next) setQuery('');
      if (openProp === undefined) setUncontrolledOpen(next);
      onOpenChange?.(next);
    },
    [onOpenChange, openProp],
  );

  const optionId = useCallback(
    (key: string) => `${baseId}-${encodeURIComponent(key)}`,
    [baseId],
  );
  const listId = `${baseId}-results`;

  // One announcement per settled query, not one per arriving provider.
  //
  // The external system here is the screen reader: what it says is decided by
  // the live region's text CHANGING, so this cannot be derived from the
  // current results alone. Deriving it would empty the region on every
  // unsettled frame and announce the same count twice. It is held in state,
  // with the generation it was made for, and changed while rendering only
  // when a new generation settles — one query, one utterance.
  if (!open) {
    if (announced !== NOTHING_ANNOUNCED) setAnnounced(NOTHING_ANNOUNCED);
  } else if (
    !results.isEmptyQuery &&
    settled &&
    announced.generation !== generation
  ) {
    setAnnounced({ generation, text: labels.resultCount(resultCount) });
  }
  const announcement = announced.text;

  useEffect(() => {
    if (!open || highlightKey === null) return;
    const element = inputRef.current?.ownerDocument.getElementById(
      optionId(highlightKey),
    );
    element?.scrollIntoView({ block: 'nearest' });
  }, [highlightKey, open, optionId]);

  const activateItem = useCallback(
    (entry: EverythingBarEntry, event: MouseEvent<HTMLElement>) => {
      // A modifier or middle click is the browser's to handle: opening a
      // result in a new tab is not an activation of this bar, so nothing is
      // recorded, nothing is closed, and the link is left alone.
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const { activate } = entry.item;
      // An `open` activation is ONE navigation, performed by the consumer —
      // it has to carry the surface with it. The link's own navigation to the
      // same route would be a second one, racing it, and the plain arrival
      // can win and drop the surface. Preventing the default is what makes
      // `onOpenSurface` the single path; the `href` stays for link semantics,
      // hover feedback, and the modifier clicks handled above.
      if (activate.kind === 'open' && onOpenSurface) {
        event.preventDefault();
        onOpenSurface({ href: activate.href, surface: activate.surface });
      }

      recents.record(entry.providerId, entry.item);
      setOpen(false);
    },
    [onOpenSurface, recents, setOpen],
  );

  const activateRow = useCallback(
    (row: EverythingBarRow) => {
      if (row.kind === 'show-more') {
        results.showMore(row.group);
        return;
      }
      if (row.kind === 'error') {
        results.retry(row.providerId);
        return;
      }
      if (row.kind === 'pending') return;

      // The rendered link owns navigation, so the keyboard and the pointer
      // take exactly one path into the consumer's router.
      inputRef.current?.ownerDocument
        .getElementById(optionId(row.key))
        ?.click();
    },
    [optionId, results],
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      results.moveHighlight(1);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      results.moveHighlight(-1);
      return;
    }
    if (event.key === 'Enter') {
      const row = options.find((candidate) => candidate.key === highlightKey);
      if (!row) return;
      event.preventDefault();
      activateRow(row);
    }
  };

  const renderRow = (row: EverythingBarRow) => {
    const highlighted = row.key === highlightKey;

    if (row.kind === 'pending') {
      return (
        <div key={row.key} role="presentation" className={messageRowVariants}>
          <LoaderCircle
            aria-hidden
            className={cx(
              'size-4 shrink-0',
              shouldReduceMotion ? undefined : 'animate-spin',
            )}
          />
          {labels.pending}
        </div>
      );
    }

    if (row.kind !== 'item') {
      const RowIcon = row.kind === 'show-more' ? Ellipsis : TriangleAlert;
      return (
        // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- keys reach the option through the combobox input's aria-activedescendant; the option itself is never focused.
        <div
          key={row.key}
          id={optionId(row.key)}
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an ARIA combobox option; a native <option> cannot hold the icon and label layout.
          role="option"
          aria-selected={highlighted}
          tabIndex={-1}
          data-highlighted={highlighted ? '' : undefined}
          className={rowVariants({
            highlighted,
            motion: !shouldReduceMotion,
          })}
          onClick={() => activateRow(row)}
        >
          <span className={iconVariants()}>
            <RowIcon aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            {row.kind === 'show-more' ? labels.showMore : labels.error}
          </span>
        </div>
      );
    }

    const { entry } = row;
    const { activate } = entry.item;
    const isExternal = activate.kind === 'external';
    const ItemIcon = entry.item.icon ?? defaultGroupIcons[entry.item.group];

    const content = (
      <>
        <span className={iconVariants({ tone: entry.item.group })}>
          <ItemIcon aria-hidden className={inlineIconClass(ItemIcon)} />
        </span>
        <span className="min-w-0 flex-1">
          {/* A study or team name takes its own direction, on the interface
              side, like translated labels do. */}
          <span dir="auto" className="text-match-parent block truncate">
            {segmentLabel(entry.item.label, entry.ranges).map(
              (segment, index) => (
                <Fragment key={index}>
                  {segment.matched ? (
                    // Underlined rather than filled: a highlight block fights
                    // the row's own selected wash, and the accent rule reads
                    // the same in both states.
                    <mark className="border-primary-ink border-b-2 bg-transparent text-inherit">
                      {segment.text}
                    </mark>
                  ) : (
                    segment.text
                  )}
                </Fragment>
              ),
            )}
          </span>
          {entry.item.context ? (
            <span
              dir="auto"
              className="text-match-parent block truncate text-xs font-normal text-current/60"
            >
              {entry.item.context}
            </span>
          ) : null}
        </span>
        {entry.item.chordHint ? (
          <Kbd
            keys={entry.item.chordHint}
            label={labels.chordHint(entry.item.chordHint)}
            className="shrink-0 font-normal"
          />
        ) : null}
        {isExternal ? (
          <ArrowUpRight
            aria-hidden
            className="size-4 shrink-0 text-current/60"
          />
        ) : null}
      </>
    );

    return cloneElement(
      renderLink({
        'href': activate.href,
        'children': content,
        'className': rowVariants({
          highlighted,
          motion: !shouldReduceMotion,
        }),
        'id': optionId(row.key),
        'role': 'option',
        'aria-selected': highlighted,
        'tabIndex': -1,
        'onClick': (event) => activateItem(entry, event),
        'target': isExternal ? '_blank' : undefined,
        'rel': isExternal ? 'noreferrer' : undefined,
        'data-highlighted': highlighted ? '' : undefined,
      }),
      { key: row.key },
    );
  };

  const hasRows = results.sections.length > 0;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          resolvedPlatform === 'mac' ? labels.triggerMac : labels.triggerOther
        }
        className={inputFieldControlVariants({
          size: 'md',
          state: 'normal',
          className: cx('w-full cursor-pointer', className),
        })}
      >
        <Search aria-hidden />
        <span className="text-input-contrast/50 min-w-0 grow basis-0 text-start italic">
          {labels.triggerPlaceholder}
        </span>
        {/* The button's own label already names this binding, so the cap is
            the visual half of the same statement, not a second one. */}
        <Kbd
          aria-hidden
          keys={resolvedPlatform === 'mac' ? '⌘K' : 'Ctrl+K'}
          className="pointer-events-none shrink-0"
        />
      </button>

      <Modal open={open} onOpenChange={setOpen}>
        <ModalPopup
          key="everything-bar-popup"
          aria-label={labels.dialog}
          initialFocus={inputRef}
          className="fixed top-[8vh] left-1/2 w-[44rem] max-w-[calc(100vw-3rem)] -translate-x-1/2 bg-transparent shadow-none outline-none"
        >
          <MotionSurface
            floating
            noContainer
            spacing="none"
            shadow="lg"
            className="@container flex max-h-[70vh] flex-col overflow-hidden"
          >
            <header className="shrink-0 px-4 pt-4 pb-2">
              <InputField
                ref={inputRef}
                // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- InputField renders an <input>; the role makes it the ARIA combobox for the results list.
                role="combobox"
                aria-expanded
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={
                  highlightKey === null ? undefined : optionId(highlightKey)
                }
                aria-label={labels.searchLabel}
                placeholder={labels.searchPlaceholder}
                value={query}
                onChange={(value) => {
                  setQuery(value ?? '');
                  // A new query re-anchors the highlight on the first result;
                  // only late results for the SAME query preserve it.
                  results.setHighlightKey(null);
                }}
                onKeyDown={handleKeyDown}
                prefixComponent={<Search aria-hidden />}
                className="w-full"
              />
            </header>

            {/* No edge fade: the highlighted row can sit against either
                edge, and a mask would dim the one thing the list is drawing
                attention to. */}
            {/* The scrolling viewport IS the listbox. Focus never leaves the
                search input — the arrow keys move `aria-activedescendant` and
                the highlighted row scrolls into view — so the list is not a
                tab stop of its own, and it is the combobox's popup, which is
                how an audit knows the region needs no keyboard access of its
                own. */}
            <ScrollArea
              fade={false}
              tabIndex={-1}
              id={listId}
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- the combobox's results popup; <select> and <datalist> cannot hold grouped, rich results.
              role="listbox"
              aria-label={labels.results}
              viewportClassName={cx('px-2', hasRows ? 'pb-2' : 'py-0')}
            >
              {results.sections.map((section) => {
                const headingId = `${baseId}-section-${section.id}`;
                const heading =
                  section.id === 'recents'
                    ? labels.recents
                    : section.id === 'other'
                      ? null
                      : labels.groups[section.id];

                if (heading === null) {
                  return (
                    <Fragment key={section.id}>
                      {section.rows.map(renderRow)}
                    </Fragment>
                  );
                }

                return (
                  <div
                    key={section.id}
                    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an option group inside the ARIA listbox, where a <fieldset> is not allowed.
                    role="group"
                    aria-labelledby={headingId}
                    className="flex flex-col pb-1"
                  >
                    <div
                      id={headingId}
                      role="presentation"
                      className="px-3 pt-3 pb-1 text-xs font-semibold tracking-wide text-current/60 uppercase"
                    >
                      {heading}
                    </div>
                    {section.rows.map(renderRow)}
                  </div>
                );
              })}
            </ScrollArea>
            {/* Outside the listbox, which may hold only options and groups. */}
            {!hasRows && !results.isEmptyQuery ? (
              <p className={cx(messageRowVariants, 'mx-2 mb-2')}>
                {labels.noResults}
              </p>
            ) : null}

            <output aria-live="polite" className="sr-only">
              {announcement}
            </output>

            <footer className="flex shrink-0 flex-wrap items-center gap-4 border-t border-current/10 px-4 py-2 text-xs text-current/60">
              <span className="flex items-center gap-1.5">
                <Kbd keys={['↑', '↓']} label={labels.footerNavigateKeys} />
                {labels.footerNavigate}
              </span>
              <span className="flex items-center gap-1.5">
                <Kbd keys="↵" label={labels.footerSelectKeys} />
                {labels.footerSelect}
              </span>
              <span className="flex items-center gap-1.5">
                <Kbd keys="Esc" />
                {labels.footerClose}
              </span>
            </footer>
          </MotionSurface>
        </ModalPopup>
      </Modal>
    </>
  );
}
