import { ChevronDown, ChevronRight } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';

import { TableCell, TableRow } from '@codaco/fresco-ui/Table';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { cx } from '@codaco/fresco-ui/utils/cva';

import type { CodebookSection } from './codebookSections';
import { sectionControlId, sectionElementId } from './sectionElements';
import { SectionIcon } from './SectionIcon';

type SectionHeaderProps = Readonly<{
  section: CodebookSection;
  columnCount: number;
  expanded: boolean;
  onToggle: () => void;
  /** Whether the section is the one that the list of sections marks. */
  current: boolean;
  /**
   * Whether the header stays under the column headings: only that of the
   * section that has scrolled up to them, because the header of an earlier
   * one can be taller and would show below it.
   */
  pinned: boolean;
  highlighted: boolean;
  /** What the section is, one phrase each. */
  summary: readonly string[];
  children?: ReactNode;
}>;

/** The row that names a section of the codebook and closes it. */
const SectionHeader = ({
  section,
  columnCount,
  expanded,
  onToggle,
  current,
  pinned,
  highlighted,
  summary,
  children,
}: SectionHeaderProps) => {
  const controlId = sectionControlId(section.key);
  return (
    <TableRow className="h-auto border-b-0 transition-none hover:bg-transparent">
      <TableCell
        colSpan={columnCount}
        className={cx(
          'w-auto px-3 py-2 whitespace-normal',
          pinned &&
            // Not in a window too short to leave room for rows under it.
            '[@media(min-height:38rem)]:sticky [@media(min-height:38rem)]:top-[calc(var(--architect-nav-height)+2.75rem)] [@media(min-height:38rem)]:z-2',
          current
            ? 'bg-surface-3 text-surface-3-contrast'
            : 'bg-surface-1 text-surface-1-contrast',
          // Mixed with the surface, because the rows pass under this cell.
          highlighted &&
            'bg-[color-mix(in_oklab,var(--warning)_35%,var(--surface))]',
        )}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Heading
            level="h2"
            margin="none"
            className="max-w-full min-w-0 text-lg"
          >
            <button
              id={controlId}
              type="button"
              aria-expanded={expanded}
              aria-controls={sectionElementId(section.key)}
              onClick={onToggle}
              className="focusable flex max-w-full min-w-0 cursor-pointer items-center gap-2 rounded-sm text-start"
            >
              {expanded ? (
                <ChevronDown aria-hidden className="size-4 shrink-0" />
              ) : (
                <ChevronRight
                  aria-hidden
                  className="size-4 shrink-0 rtl:-scale-x-100"
                />
              )}
              <SectionIcon section={section} />
              <span
                dir="auto"
                className="text-match-parent min-w-0 wrap-anywhere"
              >
                {section.name}
              </span>
            </button>
          </Heading>
          <p className="min-w-0 flex-[1_1_16rem] text-sm text-current/70">
            {summary.map((phrase, index) => (
              <Fragment key={phrase}>
                {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- a separator, not words */}
                {index > 0 && ' · '}
                <bdi>{phrase}</bdi>
              </Fragment>
            ))}
          </p>
          <div className="ms-auto flex flex-wrap justify-end gap-1">
            {children}
          </div>
        </div>
      </TableCell>
    </TableRow>
  );
};

export default SectionHeader;
