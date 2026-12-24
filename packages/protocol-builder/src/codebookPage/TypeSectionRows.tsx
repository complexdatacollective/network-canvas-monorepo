import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { Ref } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import { TableBody, TableCell, TableRow } from '@codaco/fresco-ui/Table';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

import type { CodebookVariableInlineEditorHandle } from '../codebook/components/CodebookVariableInlineEditor.tsx';
import { edgeTypeConnectionsInWords } from '../display/edgeTypeConnections.tsx';
import { useEditorProtocol } from '../host/EditorHostProvider.tsx';
import { useReadOnlyReasonId } from '../host/ReadOnlyReason.tsx';
import { AttributeRow, DynamicAttributeRow } from './AttributeRows.tsx';
import {
  type AttributeRow as AttributeRowData,
  stagesAmong,
  type TypeSection,
} from './codebookSections.ts';
import { useSectionElementIds } from './sectionElements.ts';
import SectionHeader from './SectionHeader.tsx';
import SectionIconButton from './SectionIconButton.tsx';
import { UsageLinks } from './UsageLinks.tsx';
import { UsagePopover } from './UsagePopover.tsx';
import type { CodebookColumn } from './useCodebookColumns.ts';
import { deletionMessages } from './useCodebookDeletion.tsx';

const messages = defineMessages({
  participant: {
    id: 'protocolBuilder.codebook.section.participant',
    defaultMessage: 'Participant',
    description:
      'Says what the section “Ego” on the Codebook page is about: the participant, who is the person being interviewed. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
  },
  nodeType: {
    id: 'protocolBuilder.codebook.section.nodeType',
    defaultMessage: 'Node type',
    description:
      'Says that a section on the Codebook page is about a node type. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
  },
  edgeType: {
    id: 'protocolBuilder.codebook.section.edgeType',
    defaultMessage: 'Edge type',
    description:
      'Says that a section on the Codebook page is about an edge type. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
  },
  attributes: {
    id: 'protocolBuilder.codebook.section.attributes',
    defaultMessage: '{count, plural, one {# attribute} other {# attributes}}',
    description:
      'How many attributes the participant, a node type or an edge type has, on the Codebook page. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
  },
  attributesWithDynamic: {
    id: 'protocolBuilder.codebook.section.attributesWithDynamic',
    defaultMessage:
      '{count, plural, one {# attribute} other {# attributes}} ({dynamic, number} dynamic)',
    description:
      'How many attributes the participant, a node type or an edge type has, on the Codebook page. count is the number of all attributes; dynamic is how many of them are dynamic attributes, which the codebook makes from other attributes. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
  },
  usedInStages: {
    id: 'protocolBuilder.codebook.section.usedInStages',
    defaultMessage:
      '{count, plural, one {used in # stage} other {used in # stages}}',
    description:
      'How many stages use the participant’s attributes, a node type, an edge type or a layout, on the Codebook page. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
  },
  usedInCodebook: {
    id: 'protocolBuilder.codebook.section.usedInCodebook',
    defaultMessage: 'used in the codebook only',
    description:
      'Says that no stage uses a node type or an edge type but that another part of the codebook does, such as the allowed connections of an edge type, on the Codebook page. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
  },
  notUsed: {
    id: 'protocolBuilder.codebook.section.notUsed',
    defaultMessage: 'not used',
    description:
      'Says that nothing in the protocol uses a node type, an edge type, a layout or the participant’s attributes, on the Codebook page. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
  },
  editType: {
    id: 'protocolBuilder.codebook.section.editType',
    defaultMessage: 'Edit type',
    description:
      'Button on a node type or an edge type on the Codebook page that opens the window for changing the type: its name, color, shape and dynamic attributes. Edit is a verb. Read by the researcher who designs the protocol.',
  },
  editDynamicAttributes: {
    id: 'protocolBuilder.codebook.egoType.editDynamicAttributes',
    defaultMessage: 'Edit dynamic attributes',
    description:
      'Button in the Ego attributes section of the Codebook page that opens a window for creating, editing and deleting the participant’s dynamic attributes: values, such as a nickname, that the codebook defines for the participant and that can be shown in the text of any stage.',
  },
  addAttribute: {
    id: 'protocolBuilder.codebook.entityType.addAttribute',
    defaultMessage: 'Add attribute',
    description:
      'Button on a node type or edge type section of the Codebook page that opens a window for adding a new variable (attribute) recorded for that type.',
  },
  noAttributes: {
    id: 'protocolBuilder.codebook.variables.noAttributes',
    defaultMessage: 'No attributes.',
    description:
      'Message shown in place of the rows of the codebook variables table when the node type, edge type or ego has no variables (attributes).',
  },
  noMatchingAttributes: {
    id: 'protocolBuilder.codebook.section.noMatchingAttributes',
    defaultMessage: 'No attributes match the filters.',
    description:
      'Message shown in place of the attributes of a type on the Codebook page, when the type itself matches the search or “Show unused only” and none of its attributes do. Read by the researcher who designs the protocol.',
  },
  removeFromStages: {
    id: 'protocolBuilder.codebook.section.removeFromStages',
    defaultMessage:
      'To delete this type, first remove it from the stages that use it.',
    description:
      'Tooltip of the unavailable delete button of a node type or an edge type on the Codebook page, while only stages use it. Read by the researcher who designs the protocol.',
  },
  removeFromPlaces: {
    id: 'protocolBuilder.codebook.section.removeFromPlaces',
    defaultMessage:
      'To delete this type, first remove it from everything that uses it.',
    description:
      'Tooltip of the unavailable delete button of a node type on the Codebook page, while something uses it that is not a stage, such as the allowed connections of an edge type. Read by the researcher who designs the protocol.',
  },
});

