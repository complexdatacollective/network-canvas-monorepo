import { ChevronDown, ChevronRight } from 'lucide-react';
import { Fragment, type ReactNode, useLayoutEffect, useRef } from 'react';

import Surface from '@codaco/fresco-ui/layout/Surface';
import { TableCell, TableRow } from '@codaco/fresco-ui/Table';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { cx } from '@codaco/fresco-ui/utils/cva';

import type { CodebookSection } from './codebookSections';
import { sectionControlId, sectionElementId } from './sectionElements';
import { SectionIcon } from './SectionIcon';

type SectionHeaderProps = Readonly<{
  section: CodebookSection;
  columnCount: number;
  /** Closes and opens the section, and whether it is open: for one with rows. */
  toggle?: Readonly<{ expanded: boolean; onToggle: () => void }>;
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
  usage: ReactNode;
  /** The buttons at the end of the name line. */
  actions?: ReactNode;
  /** What else there is to say about the section, under its name line. */
  children?: ReactNode;
}>;

const NAME_CLASS =
  'focusable flex max-w-full min-w-0 items-center gap-2 rounded-sm text-start';

/**
 * The heading of a section of the codebook: its name line, which stays in view
 * while its rows scroll, and its details, which do not. Each part is a cell of
 * its own, because only a cell of the table can be sticky.
 */
const SectionHeader = ({
  section,
  columnCount,
  toggle,
  pinned,
  highlighted,
  summary,
  usage,
  actions,
  children,
}: SectionHeaderProps) => {
  const controlId = sectionControlId(section.key);
  // Mixed with the surface, because the rows pass under the name line.
  const highlight =
    highlighted && 'bg-[color-mix(in_oklab,var(--warning)_35%,var(--surface))]';
  const hasDetails = Boolean(children);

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

  const name = (
    <>
      <SectionIcon section={section} />
      <span dir="auto" className="text-match-parent min-w-0 wrap-anywhere">
        {section.name}
      </span>
    </>
  );
  return (
    <>
      <TableRow className="h-auto border-t border-b-0 transition-none">
        <TableCell
          ref={nameLine}
          colSpan={columnCount}
          className={cx(
            'w-auto p-0 whitespace-normal',
            pinned &&
              // Not in a window too short to leave room for rows under it.
              '[@media(min-height:38rem)]:sticky [@media(min-height:38rem)]:top-[calc(var(--architect-nav-height)+var(--codebook-headings-height)-1px)] [@media(min-height:38rem)]:z-2 [@media(min-height:38rem)]:[&_*]:scroll-mt-0!',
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
              {toggle === undefined ? (
                <span id={controlId} tabIndex={-1} className={NAME_CLASS}>
                  {name}
                </span>
              ) : (
                <button
                  id={controlId}
                  type="button"
                  aria-expanded={toggle.expanded}
                  aria-controls={sectionElementId(section.key)}
                  onClick={toggle.onToggle}
                  className={cx(NAME_CLASS, 'cursor-pointer')}
                >
                  {toggle.expanded ? (
                    <ChevronDown aria-hidden className="size-4 shrink-0" />
                  ) : (
                    <ChevronRight
                      aria-hidden
                      className="size-4 shrink-0 rtl:-scale-x-100"
                    />
                  )}
                  {name}
                </button>
              )}
            </Heading>
            <p className="min-w-0 flex-[1_1_16rem] text-sm text-current/70">
              {summary.map((phrase) => (
                <Fragment key={phrase}>
                  <bdi>{phrase}</bdi>
                  {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- a separator, not words */}
                  {' · '}
                </Fragment>
              ))}
              {usage}
            </p>
            {actions !== undefined && (
              <div className="ms-auto flex flex-wrap justify-end gap-2">
                {actions}
              </div>
            )}
          </Surface>
        </TableCell>
      </TableRow>
      {hasDetails && (
        <TableRow className="h-auto border-b-0 transition-none">
          <TableCell
            colSpan={columnCount}
            className="w-auto p-0 text-sm whitespace-normal"
          >
            <Surface
              noContainer
              spacing="none"
              shadow="none"
              className={cx(
                'flex flex-col items-start gap-3 rounded-none px-4 pt-1 pb-4',
                // The link color is too light for small text on this surface.
                '[--link-underline-active:100%_3px] [--link-underline-rest:100%_1px] [--link:currentColor]',
                highlight,
              )}
            >
              {children}
            </Surface>
          </TableCell>
        </TableRow>
      )}
    </>
  );
};

export default SectionHeader;
