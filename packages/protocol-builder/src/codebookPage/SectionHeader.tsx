import { ChevronDown, ChevronRight } from 'lucide-react';
import { Fragment, type ReactNode, useLayoutEffect, useRef } from 'react';

import Surface from '@codaco/fresco-ui/layout/Surface';
import { TableCell, TableRow } from '@codaco/fresco-ui/Table';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { cx } from '@codaco/fresco-ui/utils/cva';

import type { CodebookSection } from './codebookSections.ts';
import { useSectionElementIds } from './sectionElements.ts';
import { SectionIcon } from './SectionIcon.tsx';

type SectionHeaderProps = Readonly<{
  section: CodebookSection;
  columnCount: number;
  /** Whether the section is open, and what closes and opens it. */
  expanded: boolean;
  onToggle: () => void;
  /**
   * Whether the name stays under the column headings: only that of the
   * section that has scrolled up to them, because the name line of an earlier
   * one can be taller and would show below it.
   */
  pinned: boolean;
  highlighted: boolean;
  /** What the section is, one phrase each. */
  summary: readonly string[];
  /** The last of those phrases: what uses the section. */
  usage?: ReactNode;
  /** The buttons at the end of the name line. */
  actions?: ReactNode;
}>;

const SEPARATOR = ' · ';

/**
 * The heading of a section of the codebook, which stays in view while its rows
 * scroll. A cell is sticky, because a row of the table cannot be.
 */
const SectionHeader = ({
  section,
  columnCount,
  expanded,
  onToggle,
  pinned,
  highlighted,
  summary,
  usage,
  actions,
}: SectionHeaderProps) => {
  const { sectionElementId, sectionControlId } = useSectionElementIds();
  const controlId = sectionControlId(section.key);
  // Mixed with the surface, because the rows pass under the name line.
  const highlight =
    highlighted &&
    'bg-[color-mix(in_oklab,var(--selected)_35%,var(--surface))]';

  // How tall the name line is, for the rows that are scrolled clear of it.
  const nameLine = useRef<HTMLTableCellElement>(null);
  useLayoutEffect(() => {
    const cell = nameLine.current;
    const table = cell?.closest('table');
    if (!pinned || !cell || !table) return undefined;
    const observer = new ResizeObserver(() => {
      table.style.setProperty(
        '--codebook-name-line-height',
        `${cell.offsetHeight}px`,
      );
    });
    observer.observe(cell);
    return () => observer.disconnect();
  }, [pinned]);

  return (
    <TableRow className="h-auto border-t border-b-0 transition-none">
      <TableCell
        ref={nameLine}
        colSpan={columnCount}
        className={cx(
          'w-auto p-0 whitespace-normal',
          pinned &&
            // Not in a window too short to leave room for rows under it, or so
            // narrow that the name line takes several lines.
            '[@media(min-height:38rem)_and_(min-width:40rem)]:sticky [@media(min-height:38rem)_and_(min-width:40rem)]:top-[calc(var(--protocol-builder-covered-top,0px)+var(--codebook-headings-height)-1px)] [@media(min-height:38rem)_and_(min-width:40rem)]:z-2 [@media(min-height:38rem)_and_(min-width:40rem)]:[&_*]:scroll-mt-0!',
        )}
      >
        <Surface
          noContainer
          spacing="none"
          shadow="none"
          className={cx(
            'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-none px-4 py-2.5',
            highlight,
          )}
        >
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
                {index > 0 && SEPARATOR}
                <bdi>{phrase}</bdi>
              </Fragment>
            ))}
            {usage !== undefined && (
              <>
                {SEPARATOR}
                {usage}
              </>
            )}
          </p>
          {actions !== undefined && (
            <div className="ms-auto flex flex-wrap justify-end gap-2">
              {actions}
            </div>
          )}
        </Surface>
      </TableCell>
    </TableRow>
  );
};

export default SectionHeader;
