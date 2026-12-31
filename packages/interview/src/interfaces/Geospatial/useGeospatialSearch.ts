'use client';

import { useSearchBoxCore } from '@mapbox/search-js-react';
import { debounce } from 'es-toolkit';
import type { Map as MapboxMap } from 'mapbox-gl/esm';
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { useProtocolLanguageOrder } from '../../localization/ProtocolLocalizationProvider';
import { getSearchLanguage } from './mapboxLanguage';

// Zoom level when flying to a selected location
const FLY_TO_ZOOM = 14;

// Infer the suggestion type from the SearchBoxCore API to avoid importing
// from @mapbox/search-js-core (which pnpm doesn't hoist to top-level).
type SearchBoxInstance = ReturnType<typeof useSearchBoxCore>;
type SuggestResponse = Awaited<ReturnType<SearchBoxInstance['suggest']>>;
export type Suggestion = SuggestResponse['suggestions'][number];

export type UseGeospatialSearchProps = {
  accessToken: string | null | undefined;
  map: MapboxMap | null;
  proximity?: [number, number];
  /** When this value changes, the search state is reset */
  resetKey?: string | number;
  /**
   * Called once the debounced search query is sent to Mapbox, after the
   * 300ms idle window. The query string itself is intentionally not passed —
   * callers receive only the signal that a search occurred.
   */
  onSearchPerformed?: () => void;
};

/**
 * What selecting a suggestion actually did, so the caller can say so out loud.
 *
 * Derived from whether the camera MOVED — deliberately not from whether
 * `retrieve()` threw. A response carrying no features, or a feature whose
 * geometry is not a point, resolves perfectly happily and moves nothing;
 * announcing "Map moved to …" in that case tells the participant something
 * that did not happen.
 */
export type SelectSuggestionOutcome = 'moved' | 'unavailable';

type UseGeospatialSearchReturn = {
  query: string;
  handleQueryChange: (value: string | undefined) => void;
  suggestions: Suggestion[];
  isLoading: boolean;
  /**
   * The last settled `suggest()` FAILED rather than matching nothing.
   *
   * Same rule as `SelectSuggestionOutcome` above: report what happened. A
   * request that throws — offline (both hosts are offline-first), a rejected
   * token, a rate limit — leaves behind exactly the empty list a genuine
   * zero-result leaves, so a caller reading `suggestions.length === 0` alone
   * would tell the participant their query matched nothing when we have no
   * idea whether it did.
   */
  searchFailed: boolean;
  handleSelect: (suggestion: Suggestion) => Promise<SelectSuggestionOutcome>;
  clear: () => void;
};

