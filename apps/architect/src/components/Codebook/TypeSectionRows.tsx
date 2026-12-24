import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { Ref } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import { NativeLink } from '@codaco/fresco-ui/NativeLink';
import { TableBody, TableCell, TableRow } from '@codaco/fresco-ui/Table';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { CodebookVariableInlineEditorHandle } from '@codaco/protocol-builder/codebook/components/CodebookVariableInlineEditor';
import { useAppSelector } from '~/ducks/hooks';
import { getCodebook } from '~/selectors/protocol';

import { AttributeRow, DynamicAttributeRow } from './AttributeRows';
import {
  type AttributeRow as AttributeRowData,
  layoutSectionKey,
  stagesAmong,
  type TypeSection,
} from './codebookSections';
import { DetailList, DetailRow } from './DetailList';
import { edgeTypeConnectionsInWords } from './edgeTypeConnections';
import {
  rowControlId,
  sectionControlId,
  sectionElementId,
} from './sectionElements';
import SectionHeader from './SectionHeader';
import { UsageLinks } from './UsageLinks';
import type { CodebookColumn } from './useCodebookColumns';
import { deletionMessages } from './useCodebookDeletion';

const messages = defineMessages({
  participant: {
    id: 'architect.codebook.section.participant',
    defaultMessage: 'Participant',
    description:
      'Says what the section “Ego” on the Codebook page of Architect is about: the participant, who is the person being interviewed. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
  },
  nodeType: {
    id: 'architect.codebook.section.nodeType',
    defaultMessage: 'Node type',
    description:
      'Says that a section on the Codebook page of Architect is about a node type. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
  },
  edgeType: {
    id: 'architect.codebook.section.edgeType',
    defaultMessage: 'Edge type',
    description:
      'Says that a section on the Codebook page of Architect is about an edge type. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
  },
  attributes: {
    id: 'architect.codebook.section.attributes',
    defaultMessage: '{count, plural, one {# attribute} other {# attributes}}',
    description:
      'How many attributes the participant, a node type or an edge type has, on the Codebook page of Architect. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
  },
  attributesWithDynamic: {
    id: 'architect.codebook.section.attributesWithDynamic',
    defaultMessage:
      '{count, plural, one {# attribute} other {# attributes}} ({dynamic, number} dynamic)',
    description:
      'How many attributes the participant, a node type or an edge type has, on the Codebook page of Architect. count is the number of all attributes; dynamic is how many of them are dynamic attributes, which the codebook makes from other attributes. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
  },
  usedInStages: {
    id: 'architect.codebook.section.usedInStages',
    defaultMessage:
      '{count, plural, one {used in # stage} other {used in # stages}}',
    description:
      'How many stages use the participant’s attributes, a node type, an edge type or a layout, on the Codebook page of Architect. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
  },
  usedInCodebook: {
    id: 'architect.codebook.section.usedInCodebook',
    defaultMessage: 'used in the codebook only',
    description:
      'Says that no stage uses a node type or an edge type but that another part of the codebook does, such as the allowed connections of an edge type, on the Codebook page of Architect. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
  },
  notUsed: {
    id: 'architect.codebook.section.notUsed',
    defaultMessage: 'not used',
    description:
      'Says that nothing in the protocol uses a node type, an edge type, a layout or the participant’s attributes, on the Codebook page of Architect. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
  },
  editType: {
    id: 'architect.codebook.section.editType',
    defaultMessage: 'Edit type',
    description:
      'Button on a node type or an edge type on the Codebook page of Architect that opens the window for changing the type: its name, color, shape and dynamic attributes. Edit is a verb. Read by the researcher who designs the protocol.',
  },
  editDynamicAttributes: {
    id: 'architect.codebook.egoType.editDynamicAttributes',
    defaultMessage: 'Edit dynamic attributes',
    description:
      'Button in the Ego attributes section of the Codebook page that opens a window for creating, editing and deleting the participant’s dynamic attributes: values, such as a nickname, that the codebook defines for the participant and that can be shown in the text of any stage.',
  },
  addAttribute: {
    id: 'architect.codebook.entityType.addAttribute',
    defaultMessage: 'Add attribute',
    description:
      'Button on a node type or edge type section of the Codebook page that opens a window for adding a new variable (attribute) recorded for that type.',
  },
  noAttributes: {
    id: 'architect.codebook.variables.noAttributes',
    defaultMessage: 'No attributes.',
    description:
      'Message shown in place of the rows of the codebook variables table when the node type, edge type or ego has no variables (attributes).',
  },
  noMatchingAttributes: {
    id: 'architect.codebook.section.noMatchingAttributes',
    defaultMessage: 'No attributes match the filters.',
    description:
      'Message shown in place of the attributes of a type on the Codebook page of Architect, when the type itself matches the search or “Show unused only” and none of its attributes do. Read by the researcher who designs the protocol.',
  },
  usedIn: {
    id: 'architect.codebook.entityType.usedIn',
    defaultMessage: 'Used in',
    description:
      'Label before the list of stage links on a node type or edge type section of the Codebook page, introducing the stages that use the type. Shown beside the list, with no colon.',
  },
  layouts: {
    id: 'architect.codebook.entityType.layouts',
    defaultMessage: 'Layouts',
    description:
      'Label before the list of layouts on a node type section of the Codebook page of Architect, shown beside the list with no colon. A layout is a named set of node positions; a stage gives nodes of this type positions in each listed layout. Each layout links to its entry further down the page. Read by the researcher who designs the protocol.',
  },
  removeFromStages: {
    id: 'architect.codebook.section.removeFromStages',
    defaultMessage:
      'To delete this type, first remove it from the stages listed under “Used in”.',
    description:
      'Shown in place of the delete button of a node type or an edge type on the Codebook page of Architect while stages use it. “Used in” is the label of the list above it. Read by the researcher who designs the protocol.',
  },
  removeFromPlaces: {
    id: 'architect.codebook.section.removeFromPlaces',
    defaultMessage:
      'To delete this type, first remove it from the places listed under “Used in”.',
    description:
      'Shown in place of the delete button of a node type on the Codebook page of Architect while something uses it that is not a stage, such as the allowed connections of an edge type. “Used in” is the label of the list above it. Read by the researcher who designs the protocol.',
  },
});

