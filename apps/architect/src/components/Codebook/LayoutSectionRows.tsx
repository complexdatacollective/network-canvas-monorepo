import type { ReactNode } from 'react';

import {
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import { TableBody } from '@codaco/fresco-ui/Table';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

import {
  type LayoutSection,
  stagesAmong,
  typeSectionKey,
} from './codebookSections';
import { DetailList, DetailRow } from './DetailList';
import { sectionControlId, sectionElementId } from './sectionElements';
import SectionHeader from './SectionHeader';
import {
  DetailsRow,
  SectionLink,
  type SectionRowsProps,
  useDescribeUse,
} from './TypeSectionRows';
import { UsageLinks } from './UsageLinks';
import { deletionMessages } from './useCodebookDeletion';

const messages = defineMessages({
  layout: {
    id: 'architect.codebook.section.layout',
    defaultMessage: 'Layout',
    description:
      'Says that a section on the Codebook page of Architect is about a layout: a named set of node positions. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
  },
  appliedTo: {
    id: 'architect.codebook.section.appliedTo',
    defaultMessage: 'applied to {types}',
    description:
      'Says which node types have positions in a layout, on the Codebook page of Architect. types is a list of the names of node types, such as “Person and Place”. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
  },
  setBy: {
    id: 'architect.codebook.layouts.setBy',
    defaultMessage: 'Created on',
    description:
      'Label beside the list of stages, with no colon, on the entry for a layout on the Codebook page of Architect. On these stages (a Sociogram or a Network Composer), participants or the automatic layout give nodes positions in the layout, so the layout is created there. Read by the researcher who designs the protocol.',
  },
  readBy: {
    id: 'architect.codebook.layouts.readBy',
    defaultMessage: 'Shown on',
    description:
      'Label beside the list of stages, with no colon, on the entry for a layout on the Codebook page of Architect. The layout is shown on these stages (a Narrative, for example): they show the node positions stored in the layout but do not change them. Read by the researcher who designs the protocol.',
  },
  nodeTypes: {
    id: 'architect.codebook.layouts.nodeTypes',
    defaultMessage: 'Applied to',
    description:
      'Label beside the list of node types, with no colon, on the entry for a layout on the Codebook page of Architect. The layout is applied to nodes of these types: a stage gives them positions in the layout. Read by the researcher who designs the protocol.',
  },
  namedByRules: {
    id: 'architect.codebook.layouts.namedByRules',
    defaultMessage: 'Stages with rules that name it',
    description:
      'Label beside the list of stages, with no colon, on the entry for a layout on the Codebook page of Architect. A rule on these stages (a filter, skip logic or a condition) checks whether a node has a position in the layout. Read by the researcher who designs the protocol.',
  },
  inUse: {
    id: 'architect.codebook.layouts.inUse',
    defaultMessage:
      'To delete this layout, first remove it from the stages listed here.',
    description:
      'Note on the entry for a layout on the Codebook page of Architect, shown instead of a delete button when a stage uses the layout or a rule on a stage names it. The stages listed here are both kinds: the stages that create or show the layout, and the stages with rules that name it. Read by the researcher who designs the protocol.',
  },
  unused: {
    id: 'architect.codebook.section.layoutUnused',
    defaultMessage: 'No stage uses this layout.',
    description:
      'Shown in the section of a layout on the Codebook page of Architect in place of the stages that use it, when there are none. A layout is a named set of node positions. Read by the researcher who designs the protocol.',
  },
});

type LayoutSectionRowsProps = SectionRowsProps &
  Readonly<{ section: LayoutSection; onDelete: () => void }>;

/**
 * A layout, with the stages that it is created on and shown on, the node
 * types that it is applied to and the stages whose rules name it.
 */
const LayoutSectionRows = ({
  section,
  columns,
  expanded,
  onToggle,
  current,
  pinned,
  highlighted,
  readOnly,
  onGoToSection,
  onDelete,
}: LayoutSectionRowsProps) => {
  const intl = useAppIntl();
  const describeUse = useDescribeUse();
  const { layout } = section;
  const stageCount = stagesAmong([
    ...layout.setBy,
    ...layout.readBy,
    ...layout.namedByRules,
  ]).length;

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
        current={current}
        pinned={pinned}
        highlighted={highlighted === sectionControlId(section.key)}
        summary={[
          intl.formatMessage(messages.layout),
          ...(layout.nodeTypes.length === 0
            ? []
            : [
                intl.formatMessage(messages.appliedTo, {
                  types: intl.formatList(
                    layout.nodeTypes.map(({ name }) => name),
                    { type: 'conjunction' },
                  ),
                }),
              ]),
          describeUse(stageCount, section.inUse),
        ]}
      >
        {!section.inUse && !readOnly && (
          <Button
            size="sm"
            variant="text"
            color="destructive"
            onClick={onDelete}
          >
            {intl.formatMessage(deletionMessages.deleteLayout)}
          </Button>
        )}
      </SectionHeader>
      {expanded && (
        <DetailsRow columnCount={columns.length}>
          {section.inUse ? (
            <>
              <DetailList>
                <UseRow label={messages.setBy} listed={layout.setBy.length > 0}>
                  <UsageLinks usage={layout.setBy} inline />
                </UseRow>
                <UseRow
                  label={messages.readBy}
                  listed={layout.readBy.length > 0}
                >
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
              <Paragraph
                emphasis="muted"
                margin="none"
                className="mt-3 text-sm"
              >
                {intl.formatMessage(messages.inUse)}
              </Paragraph>
            </>
          ) : (
            <Paragraph emphasis="muted" margin="none">
              {intl.formatMessage(messages.unused)}
            </Paragraph>
          )}
        </DetailsRow>
      )}
    </TableBody>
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

export default LayoutSectionRows;
