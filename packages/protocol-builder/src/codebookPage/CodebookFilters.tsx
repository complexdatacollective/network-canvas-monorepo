import { Search } from 'lucide-react';
import { useId } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import CheckboxField from '@codaco/fresco-ui/form/fields/Checkbox';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import { Label } from '@codaco/fresco-ui/Label';
import { cx } from '@codaco/fresco-ui/utils/cva';

import type { CodebookFilter } from './codebookSections.ts';

const messages = defineMessages({
  search: {
    id: 'protocolBuilder.codebook.sidebar.search',
    defaultMessage: 'Search the codebook',
    description:
      'Placeholder and name of the search field at the top of the Codebook page. The field finds node types, edge types, layouts, attributes and the options of attributes. Read by the researcher who designs the protocol.',
  },
  showUnusedOnly: {
    id: 'protocolBuilder.codebook.codebook.showUnusedOnly',
    defaultMessage: 'Show unused only',
    description:
      'Label of the checkbox at the top of the Codebook page, read by the researcher. When it is ticked, the page lists only the node types, edge types, variables and layouts that are not in use.',
  },
});

export type CodebookFiltersProps = Readonly<{
  filter: CodebookFilter;
  onFilterChange: (filter: CodebookFilter) => void;
  /** How many attributes and layouts of the whole codebook nothing uses. */
  unusedCount: number;
}>;

/** The search field of the Codebook page and its “Show unused only” filter. */
const CodebookFilters = ({
  filter,
  onFilterChange,
  unusedCount,
  className,
}: CodebookFiltersProps & Readonly<{ className?: string }>) => {
  const intl = useAppIntl();
  const unusedOnlyId = useId();
  return (
    <search className={cx('flex flex-wrap items-center gap-y-3', className)}>
      <div className="min-w-60 flex-1">
        <InputField
          type="search"
          size="sm"
          aria-label={intl.formatMessage(messages.search)}
          placeholder={intl.formatMessage(messages.search)}
          prefixComponent={<Search aria-hidden className="size-4" />}
          value={filter.search}
          onChange={(value) =>
            onFilterChange({ ...filter, search: value ?? '' })
          }
        />
      </div>
      <div className="flex items-center gap-2">
        <CheckboxField
          id={unusedOnlyId}
          size="sm"
          value={filter.unusedOnly}
          onChange={(value) =>
            onFilterChange({ ...filter, unusedOnly: Boolean(value) })
          }
        />
        <Label htmlFor={unusedOnlyId} className="cursor-pointer text-sm">
          {intl.formatMessage(messages.showUnusedOnly)}
        </Label>
        {unusedCount > 0 && (
          <Badge tone="warning">
            {intl.formatNumber(unusedCount)}
            <span className="sr-only" lang="en">
              {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text */}
              {' unused attributes and layouts'}
            </span>
          </Badge>
        )}
      </div>
    </search>
  );
};

export default CodebookFilters;
