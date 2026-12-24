import { Plus, Search } from 'lucide-react';
import { type ReactNode, useId } from 'react';

import {
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import { IconButton } from '@codaco/fresco-ui/Button';
import CheckboxField from '@codaco/fresco-ui/form/fields/Checkbox';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import { Label } from '@codaco/fresco-ui/Label';
import Surface from '@codaco/fresco-ui/layout/Surface';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import SectionOutlineItem from '~/components/SectionOutlineItem';

import {
  type CodebookFilter,
  type CodebookSection,
  unusedAttributeCount,
} from './codebookSections';
import { SectionIcon } from './SectionIcon';

const messages = defineMessages({
  search: {
    id: 'architect.codebook.sidebar.search',
    defaultMessage: 'Search the codebook',
    description:
      'Placeholder and name of the search field at the top of the list of sections on the Codebook page of Architect. The field finds node types, edge types, layouts, attributes and the options of attributes. Read by the researcher who designs the protocol.',
  },
  showUnusedOnly: {
    id: 'architect.codebook.codebook.showUnusedOnly',
    defaultMessage: 'Show unused only',
    description:
      'Label of the checkbox at the top of the Codebook page of Architect, read by the researcher. When it is ticked, the page lists only the node types, edge types, variables and layouts that are not in use.',
  },
  participant: {
    id: 'architect.codebook.sidebar.participant',
    defaultMessage: 'Participant',
    description:
      'Heading of the first group in the list of sections on the Codebook page of Architect: the participant (the person being interviewed), whose own attributes the codebook lists. Read by the researcher who designs the protocol.',
  },
  nodeTypes: {
    id: 'architect.codebook.sidebar.nodeTypes',
    defaultMessage: 'Node types',
    description:
      'Heading of the group of node types in the list of sections on the Codebook page of Architect. A node type is a kind of person or thing that participants name, such as Person. Read by the researcher who designs the protocol.',
  },
  edgeTypes: {
    id: 'architect.codebook.sidebar.edgeTypes',
    defaultMessage: 'Edge types',
    description:
      'Heading of the group of edge types in the list of sections on the Codebook page of Architect. An edge type is a kind of relationship between two nodes, such as Friend. Read by the researcher who designs the protocol.',
  },
  layouts: {
    id: 'architect.codebook.sidebar.layouts',
    defaultMessage: 'Layouts',
    description:
      'Heading of the group of layouts in the list of sections on the Codebook page of Architect. A layout is a named set of node positions that participants create on a Sociogram or a Network Composer. Read by the researcher who designs the protocol.',
  },
  createNodeType: {
    id: 'architect.codebook.codebook.createNodeType',
    defaultMessage: 'Create node type',
    description:
      'Button beside the Node Types heading on the Codebook page that opens a dialog for creating a new node type. Create is a verb.',
  },
  createEdgeType: {
    id: 'architect.codebook.codebook.createEdgeType',
    defaultMessage: 'Create edge type',
    description:
      'Button beside the Edge Types heading on the Codebook page that opens a dialog for creating a new edge type. Create is a verb.',
  },
  noNodeTypesYet: {
    id: 'architect.codebook.codebook.noNodeTypesYet',
    defaultMessage: 'No node types yet.',
    description:
      'Message under the Node Types heading on the Codebook page when the protocol has no node types.',
  },
  noEdgeTypesYet: {
    id: 'architect.codebook.codebook.noEdgeTypesYet',
    defaultMessage: 'No edge types yet.',
    description:
      'Message under the Edge Types heading on the Codebook page when the protocol has no edge types.',
  },
  noLayoutsYet: {
    id: 'architect.codebook.layouts.noLayoutsYet',
    defaultMessage:
      'No layouts yet. A layout is created when you choose a new layout on a Sociogram or a Network Composer.',
    description:
      'Message under the Layouts heading on the Codebook page of Architect when the protocol has no layouts. A layout is a named set of node positions. Sociogram and Network Composer are stage types. Read by the researcher who designs the protocol.',
  },
  unused: {
    id: 'architect.codebook.sidebar.unused',
    defaultMessage: '{count, number} unused',
    description:
      'Badge on a node type, an edge type or the participant in the list of sections on the Codebook page of Architect: how many of its attributes nothing in the protocol uses. count is that number, which is at least one. Read by the researcher who designs the protocol.',
  },
});

type Group = Readonly<{
  id: 'ego' | 'node' | 'edge' | 'layout';
  heading: MessageDescriptor;
  /** Says that the codebook has none of these. */
  empty?: MessageDescriptor;
  create?: Readonly<{ entity: 'node' | 'edge'; label: MessageDescriptor }>;
}>;

const GROUPS: readonly Group[] = [
  { id: 'ego', heading: messages.participant },
  {
    id: 'node',
    heading: messages.nodeTypes,
    empty: messages.noNodeTypesYet,
    create: { entity: 'node', label: messages.createNodeType },
  },
  {
    id: 'edge',
    heading: messages.edgeTypes,
    empty: messages.noEdgeTypesYet,
    create: { entity: 'edge', label: messages.createEdgeType },
  },
  { id: 'layout', heading: messages.layouts, empty: messages.noLayoutsYet },
];

const groupOf = (section: CodebookSection): Group['id'] =>
  section.kind === 'layout' ? 'layout' : section.subject.entity;

type CodebookSidebarProps = Readonly<{
  /** The sections that the page lists, narrowed by its filters. */
  sections: readonly CodebookSection[];
  filter: CodebookFilter;
  onFilterChange: (filter: CodebookFilter) => void;
  /** How many attributes of the whole codebook nothing uses. */
  unusedCount: number;
  /** The key of the section being read. */
  current: string | undefined;
  onSelect: (sectionKey: string) => void;
  onCreateType: (entity: 'node' | 'edge') => void;
  readOnly: boolean;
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
  readOnly,
}: CodebookSidebarProps) => {
  const intl = useAppIntl();
  const unusedOnlyId = useId();
  const searching = filter.search.trim() !== '' || filter.unusedOnly;

  return (
    <div className="min-w-0 @min-[60rem]:sticky @min-[60rem]:top-(--architect-nav-height)">
      {/* `noContainer`: the breakpoints here are asked of the page's column,
          not of this card. The card ends above the Feedback button, whose
          toolbar is measured, so that its last entries can be reached, and no
          lower than the page ends, 8rem above the bottom of the window: the
          end of the page would otherwise push the search under the bar. */}
      <Surface
        noContainer
        spacing="xs"
        shadow="sm"
        className="flex flex-col @min-[60rem]:max-h-[calc(var(--architect-route-height,100dvh)-var(--architect-nav-height)-max(8rem,var(--architect-action-toolbar-reach,0px)+0.75rem))]"
      >
        <search className="flex flex-wrap items-center gap-x-6 gap-y-3 @min-[60rem]:flex-col @min-[60rem]:items-stretch">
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
                  {' unused attributes'}
                </span>
              </Badge>
            )}
          </div>
        </search>

        <nav
          aria-label="Codebook sections"
          // Room for the focus outline of an entry, which would be cut off.
          className="-mx-1 mt-3 -mb-1 flex gap-6 overflow-x-auto p-1 @min-[60rem]:min-h-0 @min-[60rem]:flex-col @min-[60rem]:gap-5 @min-[60rem]:overflow-x-hidden @min-[60rem]:overflow-y-auto"
        >
          {GROUPS.map((group) => {
            const entries = sections.filter(
              (section) => groupOf(section) === group.id,
            );
            if (entries.length === 0 && searching) return null;
            return (
              <SidebarGroup
                key={group.id}
                heading={intl.formatMessage(group.heading)}
                action={
                  group.create && (
                    <CreateTypeButton
                      label={intl.formatMessage(group.create.label)}
                      disabled={readOnly}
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
                        <SidebarEntry
                          section={section}
                          current={section.key === current}
                          onSelect={onSelect}
                        />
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
}: Readonly<{ heading: string; action?: ReactNode; children: ReactNode }>) => (
  <section className="shrink-0 @min-[60rem]:shrink">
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
    {children}
  </section>
);

const CreateTypeButton = ({
  label,
  disabled,
  onClick,
}: Readonly<{ label: string; disabled: boolean; onClick: () => void }>) => (
  <Tooltip>
    <TooltipTrigger
      render={
        <IconButton
          variant="text"
          size="sm"
          aria-label={label}
          icon={<Plus aria-hidden />}
          disabled={disabled}
          onClick={onClick}
        />
      }
    />
    <TooltipContent side="inline-end">{label}</TooltipContent>
  </Tooltip>
);

const SidebarEntry = ({
  section,
  current,
  onSelect,
}: Readonly<{
  section: CodebookSection;
  current: boolean;
  onSelect: (sectionKey: string) => void;
}>) => {
  const intl = useAppIntl();
  const unused = section.kind === 'type' ? unusedAttributeCount(section) : 0;
  return (
    <SectionOutlineItem
      onClick={() => onSelect(section.key)}
      current={current ? 'location' : undefined}
    >
      <SectionIcon section={section} />
      <span
        dir="auto"
        className="text-match-parent max-w-60 min-w-0 flex-1 truncate"
      >
        {section.name}
      </span>
      {unused > 0 && (
        <Badge tone="warning" className="shrink-0">
          {intl.formatMessage(messages.unused, { count: unused })}
        </Badge>
      )}
      {section.kind === 'type' && (
        <span className="shrink-0 text-current/70 tabular-nums">
          {intl.formatNumber(
            section.attributes.length + section.dynamicAttributes.length,
          )}
          <span className="sr-only" lang="en">
            {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text */}
            {' attributes'}
          </span>
        </span>
      )}
    </SectionOutlineItem>
  );
};

export default CodebookSidebar;
