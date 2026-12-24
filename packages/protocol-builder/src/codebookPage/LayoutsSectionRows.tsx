import { Plus, Trash2 } from 'lucide-react';
import { type ReactNode, useId } from 'react';

import {
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import { NativeLink } from '@codaco/fresco-ui/NativeLink';
import { TableBody, TableCell, TableRow } from '@codaco/fresco-ui/Table';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

import type { LayoutWithUsage } from '../display/codebookUsage.ts';
import { useReadOnlyReasonId } from '../host/ReadOnlyReason.tsx';
import {
  describeUsage,
  Nothing,
  RowDetails,
  RowFrame,
} from './AttributeRows.tsx';
import {
  type LayoutsSection,
  stagesAmong,
  typeSectionKey,
} from './codebookSections.ts';
import { DetailList, DetailRow } from './DetailList.tsx';
import { useSectionElementIds } from './sectionElements.ts';
import SectionHeader from './SectionHeader.tsx';
import type { SectionRowsProps } from './TypeSectionRows.tsx';
import { UsageLinks } from './UsageLinks.tsx';
import type { CodebookColumn } from './useCodebookColumns.ts';
import { deletionMessages } from './useCodebookDeletion.tsx';

const messages = defineMessages({
  count: {
    id: 'protocolBuilder.codebook.layouts.count',
    defaultMessage: '{count, plural, one {# layout} other {# layouts}}',
    description:
      'How many layouts the protocol has, after the name of the section “Layouts” on the Codebook page. A layout is a named set of node positions. Read by the researcher who designs the protocol.',
  },
  add: {
    id: 'protocolBuilder.codebook.layouts.add',
    defaultMessage: 'Add layout',
    description:
      'Button in the heading of the section “Layouts” on the Codebook page that opens a window for adding a layout. A layout is a named set of node positions. Add is a verb. Read by the researcher who designs the protocol.',
  },
  none: {
    id: 'protocolBuilder.codebook.layouts.none',
    defaultMessage: 'No layouts yet.',
    description:
      'Shown in place of the rows of the section “Layouts” on the Codebook page when the protocol has no layouts. A layout is a named set of node positions. Read by the researcher who designs the protocol.',
  },
  appliedTo: {
    id: 'protocolBuilder.codebook.section.appliedTo',
    defaultMessage: 'Applied to {types}',
    description:
      'Says which node types have positions in a layout, under the name of the layout on the Codebook page. types is a list of the names of node types, such as “Person and Place”. Read by the researcher who designs the protocol.',
  },
  setBy: {
    id: 'protocolBuilder.codebook.layouts.setBy',
    defaultMessage: 'Created on',
    description:
      'Label beside the list of stages, with no colon, on the entry for a layout on the Codebook page. On these stages (a Sociogram or a Network Composer), participants or the automatic layout give nodes positions in the layout, so the layout is created there. Read by the researcher who designs the protocol.',
  },
  readBy: {
    id: 'protocolBuilder.codebook.layouts.readBy',
    defaultMessage: 'Shown on',
    description:
      'Label beside the list of stages, with no colon, on the entry for a layout on the Codebook page. The layout is shown on these stages (a Narrative, for example): they show the node positions stored in the layout but do not change them. Read by the researcher who designs the protocol.',
  },
  nodeTypes: {
    id: 'protocolBuilder.codebook.layouts.nodeTypes',
    defaultMessage: 'Applied to',
    description:
      'Label beside the list of node types, with no colon, on the entry for a layout on the Codebook page. The layout is applied to nodes of these types: a stage gives them positions in the layout. Read by the researcher who designs the protocol.',
  },
  namedByRules: {
    id: 'protocolBuilder.codebook.layouts.namedByRules',
    defaultMessage: 'Stages with rules that name it',
    description:
      'Label beside the list of stages, with no colon, on the entry for a layout on the Codebook page. A rule on these stages (a filter, skip logic or a condition) checks whether a node has a position in the layout. Read by the researcher who designs the protocol.',
  },
  inUse: {
    id: 'protocolBuilder.codebook.layouts.inUse',
    defaultMessage:
      'To delete this layout, first remove it from the stages that use it.',
    description:
      'Shown in place of the delete button of a layout on the Codebook page, when a stage uses the layout or a rule on a stage names it. Those stages are the ones that create or show the layout, and the ones with rules that name it. Read by the researcher who designs the protocol.',
  },
});

type LayoutsSectionRowsProps = SectionRowsProps &
  Readonly<{
    section: LayoutsSection;
    openLayoutId: string | undefined;
    onToggleLayout: (id: string) => void;
    onDeleteLayout: (layout: LayoutWithUsage) => void;
    onAddLayout: () => void;
    onGoToSection: (sectionKey: string) => void;
  }>;

/** The layouts of the protocol, one row each. */
const LayoutsSectionRows = ({
  section,
  columns,
  expanded,
  onToggle,
  pinned,
  highlighted,
  readOnly,
  openLayoutId,
  onToggleLayout,
  onDeleteLayout,
  onAddLayout,
  onGoToSection,
}: LayoutsSectionRowsProps) => {
  const { rowControlId, sectionControlId, sectionElementId } =
    useSectionElementIds();
  const intl = useAppIntl();
  const readOnlyReasonId = useReadOnlyReasonId();
  return (
    <TableBody
      id={sectionElementId(section.key)}
      aria-labelledby={sectionControlId(section.key)}
    >
      <SectionHeader
        section={section}
        columnCount={columns.length}
        expanded={expanded}
        onToggle={onToggle}
        pinned={pinned}
        highlighted={highlighted === sectionControlId(section.key)}
        summary={[
          intl.formatMessage(messages.count, { count: section.layouts.length }),
        ]}
        actions={
          <Button
            variant="text"
            size="sm"
            icon={<Plus aria-hidden />}
            disabled={readOnly}
            aria-describedby={readOnlyReasonId}
            onClick={onAddLayout}
          >
            {intl.formatMessage(messages.add)}
          </Button>
        }
      />
      {expanded && section.layouts.length === 0 && (
        <TableRow className="h-auto transition-none hover:bg-transparent!">
          <TableCell
            colSpan={columns.length}
            className="w-auto px-4 py-4 text-sm whitespace-normal"
          >
            <Paragraph emphasis="muted" margin="none">
              {intl.formatMessage(messages.none)}
            </Paragraph>
          </TableCell>
        </TableRow>
      )}
      {expanded &&
        section.layouts.map((layout) => (
          <LayoutRow
            key={layout.id}
            controlId={rowControlId(section.key, layout.id)}
            layout={layout}
            columns={columns}
            expanded={layout.id === openLayoutId}
            onToggle={() => onToggleLayout(layout.id)}
            onDelete={() => onDeleteLayout(layout)}
            onGoToSection={onGoToSection}
            readOnly={readOnly}
            highlighted={highlighted === rowControlId(section.key, layout.id)}
          />
        ))}
    </TableBody>
  );
};

/**
 * A layout, whose row opens to the stages that it is created on and shown on,
 * the node types that it is applied to and the stages whose rules name it.
 */
const LayoutRow = ({
  controlId,
  layout,
  columns,
  expanded,
  onToggle,
  onDelete,
  onGoToSection,
  readOnly,
  highlighted,
}: Readonly<{
  controlId: string;
  layout: LayoutWithUsage;
  columns: readonly CodebookColumn[];
  expanded: boolean;
  onToggle: () => void;
  onDelete: () => void;
  onGoToSection: (sectionKey: string) => void;
  readOnly: boolean;
  highlighted: boolean;
}>) => {
  const intl = useAppIntl();
  const detailsId = useId();
  return (
    <>
      <RowFrame
        controlId={controlId}
        ariaLabel={`View layout ${layout.name}`}
        pill={{
          name: layout.name,
          kind: 'layout',
          ...(layout.nodeTypes.length === 0
            ? {}
            : {
                description: intl.formatMessage(messages.appliedTo, {
                  types: intl.formatList(
                    layout.nodeTypes.map(({ name }) => name),
                    { type: 'conjunction' },
                  ),
                }),
              }),
        }}
        columns={columns}
        onOpen={onToggle}
        expanded={expanded}
        controls={detailsId}
        highlighted={highlighted}
        cells={{
          validation: <Nothing words="No validation" />,
          usedIn: describeUsage(
            stagesAmong([
              ...layout.setBy,
              ...layout.readBy,
              ...layout.namedByRules,
            ]),
            intl,
          ),
        }}
      />
      {expanded && (
        <RowDetails id={detailsId} columnCount={columns.length}>
          <div className="flex flex-col items-start gap-4">
            <DetailList className="w-full">
              <UseRow label={messages.setBy} listed={layout.setBy.length > 0}>
                <UsageLinks usage={layout.setBy} inline />
              </UseRow>
              <UseRow label={messages.readBy} listed={layout.readBy.length > 0}>
                <UsageLinks usage={layout.readBy} inline />
              </UseRow>
              <UseRow
                label={messages.nodeTypes}
                listed={layout.nodeTypes.length > 0}
              >
                <ul className="flex flex-wrap gap-x-4 gap-y-1">
                  {layout.nodeTypes.map(({ id, name }) => (
                    <li key={id} className="max-w-full wrap-anywhere">
                      <SectionLink
                        sectionKey={typeSectionKey({
                          entity: 'node',
                          type: id,
                        })}
                        onGoToSection={onGoToSection}
                      >
                        {name}
                      </SectionLink>
                    </li>
                  ))}
                </ul>
              </UseRow>
              <UseRow
                label={messages.namedByRules}
                listed={layout.namedByRules.length > 0}
              >
                <UsageLinks usage={layout.namedByRules} inline />
              </UseRow>
            </DetailList>
            {layout.inUse ? (
              <Paragraph emphasis="muted" margin="none" className="text-sm">
                {intl.formatMessage(messages.inUse)}
              </Paragraph>
            ) : (
              !readOnly && (
                <Button
                  variant="text"
                  color="destructive"
                  icon={<Trash2 aria-hidden />}
                  onClick={onDelete}
                >
                  {intl.formatMessage(deletionMessages.deleteLayout)}
                </Button>
              )
            )}
          </div>
        </RowDetails>
      )}
    </>
  );
};

const UseRow = ({
  label,
  listed,
  children,
}: Readonly<{
  label: MessageDescriptor;
  listed: boolean;
  children: ReactNode;
}>) => {
  const intl = useAppIntl();
  return listed ? (
    <DetailRow label={intl.formatMessage(label)}>{children}</DetailRow>
  ) : null;
};

/** A link to another section of the page. */
const SectionLink = ({
  sectionKey,
  onGoToSection,
  children,
}: Readonly<{
  sectionKey: string;
  onGoToSection: (sectionKey: string) => void;
  children: string;
}>) => {
  const { sectionElementId } = useSectionElementIds();
  return (
    <NativeLink
      href={`#${sectionElementId(sectionKey)}`}
      onClick={(event) => {
        // The browser would leave the section under the navigation bar.
        event.preventDefault();
        onGoToSection(sectionKey);
      }}
    >
      <bdi>{children}</bdi>
    </NativeLink>
  );
};

export default LayoutsSectionRows;
