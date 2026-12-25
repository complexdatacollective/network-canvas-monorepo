import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { Ref } from 'react';

import {
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import { TableBody, TableCell, TableRow } from '@codaco/fresco-ui/Table';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { CodebookVariableInlineEditorHandle } from '@codaco/protocol-builder/codebook/components/CodebookVariableInlineEditor';
import { useAppSelector } from '~/ducks/hooks';
import { getCodebook } from '~/selectors/protocol';

import { AttributeRow, DynamicAttributeRow, LabelRow } from './AttributeRows';
import {
  type AttributeRow as AttributeRowData,
  type DynamicAttributeRow as DynamicAttributeRowData,
  stagesAmong,
  type TypeSection,
} from './codebookSections';
import { edgeTypeConnectionsInWords } from './edgeTypeConnections';
import {
  rowControlId,
  sectionControlId,
  sectionElementId,
} from './sectionElements';
import SectionHeader from './SectionHeader';
import SectionIconButton from './SectionIconButton';
import { UsageLinks } from './UsageLinks';
import { UsagePopover } from './UsagePopover';
import type { CodebookColumn } from './useCodebookColumns';
import { deletionMessages } from './useCodebookDeletion';

const messages = defineMessages({
  participant: {
    id: 'architect.codebook.section.participant',
    defaultMessage: 'Participant',
    description:
      'Says what the section “Ego” on the Codebook page of Architect is about: the participant, who is the person being interviewed. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
  },
  interview: {
    id: 'architect.codebook.section.interview',
    defaultMessage: 'Values about the whole interview',
    description:
      'Says what the section “Interview” on the Codebook page of Architect contains: dynamic attributes whose values are about the interview as a whole, such as the number of people that the participant has named. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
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
  dynamicAttributes: {
    id: 'architect.codebook.section.dynamicAttributes',
    defaultMessage:
      '{count, plural, one {# dynamic attribute} other {# dynamic attributes}}',
    description:
      'How many dynamic attributes the interview has, on the Codebook page of Architect. A dynamic attribute is an attribute whose value is worked out during the interview. One of the short phrases after the name of the section. Read by the researcher who designs the protocol.',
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
      'Button in the section of the participant on the Codebook page that opens a window for the dynamic attributes of the participant. The Interview section has the same button for those of the interview. A dynamic attribute is an attribute whose value is worked out during the interview.',
  },
  addAttribute: {
    id: 'architect.codebook.entityType.addAttribute',
    defaultMessage: 'Add attribute',
    description:
      'Button on a node type or edge type section of the Codebook page that opens a window for adding a new variable (attribute) recorded for that type.',
  },
  createDynamicAttribute: {
    id: 'architect.codebook.section.createDynamicAttribute',
    defaultMessage: 'Create dynamic attribute',
    description:
      'Button in the section “Interview” on the Codebook page of Architect that opens a window for creating a dynamic attribute of the interview: an attribute whose value is calculated during the interview. Create is a verb.',
  },
  noAttributes: {
    id: 'architect.codebook.variables.noAttributes',
    defaultMessage: 'No attributes.',
    description:
      'Message shown in place of the rows of the codebook variables table when the node type, edge type or ego has no variables (attributes).',
  },
  noDynamicAttributes: {
    id: 'architect.codebook.section.noDynamicAttributes',
    defaultMessage: 'No dynamic attributes.',
    description:
      'Message shown in the section “Interview” on the Codebook page of Architect when the interview has no dynamic attributes. Read by the researcher who designs the protocol.',
  },
  noMatchingAttributes: {
    id: 'architect.codebook.section.noMatchingAttributes',
    defaultMessage: 'No attributes match the filters.',
    description:
      'Message shown in place of the attributes of a type on the Codebook page of Architect, when the type itself matches the search or “Show unused only” and none of its attributes do. Read by the researcher who designs the protocol.',
  },
  removeFromStages: {
    id: 'architect.codebook.section.removeFromStages',
    defaultMessage:
      'To delete this type, first remove it from the stages that use it.',
    description:
      'Tooltip of the unavailable delete button of a node type or an edge type on the Codebook page of Architect, while only stages use it. Read by the researcher who designs the protocol.',
  },
  removeFromPlaces: {
    id: 'architect.codebook.section.removeFromPlaces',
    defaultMessage:
      'To delete this type, first remove it from everything that uses it.',
    description:
      'Tooltip of the unavailable delete button of a node type on the Codebook page of Architect, while something uses it that is not a stage, such as the allowed connections of an edge type. Read by the researcher who designs the protocol.',
  },
});

/** What a section is about, in the phrase after its name. */
const SUBJECTS: Record<TypeSection['subject']['entity'], MessageDescriptor> = {
  ego: messages.participant,
  node: messages.nodeType,
  edge: messages.edgeType,
  interview: messages.interview,
};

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
    /** Opens a dynamic attribute, or a new one where no id is given. */
    onEditDynamicAttribute: (id?: string) => void;
    onDeleteDynamicAttribute: (attribute: DynamicAttributeRowData) => void;
    onDeleteAttribute: (attribute: AttributeRowData) => void;
    onDeleteType: () => void;
  }>;

/**
 * The participant, a node type, an edge type or the interview, and its
 * attributes. The interview has only dynamic attributes.
 */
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
  onEditDynamicAttribute,
  onDeleteDynamicAttribute,
  onDeleteAttribute,
  onDeleteType,
}: TypeSectionRowsProps) => {
  const intl = useAppIntl();
  const codebook = useAppSelector(getCodebook);
  const { subject, label, attributes, dynamicAttributes, usage } = section;
  const isInterview = subject.entity === 'interview';
  // What has a name and an appearance of its own to edit.
  const isType = subject.type !== undefined;
  const count = attributes.length + dynamicAttributes.length;
  const stageCount = stagesAmong(usage).length;
  const connections =
    subject.entity === 'edge' && codebook
      ? edgeTypeConnectionsInWords(codebook, subject.type, intl)
      : undefined;

  const summary = [
    intl.formatMessage(SUBJECTS[subject.entity]),
    ...(connections
      ? [
          connections.direction,
          intl.formatList(connections.connections, {
            type: 'unit',
            style: 'short',
          }),
        ]
      : []),
    isInterview
      ? intl.formatMessage(messages.dynamicAttributes, { count })
      : dynamicAttributes.length === 0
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
          // An interview without dynamic attributes has nothing to use.
          isInterview && count === 0 ? undefined : usage.length === 0 ? (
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
              onClick={
                isInterview ? () => onEditDynamicAttribute() : onAddAttribute
              }
            >
              {intl.formatMessage(
                isInterview
                  ? messages.createDynamicAttribute
                  : messages.addAttribute,
              )}
            </Button>
            <SectionIconButton
              name={
                isType
                  ? `Edit type ${section.name}`
                  : `Edit dynamic attributes of ${section.name}`
              }
              tooltip={intl.formatMessage(
                isType ? messages.editType : messages.editDynamicAttributes,
              )}
              icon={<Pencil aria-hidden />}
              disabled={readOnly}
              onClick={() => onEditType()}
            />
            {isType && (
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
          {label !== undefined && (
            <LabelRow
              controlId={rowControlId(section.key, 'label')}
              typeName={section.name}
              label={label}
              columns={columns}
              onEdit={() => onEditType('label')}
              readOnly={readOnly}
            />
          )}
          {subject.entity !== 'interview' &&
            attributes.map((attribute) => (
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
          {dynamicAttributes.map((attribute) => (
            <DynamicAttributeRow
              key={attribute.id}
              controlId={rowControlId(section.key, attribute.id)}
              attribute={attribute}
              columns={columns}
              onEdit={() => onEditDynamicAttribute(attribute.id)}
              onDelete={() => onDeleteDynamicAttribute(attribute)}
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
                      : isInterview
                        ? messages.noDynamicAttributes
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