// Explicit return-type annotation: without it, tsc infers a type that references
// `SearchBoxSuggestion` from `@mapbox/search-js-core` via a pnpm-mangled path
// that is not portable in the emitted .d.ts.
export const useGeospatialSearch = ({
  accessToken,
  map,
  proximity,
  resetKey,
  onSearchPerformed,
}: UseGeospatialSearchProps): UseGeospatialSearchReturn => {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);

  // UUIDv4 per Mapbox recommendation: https://docs.mapbox.com/api/search/search-box/#get-suggested-results
  // A session is one suggest→retrieve cycle.
  // We rotate the token when a search is explicitly completed, cleared, or reset
  // to avoid unpredictable billing.
  // https://docs.mapbox.com/api/search/search-box/#session-billing
  // Use a state initializer so crypto.randomUUID() is only called once (on mount),
  // not on every render.
  const [initialSessionToken] = useState(() => crypto.randomUUID());
  const sessionTokenRef = useRef(initialSessionToken);

  // Suggestions follow the protocol language the participant is reading, else
  // the next of their browser's languages Search Box has, else English (Search
  // Box's own default). Search Box takes the language per call, so it is sent
  // with every request rather than set once on the client, which would default
  // every call to English.
  const language = getSearchLanguage(useProtocolLanguageOrder());

  // Use the hook from @mapbox/search-js-react
  const searchBox = useSearchBoxCore({
    accessToken: accessToken ?? '',
  });

  // Read by requests that settle after the render they started in.
  const searchBoxRef = useRef(searchBox);
  const onSearchPerformedRef = useRef(onSearchPerformed);
  useLayoutEffect(() => {
    searchBoxRef.current = searchBox;
    onSearchPerformedRef.current = onSearchPerformed;
  });

  const proximityOption = useMemo(
    () => (proximity ? { lng: proximity[0], lat: proximity[1] } : undefined),
    [proximity],
  );

  /**
   * Bumped by every `reset()`. A `suggest()` request already in flight cannot
   * be cancelled — `reset()` can only cancel the debounce timer — so each
   * request remembers the generation it was issued in and drops its response
   * if the field has been reset (or moved to another node via `resetKey`)
   * since. Without this, a slow response repopulates a list the participant
   * has already cleared, and clears the loading state of a query they have
   * since retyped.
   */
  const searchGenerationRef = useRef(0);

  // The debounced fetch for the current token, proximity and language. Built
  // in a layout effect, which also cancels it once a new one replaces it (a
  // new accessToken, proximityOption or language) or the hook unmounts, so a
  // stale debounce timer never updates state with old results. A layout
  // effect, so the old instance is retired in the same synchronous block as
  // the commit that replaces it: a timer that fired before a passive cleanup
  // would read the bumped generation as current and run an old-language
  // request over the re-ask. Null while there is no access token.
  type FetchSuggestions = ReturnType<
    typeof debounce<(value: string) => Promise<void>>
  >;
  const fetchSuggestionsRef = useRef<FetchSuggestions | null>(null);
  useLayoutEffect(() => {
    if (!accessToken) return undefined;

    const fetchSuggestions = debounce(async (value: string) => {
      if (!value.trim()) {
        setSuggestions([]);
        setSearchFailed(false);
        setIsLoading(false);
        return;
      }

      onSearchPerformedRef.current?.();

      const generation = searchGenerationRef.current;
      const isStale = () => generation !== searchGenerationRef.current;

      try {
        const response = await searchBoxRef.current.suggest(value, {
          sessionToken: sessionTokenRef.current,
          proximity: proximityOption,
          language,
        });
        if (isStale()) return;
        setSuggestions(response.suggestions);
        setSearchFailed(false);
      } catch (error) {
        // eslint-disable-next-line no-console -- the participant learns only that the search failed, so the cause is logged
        console.error('Search error:', error);
        if (isStale()) return;
        setSuggestions([]);
        // The empty list this leaves behind is the same one a genuine
        // zero-result leaves, so the failure has to be recorded separately or
        // the caller cannot help but claim nothing matched.
        setSearchFailed(true);
      } finally {
        if (!isStale()) {
          setIsLoading(false);
        }
      }
    }, 300);
    fetchSuggestionsRef.current = fetchSuggestions;

    return () => {
      fetchSuggestions.cancel();
      if (fetchSuggestionsRef.current === fetchSuggestions) {
        fetchSuggestionsRef.current = null;
      }
    };
  }, [accessToken, proximityOption, language]);

  /**
   * The imperative half of a reset: cancel a debounce that has not fired,
   * retire any response still on its way, and start a new Mapbox billing
   * session. None of it touches React state.
   */
  const retireSearch = useCallback(() => {
    fetchSuggestionsRef.current?.cancel();
    searchGenerationRef.current += 1;
    sessionTokenRef.current = crypto.randomUUID();
  }, []);

  const reset = useCallback(() => {
    retireSearch();
    setQuery('');
    setSuggestions([]);
    setSearchFailed(false);
    setIsLoading(false);
  }, [retireSearch]);

  // Suggestions already on screen are in the previous language: drop them, and
  // retire any request still on its way, as `resetKey` does. The query stays,
  // and is asked again in the new language below.
  // This block stays above the `resetKey` one: when a node change and a
  // language change land in the same render, the reset's writes are queued
  // last and win, so the new node starts with no query and nothing loading.
  const [appliedLanguage, setAppliedLanguage] = useState(language);
  if (appliedLanguage !== language) {
    setAppliedLanguage(language);
    setSuggestions([]);
    setSearchFailed(false);
    setIsLoading(query.trim() !== '');
  }

  // Clear state when resetKey changes. The state half is compared during
  // render, so the new node is never painted with the previous node's query
  // and suggestion list still in the field; the side effects stay in the
  // effect below, which — like the `reset()` call it replaces — also runs on
  // mount.
  const [appliedResetKey, setAppliedResetKey] = useState(resetKey);
  if (appliedResetKey !== resetKey) {
    setAppliedResetKey(resetKey);
    setQuery('');
    setSuggestions([]);
    setSearchFailed(false);
    setIsLoading(false);
  }

  // A layout effect, not a passive one. React flushes layout effects in the
  // same synchronous block as the commit, so no microtask can run between the
  // render that clears the state and the bump that retires the request. A
  // passive effect is scheduled on a later task, and a `suggest()` resolving
  // in that gap would still read the old generation as current and repopulate
  // the new node's panel with the previous node's results — the exact race
  // the generation counter exists to close. Declared after the effect that
  // builds the fetch, so on a language change it runs once the new instance
  // is in place (the old one is cancelled by that effect's cleanup).
  useLayoutEffect(() => {
    retireSearch();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a new node or language is the event that retires the search in flight; their values are not needed
  }, [resetKey, language, retireSearch]);

  // Ask again, in the new language, for the query already typed. The first
  // value seen is the language the hook mounted with, which needs no re-ask.
  const askAgain = useEffectEvent(() => {
    if (query.trim()) fetchSuggestionsRef.current?.(query);
  });
  const askedLanguageRef = useRef(language);
  useEffect(() => {
    if (askedLanguageRef.current === language) return;
    askedLanguageRef.current = language;
    askAgain();
  }, [language]);

  const handleQueryChange = useCallback((value: string | undefined) => {
    const safeValue = value ?? '';
    setQuery(safeValue);
    if (safeValue.trim()) {
      setIsLoading(true);
      fetchSuggestionsRef.current?.(safeValue);
    } else {
      setSuggestions([]);
      setSearchFailed(false);
      setIsLoading(false);
    }
  }, []);

  /**
   * Retrieve coordinates and fly to the location, reporting whether the camera
   * actually moved.
   *
   * Only the session TOKEN is rotated once the retrieve settles — a
   * suggest→retrieve cycle is one billable session, and this one is now spent.
   * The whole-field `reset()` this used to call ran AFTER the await, so a
   * selection settling late wiped a query the participant had already typed
   * into a reopened panel. Closing the panel is the caller's job, and it does
   * it synchronously.
   *
   * And it rotates only the token THIS request spent. Closing the panel starts
   * a fresh session of its own, so a participant who selects a result, reopens
   * search and types again is already on a new token by the time this settles —
   * overwriting it there would leave the reopened search's `suggest()` and its
   * eventual `retrieve()` on different tokens, which is two billed sessions for
   * one lookup and not the session pairing Mapbox is being told about.
   */
  const handleSelect = useCallback(
    async (suggestion: Suggestion): Promise<SelectSuggestionOutcome> => {
      if (!accessToken || !map) return 'unavailable';

      const spentToken = sessionTokenRef.current;

      try {
        const result = await searchBoxRef.current.retrieve(suggestion, {
          sessionToken: spentToken,
          language,
        });
        const feature = result.features[0];
        if (feature?.geometry.type !== 'Point') return 'unavailable';

        const [lng, lat] = feature.geometry.coordinates;
        if (lng === undefined || lat === undefined) return 'unavailable';
        map.flyTo({ center: [lng, lat], zoom: FLY_TO_ZOOM });
        return 'moved';
      } catch (error) {
        // eslint-disable-next-line no-console -- the caller learns only that the place is unavailable, so the cause is logged
        console.error('Retrieve error:', error);
        return 'unavailable';
      } finally {
        if (sessionTokenRef.current === spentToken) {
          sessionTokenRef.current = crypto.randomUUID();
        }
      }
    },
    [map, accessToken, language],
  );

  const clear = reset;

  return {
    query,
    handleQueryChange,
    suggestions,
    isLoading,
    searchFailed,
    handleSelect,
    clear,
  };
};
