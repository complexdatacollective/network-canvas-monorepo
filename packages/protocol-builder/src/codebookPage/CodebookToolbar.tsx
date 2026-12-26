import { ChevronDown, Plus } from 'lucide-react';
import { Fragment, type ReactNode, useLayoutEffect, useRef } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@codaco/fresco-ui/DropdownMenu';
import Surface from '@codaco/fresco-ui/layout/Surface';

import { hostBarsStyle } from '../fields/hostBars.ts';
import ReadOnlyAddButton from '../host/ReadOnlyAddButton.tsx';
import { useReadOnlyReason } from '../host/ReadOnlyReason.tsx';
import CodebookFilters from './CodebookFilters.tsx';
import type { CodebookSidebarProps } from './CodebookSidebar.tsx';
import SectionEntry from './SectionEntry.tsx';
import { SECTION_GROUPS, sectionGroupOf } from './sectionGroups.ts';

const messages = defineMessages({
  goToSection: {
    id: 'protocolBuilder.codebook.toolbar.goToSection',
    defaultMessage: 'Go to section',
    description:
      'Button above the table on the Codebook page that opens a menu of the sections of the table: the participant, each node type and edge type, the interview and the layouts. The page scrolls to the section that is chosen. Read by the researcher who designs the protocol.',
  },
  createType: {
    id: 'protocolBuilder.codebook.toolbar.createType',
    defaultMessage: 'Create type',
    description:
      'Button above the table on the Codebook page that opens a menu with “Create node type” and “Create edge type”. Create is a verb. Read by the researcher who designs the protocol.',
  },
});

/**
 * The Codebook page's filters, a menu that moves to a section of the table, and
 * a menu that creates a type, in a bar joined to the top of the table
 * (`children`). The bar stays in view above the column headings, except in a
 * window too short or too narrow to leave room for rows under it.
 */
const CodebookToolbar = ({
  sections,
  filter,
  onFilterChange,
  unusedCount,
  current,
  onSelect,
  onCreateType,
  children,
}: CodebookSidebarProps & Readonly<{ children: ReactNode }>) => {
  const intl = useAppIntl();
  const readOnly = useReadOnlyReason();
  const rootRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = rootRef.current;
    const bar = barRef.current;
    if (!root || !bar) return undefined;
    const observer = new ResizeObserver(() => {
      root.style.setProperty(
        '--codebook-toolbar-height',
        `${bar.offsetHeight}px`,
      );
    });
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);
  // Whether the open menu closes because of a choice, which moves the focus to
  // a section or into a dialog. Otherwise it goes back to the button.
  const chose = useRef(false);
  const onOpenChange = (open: boolean) => {
    if (open) chose.current = false;
  };
  const finalFocus = () => !chose.current;

  const groups = SECTION_GROUPS.map((group) => ({
    ...group,
    entries: sections.filter((section) => sectionGroupOf(section) === group.id),
  })).filter(({ entries }) => entries.length > 0);

  return (
    // The host's bars are read under other names, because an element cannot add
    // to a custom property that it inherits.
    <div
      ref={rootRef}
      className="[--codebook-host-bottom:var(--protocol-builder-covered-bottom,0px)] [--codebook-host-top:var(--protocol-builder-covered-top,0px)] [--codebook-toolbar-covers:0px] [@media(min-height:38rem)_and_(min-width:40rem)]:[--codebook-toolbar-covers:calc(var(--codebook-toolbar-height,1px)-1px)]"
    >
      <div
        ref={barRef}
        // `before`: covers the rows that pass above the bar, around the bars
        // of the host, and behind its own round corners. What the host has
        // above the codebook needs `relative z-5` to be over it. The clip takes
        // away the shadow between the bar and the table.
        className="before:bg-background z-4 [clip-path:inset(-100vh_-1rem_0)] [@media(min-height:38rem)_and_(min-width:40rem)]:sticky [@media(min-height:38rem)_and_(min-width:40rem)]:top-(--codebook-host-top) [@media(min-height:38rem)_and_(min-width:40rem)]:before:absolute [@media(min-height:38rem)_and_(min-width:40rem)]:before:-inset-x-3 [@media(min-height:38rem)_and_(min-width:40rem)]:before:-top-(--codebook-host-top) [@media(min-height:38rem)_and_(min-width:40rem)]:before:bottom-0"
      >
        <Surface
          noContainer
          spacing="none"
          shadow="sm"
          maxWidth="none"
          className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-b-none border-b border-current/10 px-4 py-2.5"
        >
          <CodebookFilters
            filter={filter}
            onFilterChange={onFilterChange}
            unusedCount={unusedCount}
            className="flex-[999_1_21.5rem] gap-x-4 [&>:first-child]:min-w-44"
          />
          <div className="flex grow flex-wrap justify-between gap-2 [&>button]:px-4">
            <DropdownMenu onOpenChange={onOpenChange}>
              <DropdownMenuTrigger
                render={
                  <Button
                    size="sm"
                    icon={<ChevronDown aria-hidden />}
                    iconPosition="right"
                    disabled={groups.length === 0}
                  >
                    {intl.formatMessage(messages.goToSection)}
                  </Button>
                }
              />
              <DropdownMenuContent align="end" finalFocus={finalFocus}>
                {groups.map(({ id, heading, entries }, index) => (
                  <Fragment key={id}>
                    {index > 0 && <DropdownMenuSeparator />}
                    <DropdownMenuGroup>
                      {heading && (
                        <DropdownMenuLabel>
                          {intl.formatMessage(heading)}
                        </DropdownMenuLabel>
                      )}
                      {entries.map((section) => (
                        <DropdownMenuItem
                          key={section.key}
                          aria-current={
                            section.key === current ? 'location' : undefined
                          }
                          className="aria-[current=location]:bg-selected/12 relative"
                          onClick={() => {
                            chose.current = true;
                            onSelect(section.key);
                          }}
                        >
                          <SectionEntry section={section} />
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuGroup>
                  </Fragment>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {readOnly === undefined ? (
              <DropdownMenu onOpenChange={onOpenChange}>
                <DropdownMenuTrigger
                  render={
                    <Button size="sm" icon={<Plus aria-hidden />}>
                      {intl.formatMessage(messages.createType)}
                    </Button>
                  }
                />
                <DropdownMenuContent align="end" finalFocus={finalFocus}>
                  {SECTION_GROUPS.map(
                    ({ create }) =>
                      create && (
                        <DropdownMenuItem
                          key={create.entity}
                          onClick={() => {
                            chose.current = true;
                            onCreateType(create.entity);
                          }}
                        >
                          {intl.formatMessage(create.label)}
                        </DropdownMenuItem>
                      ),
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <ReadOnlyAddButton
                variant="default"
                label={intl.formatMessage(messages.createType)}
                onClick={() => undefined}
              />
            )}
          </div>
        </Surface>
      </div>
      <div
        style={hostBarsStyle({
          top: 'calc(var(--codebook-host-top) + var(--codebook-toolbar-covers))',
          bottom: 'var(--codebook-host-bottom)',
        })}
      >
        {children}
      </div>
    </div>
  );
};

export default CodebookToolbar;
