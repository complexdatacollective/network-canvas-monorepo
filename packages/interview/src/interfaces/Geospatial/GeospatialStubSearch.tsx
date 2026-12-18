'use client';

import { Search, X } from 'lucide-react';
import { type Ref, useCallback, useId, useRef, useState } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { useAppIntl } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import {
  defineToolbarChild,
  ToolbarIconButton,
  ToolbarPopover,
} from '@codaco/fresco-ui/SegmentedToolbar';

const STUB_SUGGESTIONS = [
  { id: 'stub-1', name: 'Stub Suggestion 1', place: 'Test City, Test State' },
  { id: 'stub-2', name: 'Stub Suggestion 2', place: 'Test City, Test State' },
  { id: 'stub-3', name: 'Stub Suggestion 3', place: 'Test City, Test State' },
] as const;

type Props = {
  ref?: Ref<HTMLButtonElement>;
};

function GeospatialStubSearch({ ref }: Props) {
  const intl = useAppIntl();
  const listboxId = useId();
  const searchLabelText = intl.formatMessage(commonMessages.search);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const reset = useCallback(() => {
    setIsOpen(false);
    setQuery('');
  }, []);

  /**
   * Mirrors GeospatialSearch's intentional-close rule: picking a suggestion
   * closes the panel AND returns focus to the toggle (the popover itself does
   * so on Escape), so a keyboard assertion written against the real component
   * holds here too.
   *
   * The stub deliberately stops there. It has no map and no Mapbox response,
   * so it has no search outcome to announce — a stubbed "Map moved to …" would
   * assert something the fixture never did.
   */
  const closeSearch = useCallback(() => {
    reset();
    buttonRef.current?.focus();
  }, [reset]);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (open) {
        setIsOpen(true);
      } else {
        reset();
      }
    },
    [reset],
  );

  const handleQueryChange = useCallback((value: string | undefined) => {
    setQuery(value ?? '');
  }, []);

  const handleClear = useCallback(() => {
    setQuery('');
  }, []);

  const showSuggestions = query.trim().length > 0;

  return (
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
      <div className="flex flex-col-reverse">
        <div className="p-2">
          <InputField
            ref={inputRef}
            type="text"
            placeholder={searchLabelText}
            value={query}
            onChange={handleQueryChange}
            data-testid="geospatial-search-input"
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- InputField renders an <input>; the role makes it the ARIA combobox for the suggestion popup.
            role="combobox"
            aria-label={searchLabelText}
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
            <div
              id={listboxId}
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- ARIA combobox popup, as in GeospatialSearch; <select> and <datalist> cannot hold the two-line suggestion layout.
              role="listbox"
              aria-label="Search suggestions"
              className="flex flex-col p-1"
            >
              {STUB_SUGGESTIONS.map((s) => (
                <div
                  key={s.id}
                  // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- ARIA combobox popup: a native <option> cannot hold the two-line suggestion layout.
                  role="option"
                  aria-selected="false"
                  tabIndex={0}
                  onClick={closeSearch}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      closeSearch();
                    }
                  }}
                  className="hover:bg-accent/10 flex cursor-pointer flex-col gap-0.5 px-3 py-2 transition-colors outline-none"
                >
                  <span className="text-sm">{s.name}</span>
                  <span className="text-xs">{s.place}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolbarPopover>
  );
}

export default defineToolbarChild(GeospatialStubSearch);
