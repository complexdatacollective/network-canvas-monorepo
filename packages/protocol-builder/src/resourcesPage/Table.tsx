import {
  ArrowDown as ArrowDropDownIcon,
  ArrowUp as ArrowDropUpIcon,
} from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { cx } from '@codaco/fresco-ui/utils/cva';

const messages = defineMessages({
  toggleSortBy: {
    id: 'protocolBuilder.assets.table.toggleSortBy',
    defaultMessage: 'Toggle SortBy',
    description:
      'Tooltip on a column header of the data table in a resource preview. Clicking the header cycles the table between ascending, descending and unsorted order by that column.',
  },
});

export type TableColumn = {
  Header: string;
  accessor: string;
};

type SortState = {
  id: string;
  desc: boolean;
};

const cellText = (value: unknown): string => {
  if (typeof value === 'string') {
    return value;
  }
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  if (
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  ) {
    return String(value);
  }
  return '';
};

const renderCellValue = (value: unknown): ReactNode => {
  if (typeof value === 'string' || typeof value === 'number') {
    return value;
  }
  if (value === null || value === undefined || typeof value === 'boolean') {
    return null;
  }
  if (Array.isArray(value)) {
    return value.join('');
  }
  return cellText(value);
};

// A column is named by the researcher, so it can share its name with a
// property every object inherits (`constructor`, `toString`): only a value the
// row holds itself is that column's value.
const cellValue = (row: Record<string, unknown>, column: string): unknown =>
  Object.hasOwn(row, column) ? row[column] : undefined;

const getSortIcon = (column: TableColumn, sort: SortState | null) => {
  if (!sort || sort.id !== column.accessor) {
    return null;
  }
  return sort.desc ? <ArrowDropDownIcon /> : <ArrowDropUpIcon />;
};

type TableProps = {
  data: Record<string, unknown>[];
  columns: TableColumn[];
};

const tableClasses = cx(
  'bg-platinum [[data-theme=dark]_&]:bg-surface-2 max-h-[60vh] overflow-auto rounded',
  '[&_td]:min-w-32 [&_th]:min-w-32',
  '[&_th]:text-sm [&_th]:font-semibold [&_th]:tracking-wider [&_th]:break-keep [&_th]:whitespace-nowrap [&_th]:uppercase',
  '[&_th]:px-5 [&_th]:py-2.5 [&_th]:leading-10',
  '[&_th_svg]:text-builder-highlight [&_th_svg]:size-4',
  '[[data-theme=dark]_&]:[&_th:not(:last-child)]:border-e-surface-popover [&_th:not(:last-child)]:border-e-[3px] [&_th:not(:last-child)]:border-e-white',
  '[&_td]:p-5',
  '[[data-theme=dark]_&]:[&_td:not(:last-child)]:border-e-surface-popover [&_td:not(:last-child)]:border-e-[3px] [&_td:not(:last-child)]:border-e-white',
  '[&_tbody>tr:nth-child(odd)>td]:bg-platinum-dark [[data-theme=dark]_&]:[&_tbody>tr:nth-child(odd)>td]:bg-surface-3',
);

const Table = ({ data, columns }: TableProps) => {
  const intl = useAppIntl();
  // Natural collation follows the selected app language, including an already sorted table.
  const collator = useMemo(
    () => new Intl.Collator(intl.locale, { numeric: true }),
    [intl.locale],
  );
  const [sort, setSort] = useState<SortState | null>(null);

  // Cycle: unsorted -> asc -> desc -> unsorted.
  const toggleSort = (id: string) => {
    setSort((current) => {
      if (!current || current.id !== id) {
        return { id, desc: false };
      }
      if (!current.desc) {
        return { id, desc: true };
      }
      return null;
    });
  };

  const sortedRows = useMemo(() => {
    if (!sort) {
      return data;
    }
    const direction = sort.desc ? -1 : 1;
    return data.toSorted(
      (rowA, rowB) =>
        direction *
        collator.compare(
          cellText(cellValue(rowA, sort.id)),
          cellText(cellValue(rowB, sort.id)),
        ),
    );
  }, [data, sort, collator]);

  return (
    <table className={tableClasses}>
      <thead>
        <tr>
          {columns.map((column) => (
            <th
              key={column.accessor}
              aria-sort={
                sort?.id === column.accessor
                  ? sort.desc
                    ? 'descending'
                    : 'ascending'
                  : 'none'
              }
              tabIndex={0}
              onClick={() => toggleSort(column.accessor)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleSort(column.accessor);
                }
              }}
              style={{ cursor: 'pointer' }}
              title={intl.formatMessage(messages.toggleSortBy)}
            >
              <span className="inline-flex items-center gap-1">
                {column.Header}
                {getSortIcon(column, sort)}
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {sortedRows.map((row, rowIndex) => (
          // eslint-disable-next-line react/no-array-index-key
          <tr key={rowIndex}>
            {columns.map((column) => (
              <td key={column.accessor}>
                {renderCellValue(cellValue(row, column.accessor))}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
};

export default Table;