/** How a section says how much of the protocol uses it. */
export const useDescribeUse = () => {
  const intl = useAppIntl();
  return (stageCount: number, inUse: boolean): string => {
    if (stageCount > 0) {
      return intl.formatMessage(messages.usedInStages, { count: stageCount });
    }
    return intl.formatMessage(
      inUse ? messages.usedInCodebook : messages.notUsed,
    );
  };
};

/** The attribute whose row is open. */
export type OpenAttribute = Readonly<{ sectionKey: string; id: string }>;

/** What every section of the table is given. */
export type SectionRowsProps = Readonly<{
  columns: readonly CodebookColumn[];
  expanded: boolean;
  onToggle: () => void;
  pinned: boolean;
  /** The id of the control that was just moved to, for a moment. */
  highlighted: string | undefined;
  readOnly: boolean;
  onGoToSection: (sectionKey: string) => void;
}>;

type TypeSectionRowsProps = SectionRowsProps &
  Readonly<{
    section: TypeSection;
    /** Whether a filter may have left out some of the attributes. */
    filtered: boolean;
    openAttributeId: string | undefined;
    onToggleAttribute: (id: string) => void;
    onCloseAttribute: () => void;
    onAttributeEditedChange: (edited: boolean) => void;
    onAttributeSaved: () => void;
    editorRef: Ref<CodebookVariableInlineEditorHandle>;
    onEditType: (focus?: string) => void;
    onAddAttribute: () => void;
    onDeleteAttribute: (attribute: AttributeRowData) => void;
    onDeleteType: () => void;
  }>;