/** The attribute, or the layout, whose row is open. */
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
}: TypeSectionRowsProps) => {
  const { rowControlId, sectionControlId, sectionElementId } =
    useSectionElementIds();
  const intl = useAppIntl();
  const readOnlyReasonId = useReadOnlyReasonId();
  const codebook = useEditorProtocol((protocol) => protocol.codebook);
  const { subject, attributes, dynamicAttributes, usage } = section;
  const isEgo = subject.entity === 'ego';
  const count = attributes.length + dynamicAttributes.length;
  const stageCount = stagesAmong(usage).length;
  const connections =
    subject.entity === 'edge'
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
  ];

  const use =
    stageCount > 0
      ? intl.formatMessage(messages.usedInStages, { count: stageCount })
      : intl.formatMessage(
          usage.length > 0 ? messages.usedInCodebook : messages.notUsed,
        );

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
        summary={summary}
        usage={
          usage.length === 0 ? (
            <bdi>{use}</bdi>
          ) : (
            <UsagePopover label={use}>
              <UsageLinks usage={usage} />
            </UsagePopover>
          )
        }
        actions={
          <>
            <Button
              variant="text"
              size="sm"
              icon={<Plus aria-hidden />}
              disabled={readOnly}
              aria-describedby={readOnlyReasonId}
              onClick={onAddAttribute}
            >
              {intl.formatMessage(messages.addAttribute)}
            </Button>
            <SectionIconButton
              name={
                isEgo
                  ? `Edit dynamic attributes of ${section.name}`
                  : `Edit type ${section.name}`
              }
              tooltip={intl.formatMessage(
                isEgo ? messages.editDynamicAttributes : messages.editType,
              )}
              icon={<Pencil aria-hidden />}
              disabled={readOnly}
              onClick={() => onEditType()}
            />
            {!isEgo && (
              <SectionIconButton
                name={`Delete type ${section.name}`}
                tooltip={intl.formatMessage(deletionMessages.deleteType)}
                color="destructive"
                icon={<Trash2 aria-hidden />}
                unavailableReason={
                  section.inUse
                    ? intl.formatMessage(
                        stageCount === usage.length
                          ? messages.removeFromStages
                          : messages.removeFromPlaces,
                      )
                    : undefined
                }
                disabled={readOnly}
                onClick={onDeleteType}
              />
            )}
          </>
        }
      />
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

export default TypeSectionRows;
