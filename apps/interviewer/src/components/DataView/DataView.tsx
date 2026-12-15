import { useTable } from '@tanstack/react-table';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { type ReactNode, useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import { DataTable } from '@codaco/fresco-ui/DataTable/DataTable';
import { dataTableFeatures } from '@codaco/fresco-ui/DataTable/features';
import { exitTween, springs, stagger } from '@codaco/fresco-ui/motion';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { isCurrentProtocol, type ProtocolWithCounts } from '~/lib/db/types';

import { DataViewToolbar } from './DataViewToolbar';
import { ExportDialog } from './ExportDialog';
import { protocolTotalSteps } from './protocolTotalSteps';
import { useDataViewColumns } from './useDataViewColumns';
import { useDataViewUrlState } from './useDataViewUrlState';
import { useSessionMutations } from './useSessionMutations';
import { useSessionQuery } from './useSessionQuery';
import { useSessionSelection } from './useSessionSelection';

const messages = defineMessages({
  tableLabel: {
    id: 'interviewer.dataView.tableLabel',
    defaultMessage: 'Interviews',
    description:
      'Accessible name of the table listing collected interviews, announced by screen readers when it is reached.',
  },
  allStrongSelectedCountStrongMatchingInterviewsAre: {
    id: 'interviewer.dataView.allStrongSelectedCountStrongMatchingInterviewsAre',
    defaultMessage:
      '{selectedCount, plural, one {The <strong>#</strong> matching interview is selected.} other {All <strong>#</strong> matching interviews are selected.}}',
    description:
      'Banner above the interview table after selection was extended to every interview matching the current filters. selectedCount is that number; strong makes it bold.',
  },
  clearSelection: {
    id: 'interviewer.dataView.clearSelection',
    defaultMessage: 'Clear selection',
    description:
      'Action that deselects interviews without deleting or changing them.',
  },
  allStrongLengthStrongOnThisPage: {
    id: 'interviewer.dataView.allStrongLengthStrongOnThisPage',
    defaultMessage:
      '{length, plural, one {The <strong>#</strong> interview on this page is selected.} other {All <strong>#</strong> on this page are selected.}}',
    description:
      'Banner above the interview table after the checkbox selected every row on the current page. length is the number of rows on the page; strong makes it bold.',
  },
  selectAllTotalCountMatching: {
    id: 'interviewer.dataView.selectAllTotalCountMatching',
    defaultMessage:
      '{totalCount, plural, one {Select the # match →} other {Select all # matching →}}',
    description:
      'Button in the selection banner that extends selection from the current page to all interviews matching the filters. totalCount is the number of matching interviews.',
  },
  loadingInterviews: {
    id: 'interviewer.dataView.loadingInterviews',
    defaultMessage: 'Loading interviews…',
    description:
      'Placeholder shown in the empty interview table while interviews are still being read from the device.',
  },
  noInterviewsMatchThisFilter: {
    id: 'interviewer.dataView.noInterviewsMatchThisFilter',
    defaultMessage: 'No interviews match this filter.',
    description:
      'Placeholder shown in the interview table when a search or filter is active and no interview matches it.',
  },
  noInterviewsRecordedYet: {
    id: 'interviewer.dataView.noInterviewsRecordedYet',
    defaultMessage: 'No interviews recorded yet.',
    description:
      'Placeholder shown in the interview table when no filter is active and the device holds no interviews yet.',
  },
});

type DataViewProps = {
  protocols: ProtocolWithCounts[];
  onReload: () => Promise<void>;
  // Bumped by the parent when sessions change outside this view (e.g.
  // synthetic-data generation/deletion in Settings) so the table re-queries.
  refreshKey?: number;
};

// Rich-text chunk formatter for the selection banner's messages, at module
// scope so it keeps one identity across renders.
const renderStrong = (chunks: ReactNode[]) => <strong>{chunks}</strong>;

const containerVariants = {
  hidden: {},
  visible: {
    transition: {
      when: 'beforeChildren',
      delayChildren: 0.05,
      staggerChildren: 0.6,
    },
  },
  exit: {
    transition: {
      when: 'afterChildren',
      staggerChildren: stagger.tight,
      staggerDirection: -1,
    },
  },
} as const;

const tableVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: springs.settle,
  },
  exit: {
    opacity: 0,
    y: 16,
    transition: exitTween,
  },
} as const;

const bannerVariants = {
  hidden: { opacity: 0, height: 0 },
  visible: {
    opacity: 1,
    height: 'auto',
    transition: { duration: 0.2 },
  },
  exit: { opacity: 0, height: 0, transition: exitTween },
} as const;