/** The participant, a node type or an edge type, and its attributes. */
const TypeSectionRows = ({
  section,
  filtered,
  columns,
  expanded,
  onToggle,
  pinned,
  highlighted,
  readOnly,
  openAttributeId,
  onToggleAttribute,
  onCloseAttribute,
  onAttributeEditedChange,
  onAttributeSaved,
  editorRef,
  onEditType,
  onAddAttribute,
  onDeleteAttribute,
  onDeleteType,
  onGoToSection,
}: TypeSectionRowsProps) => {
  const intl = useAppIntl();
  const describeUse = useDescribeUse();
  const codebook = useAppSelector(getCodebook);
  const { subject, attributes, dynamicAttributes, usage, layouts } = section;
  const isEgo = subject.entity === 'ego';
  const count = attributes.length + dynamicAttributes.length;
  const stageCount = stagesAmong(usage).length;
  const connections =
    subject.entity === 'edge' && codebook
      ? edgeTypeConnectionsInWords(codebook, subject.type, intl)
      : undefined;

  const summary = [
    intl.formatMessage(
      isEgo
        ? messages.participant
        : subject.entity === 'node'
          ? messages.nodeType
          : messages.edgeType,
    ),
    ...(connections
      ? [
          connections.direction,
          intl.formatList(connections.connections, {
            type: 'unit',
            style: 'short',
          }),
        ]
      : []),
    dynamicAttributes.length === 0
      ? intl.formatMessage(messages.attributes, { count })
      : intl.formatMessage(messages.attributesWithDynamic, {
          count,
          dynamic: dynamicAttributes.length,
        }),
    describeUse(stageCount, !isEgo && section.inUse),
  ];

  const deletable = !isEgo && !section.inUse && !readOnly;
  const showsUse = !isEgo && usage.length > 0;

  return (
    <TableBody
      id={sectionElementId(section.key)}
      aria-labelledby={sectionControlId(section.key)}
    >
      <SectionHeader
        section={section}
        columnCount={columns.length}
        toggle={{ expanded, onToggle }}
        pinned={pinned}
        highlighted={highlighted === sectionControlId(section.key)}
        summary={summary}
        actions={
          <>
            <Button
              size="sm"
              icon={<Pencil aria-hidden />}
              disabled={readOnly}
              onClick={() => onEditType()}
            >
              {intl.formatMessage(
                isEgo ? messages.editDynamicAttributes : messages.editType,
              )}
            </Button>
            <Button
              size="sm"
              icon={<Plus aria-hidden />}
              disabled={readOnly}
              onClick={onAddAttribute}
            >
              {intl.formatMessage(messages.addAttribute)}
            </Button>
          </>
        }
      >
        {(showsUse || layouts.length > 0 || deletable) && (
          <>
            {(showsUse || layouts.length > 0) && (
              <DetailList className="w-full">
                {showsUse && (
                  <DetailRow label={intl.formatMessage(messages.usedIn)}>
                    <UsageLinks usage={usage} inline />
                  </DetailRow>
                )}
                {layouts.length > 0 && (
                  <DetailRow label={intl.formatMessage(messages.layouts)}>
                    <ul className="flex flex-wrap gap-x-4 gap-y-1">
                      {layouts.map(({ id, name }) => (
                        <li key={id} className="max-w-full wrap-anywhere">
                          <SectionLink
                            sectionKey={layoutSectionKey(id)}
                            onGoToSection={onGoToSection}
                          >
                            {name}
                          </SectionLink>
                        </li>
                      ))}
                    </ul>
                  </DetailRow>
                )}
              </DetailList>
            )}
            {showsUse && (
              <Paragraph emphasis="muted" margin="none" className="text-sm">
                {intl.formatMessage(
                  stageCount === usage.length
                    ? messages.removeFromStages
                    : messages.removeFromPlaces,
                )}
              </Paragraph>
            )}
            {deletable && (
              <Button
                size="sm"
                color="destructive"
                icon={<Trash2 aria-hidden />}
                onClick={onDeleteType}
              >
                {intl.formatMessage(deletionMessages.deleteType)}
              </Button>
            )}
          </>
        )}
      </SectionHeader>
      {expanded && (
        <>
          {/* A node type's Label is the first of its attributes. */}
          {dynamicAttributes.map((attribute) => (
            <DynamicAttributeRow
              key={attribute.id}
              controlId={rowControlId(section.key, attribute.id)}
              typeName={section.name}
              attribute={attribute}
              columns={columns}
              onEdit={() => onEditType(attribute.id)}
              readOnly={readOnly}
            />
          ))}
          {attributes.map((attribute) => (
            <AttributeRow
              key={attribute.id}
              controlId={rowControlId(section.key, attribute.id)}
              subject={subject}
              attribute={attribute}
              columns={columns}
              expanded={attribute.id === openAttributeId}
              onToggle={() => onToggleAttribute(attribute.id)}
              editorRef={editorRef}
              onClose={onCloseAttribute}
              onEditedChange={onAttributeEditedChange}
              onSaved={onAttributeSaved}
              onDelete={() => onDeleteAttribute(attribute)}
              readOnly={readOnly}
              highlighted={
                highlighted === rowControlId(section.key, attribute.id)
              }
            />
          ))}
          {count === 0 && (
            <TableRow className="h-auto transition-none hover:bg-transparent!">
              <TableCell
                colSpan={columns.length}
                className="w-auto px-4 py-4 text-sm whitespace-normal"
              >
                <Paragraph emphasis="muted" margin="none">
                  {intl.formatMessage(
                    filtered
                      ? messages.noMatchingAttributes
                      : messages.noAttributes,
                  )}
                </Paragraph>
              </TableCell>
            </TableRow>
          )}
        </>
      )}
    </TableBody>
  );
};

/** A link to another section of the page. */
export const SectionLink = ({
  sectionKey,
  onGoToSection,
  children,
}: Readonly<{
  sectionKey: string;
  onGoToSection: (sectionKey: string) => void;
  children: string;
}>) => (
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

export default TypeSectionRows;
