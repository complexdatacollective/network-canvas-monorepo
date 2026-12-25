'use client';
import { X } from 'lucide-react';
import { parseAsString, useQueryStates } from 'nuqs';
import { useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';

import { nuqsTableUrlKey, useNuqsTable } from './NuqsTableProvider';

type NuqsClearFiltersProps = {
  /**
   * Logical param names (unprefixed) to clear. The provider's `prefix` will
   * be applied to derive the URL keys.
   */
  paramKeys: readonly string[];
  label?: string;
};

/**
 * URL-backed "clear all filters" button for server-fetched tables.
 *
 * Hidden when none of the tracked params are set. Uses a string parser for
 * all keys because the only thing we need to know is presence — the actual
 * parsing for each key lives in its dedicated filter component.
 */
export default function NuqsClearFilters({
  paramKeys,
  label: labelProp,
}: NuqsClearFiltersProps) {
  const intl = useAppIntl();
  const label = labelProp ?? intl.formatMessage(messages.NuqsClearFilterslabel);
  const { prefix, startTransition } = useNuqsTable();

  const parsers = useMemo(() => {
    const entries = paramKeys.map(
      (key) =>
        [key, parseAsString.withOptions({ clearOnDefault: true })] as const,
    );
    return Object.fromEntries(entries);
  }, [paramKeys]);

  const urlKeys = useMemo(() => {
    const entries = paramKeys.map(
      (key) => [key, nuqsTableUrlKey(prefix, key)] as const,
    );
    return Object.fromEntries(entries);
  }, [paramKeys, prefix]);

  const [values, setValues] = useQueryStates(parsers, {
    urlKeys,
    shallow: false,
    startTransition,
  });

  const hasAnyFilter = Object.values(values).some(
    (v) => v !== null && v !== '',
  );
  if (!hasAnyFilter) return null;

  const cleared = Object.fromEntries(paramKeys.map((k) => [k, null])) as Record<
    (typeof paramKeys)[number],
    null
  >;

  return (
    <Button
      size="sm"
      variant="text"
      icon={<X className="size-4" aria-hidden="true" />}
      onClick={() => {
        void setValues(cleared);
      }}
    >
      {label}
    </Button>
  );
}

const messages = defineMessages({
  NuqsClearFilterslabel: {
    id: 'fresco.tableFilters.NuqsClearFilterslabel',
    defaultMessage: 'Clear Filters',
    description:
      'Button in the filter toolbar above dashboard tables (such as the activity feed) that resets all search and filter fields at once.',
  },
});
