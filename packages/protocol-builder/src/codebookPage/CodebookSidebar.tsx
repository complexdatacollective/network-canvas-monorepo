import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import Surface from '@codaco/fresco-ui/layout/Surface';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

import SectionOutlineItem from '../stagePage/SectionOutlineItem.tsx';
import CodebookFilters, {
  type CodebookFiltersProps,
} from './CodebookFilters.tsx';
import type { CodebookSection } from './codebookSections.ts';
import SectionEntry from './SectionEntry.tsx';
import { SECTION_GROUPS, sectionGroupOf } from './sectionGroups.ts';
import SectionIconButton from './SectionIconButton.tsx';

export type CodebookSidebarProps = CodebookFiltersProps &
  Readonly<{
    /** The sections that the page lists, narrowed by its filters. */
    sections: readonly CodebookSection[];
    /** The key of the section being read. */
    current: string | undefined;
    onSelect: (sectionKey: string) => void;
    onCreateType: (entity: 'node' | 'edge') => void;
  }>;

/**
 * The Codebook page's filters, and the list of its sections, which moves to
 * the one that is chosen. Beside the table where there is room, staying in
 * view as the page scrolls; above it otherwise, with the sections in a row
 * that scrolls sideways (as `StageSectionOutline` does in the stage editor).
 */
const CodebookSidebar = ({
  sections,
  filter,
  onFilterChange,
  unusedCount,
  current,
  onSelect,
  onCreateType,
}: CodebookSidebarProps) => {
  const intl = useAppIntl();
  const searching = filter.search.trim() !== '' || filter.unusedOnly;

  return (
    <div className="min-w-0 @min-[60rem]:sticky @min-[60rem]:top-(--protocol-builder-covered-top,0px)">
      {/* `noContainer`: the breakpoints here are asked of the page's column,
          not of this card. The card ends above the Feedback button, which
          covers the bottom of the page, so that its last entries can be reached, and no
          lower than the page ends, 8rem above the bottom of the window: the
          end of the page would otherwise push the search under the bar. */}
      <Surface
        noContainer
        spacing="xs"
        shadow="sm"
        className="flex flex-col @min-[60rem]:max-h-[calc(var(--protocol-builder-page-height)-var(--protocol-builder-covered-top,0px)-max(8rem,var(--protocol-builder-covered-bottom,0px)+0.75rem))]"
      >
        <CodebookFilters
          filter={filter}
          onFilterChange={onFilterChange}
          unusedCount={unusedCount}
          className="gap-x-6 @min-[60rem]:flex-col @min-[60rem]:items-stretch"
        />

        <nav
          aria-label="Codebook sections"
          // Room for the focus outline of an entry, which would be cut off.
          className="-mx-1 mt-3 -mb-1 flex gap-6 overflow-x-auto p-1 @min-[60rem]:min-h-0 @min-[60rem]:flex-col @min-[60rem]:gap-5 @min-[60rem]:overflow-x-hidden @min-[60rem]:overflow-y-auto"
        >
          {SECTION_GROUPS.map((group) => {
            const entries = sections.filter(
              (section) => sectionGroupOf(section) === group.id,
            );
            if (entries.length === 0 && (searching || !group.empty))
              return null;
            return (
              <SidebarGroup
                key={group.id}
                heading={group.heading && intl.formatMessage(group.heading)}
                action={
                  group.create && (
                    <SectionIconButton
                      tooltip={intl.formatMessage(group.create.label)}
                      side="inline-end"
                      icon={<Plus aria-hidden />}
                      onClick={() =>
                        group.create && onCreateType(group.create.entity)
                      }
                    />
                  )
                }
              >
                {entries.length === 0 && group.empty ? (
                  <Paragraph
                    emphasis="muted"
                    margin="none"
                    className="max-w-60 px-3 text-sm"
                  >
                    {intl.formatMessage(group.empty)}
                  </Paragraph>
                ) : (
                  <ul className="flex gap-1 @min-[60rem]:flex-col">
                    {entries.map((section) => (
                      <li
                        key={section.key}
                        className="min-w-0 shrink-0 @min-[60rem]:shrink"
                      >
                        <SectionOutlineItem
                          onClick={() => onSelect(section.key)}
                          current={
                            section.key === current ? 'location' : undefined
                          }
                        >
                          <SectionEntry section={section} />
                        </SectionOutlineItem>
                      </li>
                    ))}
                  </ul>
                )}
              </SidebarGroup>
            );
          })}
        </nav>
      </Surface>
    </div>
  );
};

const SidebarGroup = ({
  heading,
  action,
  children,
}: Readonly<{
  heading?: string | undefined;
  action?: ReactNode;
  children: ReactNode;
}>) => (
  // Beside the headed groups in a narrow window, level with their entries.
  <section className="flex shrink-0 flex-col justify-end @min-[60rem]:shrink">
    {heading !== undefined && (
      <div className="mb-1 flex min-h-10 items-center gap-2 ps-3 @min-[60rem]:justify-between">
        <Heading
          level="h2"
          margin="none"
          className="text-sm whitespace-nowrap text-current/70"
        >
          {heading}
        </Heading>
        {action}
      </div>
    )}
    {children}
  </section>
);

export default CodebookSidebar;