export function DataView({ protocols, onReload, refreshKey }: DataViewProps) {
  const intl = useAppIntl();
  // Total interview steps by protocol hash, for the progress column's "step X
  // of Y" label, counted the way the engine that runs the interview counts
  // them (protocolTotalSteps). The protocols themselves are kept for schema 9
  // only: they are what marking an interview unfinished needs, and only a
  // schema 9 interview is reopened here.
  const { totalStepsByHash, currentProtocols } = useMemo(() => {
    const totalSteps = new Map<string, number>();
    const protocolsByHash = new Map<string, CurrentProtocol>();
    for (const protocol of protocols) {
      totalSteps.set(protocol.hash, protocolTotalSteps(protocol));
      if (isCurrentProtocol(protocol)) {
        protocolsByHash.set(protocol.hash, protocol.protocol);
      }
    }
    return {
      totalStepsByHash: totalSteps,
      currentProtocols: protocolsByHash,
    };
  }, [protocols]);

  const protocolOptions = useMemo(() => {
    const names = protocols
      .map((p) => p.name)
      .filter((n): n is string => typeof n === 'string' && n.length > 0);
    const seen = new Set<string>(names);
    const collator = new Intl.Collator(intl.locale);
    return (
      Array.from(seen)
        .toSorted((a, b) => collator.compare(a, b))
        // A protocol's name reads in its own direction.
        .map((name) => ({
          value: name,
          label: { text: name, dir: 'auto' as const },
        }))
    );
  }, [intl.locale, protocols]);

  const {
    columnFilters,
    setColumnFilters,
    globalFilter,
    setGlobalFilter,
    sorting,
    setSorting,
  } = useDataViewUrlState();

  const {
    queryParams,
    filtersKey,
    pagination,
    setPagination,
    loaded,
    rows,
    totalCount,
    pageCount,
    statusCounts,
    pageIds,
    reloadData,
  } = useSessionQuery({ columnFilters, globalFilter, sorting, refreshKey });

  const {
    isSelected,
    toggleRowSelected,
    togglePageSelected,
    expandSelectionToAll,
    clearSelection,
    resolveSelectedIds,
    allOnPageSelected,
    someOnPageSelected,
    selectedCount,
    isAllMatchingSelected,
    showBanner,
  } = useSessionSelection({ filtersKey, pageIds, totalCount, queryParams });

  const {
    exportFlow,
    preparingExport,
    deleting,
    markingUnfinishedId,
    handleExport,
    handleCancelBuild,
    handleDismissExport,
    handleDelete,
    handleMarkUnfinished,
    handleShareReady,
  } = useSessionMutations({
    selectedCount,
    resolveSelectedIds,
    clearSelection,
    onReload,
    reloadData,
  });

  const columns = useDataViewColumns({
    protocolTotalSteps: totalStepsByHash,
    isSelected,
    toggleRowSelected,
    togglePageSelected,
    allOnPageSelected,
    someOnPageSelected,
    markingUnfinishedId,
    mutationsBusy: exportFlow.phase !== 'idle' || preparingExport || deleting,
    canMarkUnfinished: (session) => currentProtocols.has(session.protocolHash),
    onMarkUnfinished: (session) => {
      const protocol = currentProtocols.get(session.protocolHash);
      if (protocol) void handleMarkUnfinished(session, protocol);
    },
  });

  const table = useTable({
    features: dataTableFeatures,
    data: rows,
    columns,
    state: { columnFilters, globalFilter, sorting, pagination },
    getRowId: (row) => row.id,
    manualPagination: true,
    manualSorting: true,
    manualFiltering: true,
    pageCount,
    rowCount: totalCount,
    onColumnFiltersChange: setColumnFilters,
    onGlobalFilterChange: setGlobalFilter,
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    enableSortingRemoval: false,
  });

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="laptop:px-11 flex min-h-0 w-full flex-1 flex-col gap-6 px-6 pt-8 pb-8"
    >
      <DataViewToolbar
        table={table}
        globalFilter={globalFilter}
        onGlobalFilterChange={setGlobalFilter}
        statusCounts={statusCounts}
        protocolOptions={protocolOptions}
        selectedCount={selectedCount}
        exporting={exportFlow.phase !== 'idle' || preparingExport}
        deleting={deleting}
        onExport={() => void handleExport()}
        onDelete={() => void handleDelete()}
      />

      <ExportDialog
        flow={exportFlow}
        onCancelBuild={handleCancelBuild}
        onSave={() => void handleShareReady()}
        onDismiss={handleDismissExport}
      />

      <AnimatePresence initial={false}>
        {showBanner ? (
          <motion.div
            key="select-all-banner"
            variants={bannerVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="bg-sea-green/10 text-text overflow-hidden rounded-lg"
          >
            <div className="font-heading flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
              {isAllMatchingSelected ? (
                <>
                  <span>
                    {intl.formatMessage(
                      messages.allStrongSelectedCountStrongMatchingInterviewsAre,
                      {
                        strong: renderStrong,
                        selectedCount: selectedCount,
                      },
                    )}
                  </span>
                  <Button
                    variant="link"
                    size="sm"
                    onClick={clearSelection}
                    className="font-heading text-sea-green gap-1 font-extrabold tracking-wide uppercase"
                    icon={<X size={14} aria-hidden />}
                  >
                    {intl.formatMessage(messages.clearSelection)}
                  </Button>
                </>
              ) : (
                <>
                  <span>
                    {intl.formatMessage(
                      messages.allStrongLengthStrongOnThisPage,
                      {
                        strong: renderStrong,
                        length: rows.length,
                      },
                    )}
                  </span>
                  <Button
                    variant="link"
                    size="sm"
                    onClick={expandSelectionToAll}
                    className="font-heading text-sea-green font-extrabold tracking-wide uppercase"
                  >
                    {intl.formatMessage(messages.selectAllTotalCountMatching, {
                      totalCount: totalCount,
                    })}
                  </Button>
                </>
              )}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <motion.div
        variants={tableVariants}
        className="flex min-h-0 flex-1 flex-col"
      >
        <DataTable
          table={table}
          aria-label={intl.formatMessage(messages.tableLabel)}
          // The selection lives in `useSessionSelection` (it can span pages
          // that were never fetched), not in the table's `rowSelection`.
          selectedCount={selectedCount}
          bodyScroll
          emptyText={
            !loaded
              ? intl.formatMessage(messages.loadingInterviews)
              : columnFilters.length > 0 || globalFilter.length > 0
                ? intl.formatMessage(messages.noInterviewsMatchThisFilter)
                : intl.formatMessage(messages.noInterviewsRecordedYet)
          }
        />
      </motion.div>
    </motion.div>
  );
}
