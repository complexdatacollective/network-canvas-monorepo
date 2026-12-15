'use client';
import { Loader2, Search, X } from 'lucide-react';
import {
  type Ref,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import { commonMessages } from '@codaco/app-i18n/common';
import { useAppIntl } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';
import { Collection } from '@codaco/fresco-ui/collection/components/Collection';
import { ListLayout } from '@codaco/fresco-ui/collection/layout/ListLayout';
import type { ItemProps } from '@codaco/fresco-ui/collection/types';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import { usePortalContainer } from '@codaco/fresco-ui/PortalContainer';
import {
  defineToolbarChild,
  ToolbarIconButton,
  ToolbarPopover,
} from '@codaco/fresco-ui/SegmentedToolbar';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { runtimeMessages } from '../../i18n/runtimeMessages';
import { interfaceMessages } from '../messages';
import {
  type Suggestion,
  type UseGeospatialSearchProps,
  useGeospatialSearch,
} from './useGeospatialSearch';

// Wrapper type that extends Suggestion with the required Record constraint
type SuggestionItem = Suggestion & Record<string, unknown>;

// Prevent blur when clicking suggestions (fixes race condition)
const preventBlur = (e: React.MouseEvent) => e.preventDefault();

/**
 * A status is the words of a search's outcome (the protocol's
 * `search.searchNoMatch`, or `geospatial.searchFailed`), or the one message
 * built with a place.
 */
type SearchStatus = { text: string; english?: true };

type GeospatialSearchProps = UseGeospatialSearchProps & {
  ref?: Ref<HTMLButtonElement>;
};

/**
 * The map toolbar's search button, with the search field and its suggestions
 * in a popover above it. Render it as a direct child of the map's
 * `SegmentedToolbar`.
 */
function GeospatialSearch({
  ref,
  accessToken,
  map,
  proximity,
  resetKey,
  onSearchPerformed,
}: GeospatialSearchProps) {
  const intl = useAppIntl();
  const searchLabelText = intl.formatMessage(commonMessages.search);
  const noMatchText = intl.formatMessage(runtimeMessages.noSearchMatch);
  const failedText = intl.formatMessage(interfaceMessages.searchFailed);
  const [isOpen, setIsOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<SearchStatus | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const portalContainer = usePortalContainer();
  const statusContainer =
    portalContainer ?? (typeof document === 'undefined' ? null : document.body);

  // Stable ID for ARIA association between input and listbox
  const listboxId = useId();

  const {
    query,
    handleQueryChange,
    suggestions,
    isLoading,
    searchFailed,
    handleSelect,
    clear,
  } = useGeospatialSearch({
    accessToken,
    map,
    proximity,
    resetKey,
    onSearchPerformed,
  });

  // Layout inside component with useMemo to avoid shared instance issues
  const layout = useMemo(() => new ListLayout<SuggestionItem>({ gap: 0 }), []);

  /**
   * Tear the panel's state down. Deliberately does NOT touch focus.
   *
   * This also runs when the popover closes because focus left it or a press
   * landed outside it, where focus is already on its way to somewhere the
   * participant chose. A `.focus()` issued during `focusout` BEATS the
   * browser's pending focus move in Chrome, so restoring focus here would
   * bounce Tab backwards onto the toggle — and wipe the query on the way — and
   * would steal the click from whichever map control was just pressed. Focus
   * restoration belongs to the intentional closes: the popover returns it on
   * Escape, and `closeSearch` below on a selection.
   */
  const resetField = useCallback(() => {
    setIsOpen(false);
    clear();
  }, [clear]);

  /**
   * Which selection the live region is currently speaking for.
   *
   * A selection announces when its `retrieve()` settles, which is a network
   * round trip after the panel has already closed — so a participant who picks
   * a place, reopens search and picks another has two in flight at once, and
   * they can settle in either order. Without this, the slower FIRST one lands
   * last and tells them the map moved to the place they changed their mind
   * about; the same stale settlement can arrive after `resetKey` has moved the
   * whole search on to another node, announcing a place that has nothing to do
   * with what is on screen. Each selection takes the next generation and only
   * speaks if it is still the current one.
   */
  const selectionGenerationRef = useRef(0);

  // Moving to another node supersedes any selection still in flight: whatever
  // it would say is about a map the participant has left.
  useEffect(() => {
    selectionGenerationRef.current += 1;
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a new `resetKey` is the event this marks; its value is not needed
  }, [resetKey]);

  /**
   * Close the panel because a suggestion was picked, and hand focus back to
   * the toggle that opened it.
   *
   * The `[role="option"]` holding focus unmounts with the panel, which would
   * leave focus on `<body>` with the sequential-focus starting point parked
   * where the option had been, so the next Tab would resume AFTER the toggle
   * and land on the zoom controls.
   */
  const closeSearch = useCallback(() => {
    resetField();
    buttonRef.current?.focus();
  }, [resetField]);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (open) {
        setIsOpen(true);
      } else {
        resetField();
      }
    },
    [resetField],
  );

  const handleClear = useCallback(() => {
    setStatusMessage(null);
    clear();
    inputRef.current?.focus();
  }, [clear]);

  /**
   * The status describes the OUTCOME of the last search, so a new query makes
   * it stale. Clearing it first also means a repeated outcome — two empty
   * searches in a row — changes the region's content twice and is announced
   * again, rather than sitting there unchanged and silent.
   */
  const handleSearchQueryChange = useCallback(
    (value: string | undefined) => {
      setStatusMessage(null);
      handleQueryChange(value);
    },
    [handleQueryChange],
  );

  const handleInputKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'ArrowDown' && suggestions.length > 0) {
        // Move focus to the first suggestion
        e.preventDefault();
        const firstOption = panelRef.current?.querySelector('[role="option"]');
        if (firstOption instanceof HTMLElement) {
          firstOption.focus();
        }
      } else if (e.key === 'ArrowUp' && suggestions.length > 0) {
        // Move focus to the last suggestion
        e.preventDefault();
        const options = panelRef.current?.querySelectorAll('[role="option"]');
        const lastOption = options?.[options.length - 1];
        if (lastOption instanceof HTMLElement) {
          lastOption.focus();
        }
      }
    },
    [suggestions.length],
  );

  // Memoized extractors following Collection patterns
  const keyExtractor = useCallback(
    (item: SuggestionItem) => item.mapbox_id,
    [],
  );

  const textValueExtractor = useCallback(
    (item: SuggestionItem) => item.name,
    [],
  );

  /**
   * Click handler factory - returns a handler for each suggestion.
   *
   * The panel closes and focus returns immediately; the announcement lands
   * when the retrieve settles. Waiting for the network before closing would
   * leave the participant holding an open panel on a slow connection, and an
   * open one on failure.
   */
  const handleSuggestionClick = useCallback(
    (suggestion: SuggestionItem) => () => {
      const generation = (selectionGenerationRef.current += 1);
      const announce = async () => {
        const outcome = await handleSelect(suggestion);
        // A newer selection, or a move to another node, has taken over since
        // this one was made. Saying anything now would describe a map the
        // participant is no longer looking at.
        if (selectionGenerationRef.current !== generation) return;
        setStatusMessage(
          outcome === 'moved'
            ? { text: `Map moved to ${suggestion.name}.`, english: true }
            : {
                text: 'Search could not be completed. Try again in a moment.',
                english: true,
              },
        );
      };
      void announce();
      closeSearch();
    },
    [handleSelect, closeSearch],
  );

  // KeyDown handler factory for suggestions
  const handleSuggestionKeyDown = useCallback(
    (item: SuggestionItem) => (e: React.KeyboardEvent) => {
      const clickHandler = handleSuggestionClick(item);

      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        clickHandler();
      } else if (e.key === 'ArrowUp') {
        // Check if this is the first option - if so, return to input
        const options = panelRef.current?.querySelectorAll('[role="option"]');
        const firstOption = options?.[0];
        if (e.currentTarget === firstOption) {
          e.preventDefault();
          inputRef.current?.focus();
        }
        // Otherwise let Collection handle navigation
      } else if (e.key === 'ArrowDown') {
        // Check if this is the last option - if so, cycle to input
        const options = panelRef.current?.querySelectorAll('[role="option"]');
        const lastOption = options?.[options.length - 1];
        if (e.currentTarget === lastOption) {
          e.preventDefault();
          inputRef.current?.focus();
        }
        // Otherwise let Collection handle navigation
      }
    },
    [handleSuggestionClick],
  );

  // Memoized renderItem following OneToManyDyadCensus pattern
  const renderItem = useCallback(
    (item: SuggestionItem, itemProps: ItemProps) => (
      <div
        {...itemProps}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- ARIA combobox popup: a native <option> cannot hold the two-line suggestion layout.
        role="option"
        aria-selected={false}
        tabIndex={0}
        onMouseDown={preventBlur}
        onClick={handleSuggestionClick(item)}
        onKeyDown={handleSuggestionKeyDown(item)}
        className={cx(
          'flex cursor-pointer flex-col gap-0.5 px-3 py-2',
          'transition-colors outline-none',
          'hover:bg-accent/10 data-focused:bg-accent/10',
        )}
      >
        <span className="text-sm">{item.name}</span>
        {item.place_formatted && (
          <span className="text-xs">{item.place_formatted}</span>
        )}
      </div>
    ),
    [handleSuggestionClick, handleSuggestionKeyDown],
  );

  /**
   * A query that has finished searching without producing a list. Kept
   * distinct from "not searching yet" so the participant is told the search
   * ran, instead of being left with a panel that shows nothing at all and says
   * nothing either — and split by WHY it produced nothing, because a request
   * that never reached Mapbox has not established that anything failed to
   * match.
   */
  const hasSettledEmpty =
    query.trim().length > 0 && !isLoading && suggestions.length === 0;
  const settledMessage = !hasSettledEmpty
    ? null
    : searchFailed
      ? failedText
      : noMatchText;

  // A settled outcome joins the live region as soon as the search settles.
  // Adopted during render rather than copied in by an effect, so it is
  // announced in the same commit that stops showing suggestions.
  //
  // It is adopted INTO `statusMessage` rather than read ahead of it: the
  // region is forward-only. Rendering `settledMessage ?? statusMessage`
  // instead would make a query that starts matching again revert the region to
  // whatever the last selection said — and a polite region announces on
  // change, so the participant would hear a place they moved to minutes ago
  // read back at them mid-typing.
  //
  // Seeded `null` so a first render that has already settled still announces,
  // which is what the effect's mount run did.
  const [lastSettledMessage, setLastSettledMessage] =
    useState<typeof settledMessage>(null);
  if (lastSettledMessage !== settledMessage) {
    setLastSettledMessage(settledMessage);
    if (settledMessage) {
      setStatusMessage({ text: settledMessage });
    }
  }

  const showSuggestions =
    suggestions.length > 0 || isLoading || hasSettledEmpty;

  return (
    <>
      {/*
        Always mounted, outside the popover, message or not. A screen reader
        only announces changes to a region it was already observing, so a
        region that arrives with its first message is announced late or not at
        all — and one living inside the popover would be torn down by the very
        selection it needs to report. It is portalled because this component's
        place in the toolbar is its button's.
      */}
      {statusContainer &&
        createPortal(
          <div
            aria-live="polite"
            aria-atomic="true"
            className="sr-only"
            data-testid="geospatial-search-status"
          >
            {statusMessage &&
              (statusMessage.english ? (
                <span lang="en">{statusMessage.text}</span>
              ) : (
                statusMessage.text
              ))}
          </div>,
          statusContainer,
        )}

      <ToolbarPopover
        ref={ref}
        open={isOpen}
        onOpenChange={handleOpenChange}
        trigger={
          <ToolbarIconButton
            ref={buttonRef}
            icon={<Search />}
            aria-label={isOpen ? 'Close search' : 'Search location'}
            tooltip={false}
            data-testid="geospatial-search-toggle"
          />
        }
        contentProps={{
          'side': 'top',
          'align': 'start',
          'spacing': 'none',
          'initialFocus': inputRef,
          'aria-label': 'Search location',
          'className': 'w-sm',
        }}
      >
        {/* The suggestions sit above the field, so the field stays beside the
            button that opened it. */}
        <div ref={panelRef} className="flex flex-col-reverse">
          <div className="p-2">
            <InputField
              ref={inputRef}
              type="text"
              placeholder={searchLabelText}
              value={query}
              onChange={handleSearchQueryChange}
              onKeyDown={handleInputKeyDown}
              data-testid="geospatial-search-input"
              // ARIA combobox attributes
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- InputField renders an <input>; the role makes it the ARIA combobox for the suggestion popup.
              role="combobox"
              aria-expanded={showSuggestions}
              aria-controls={listboxId}
              aria-autocomplete="list"
              aria-haspopup="listbox"
              suffixComponent={
                query ? (
                  <IconButton
                    icon={<X />}
                    variant="text"
                    size="sm"
                    onClick={handleClear}
                    aria-label="Clear search"
                    lang="en"
                    data-testid="geospatial-search-clear"
                    tabIndex={-1}
                  />
                ) : undefined
              }
            />
          </div>

          {showSuggestions && (
            <div className="border-outline flex max-h-64 flex-col border-b">
              {suggestions.length > 0 ? (
                <Collection
                  id={listboxId}
                  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Mapbox's Suggestion is an object type without an index signature; SuggestionItem only adds the Record<string, unknown> that Collection requires
                  items={suggestions as SuggestionItem[]}
                  layout={layout}
                  keyExtractor={keyExtractor}
                  textValueExtractor={textValueExtractor}
                  selectionMode="none"
                  animate={false}
                  aria-label="Search suggestions"
                  className="flex flex-col p-1"
                  renderItem={renderItem}
                >
                  {(CollectionElements) => CollectionElements}
                </Collection>
              ) : (
                /*
                  Nothing to list yet — but the popup still carries the
                  listbox identity, because the combobox above points
                  `aria-controls` at it for as long as it reports itself
                  expanded. The states with no Collection used to leave
                  that reference dangling.
                */
                <div
                  id={listboxId}
                  // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- ARIA combobox popup (empty or loading state); <select> and <datalist> cannot be styled or announce loading.
                  role="listbox"
                  aria-label="Search suggestions"
                  aria-busy={isLoading || undefined}
                  data-testid="geospatial-search-empty"
                  className={cx(
                    'p-4 text-center text-sm',
                    isLoading && 'italic',
                  )}
                >
                  {isLoading ? (
                    <>
                      <Loader2
                        className="mx-auto size-4 animate-spin"
                        aria-hidden="true"
                      />
                      <span className="sr-only" lang="en">
                        {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English */}
                        {'Loading…'}
                      </span>
                    </>
                  ) : (
                    (settledMessage ?? noMatchText)
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </ToolbarPopover>
    </>
  );
}

export default defineToolbarChild(GeospatialSearch);
