import { X } from 'lucide-react';
import { useCallback, useId, useMemo, useState } from 'react';

import { defineMessages, formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import { Popover, PopoverContent } from '@codaco/fresco-ui/Popover';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  type Codebook,
  parseDynamicValueName,
} from '@codaco/protocol-validation';
import { normalizeCodebookName } from '@codaco/shared-consts';

import { useCodebookDynamicAttributes } from '../../localization/useCodebookDynamicAttributes.ts';
import type { CodebookSubject } from '../../protocol-context.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import { useStagedCodebookStore } from '../../state/stagedCodebook.ts';
import type { ValuePopoverProps } from './codebookDefinitionSlot.ts';
import {
  DynamicAttributeFields,
  dynamicAttributeNameIssue,
  dynamicAttributeOf,
  dynamicAttributeValueIssue,
  typeNameIn,
  withDynamicAttribute,
  withTextDefinitions,
} from './DynamicAttributeDialog.tsx';
import type { TextDefinitions } from './editorEnvironment.ts';

const messages = defineMessages({
  of: {
    id: 'protocolBuilder.dynamicAttributePopover.of',
    defaultMessage:
      '{entity, select, node {Dynamic attribute of {type} nodes} edge {Dynamic attribute of {type} edges} other {Dynamic attribute of the participant}}',
    description:
      'Second line of the heading of the settings of a dynamic attribute that its pill in text opens, saying what it belongs to. entity is node, edge or ego (the participant); type is the name of the node or edge type, such as “Person” or “Knows”.',
  },
  appliesEverywhere: {
    id: 'protocolBuilder.dynamicAttributePopover.appliesEverywhere',
    defaultMessage:
      'Changes apply everywhere that this dynamic attribute is used.',
    description:
      'Note in the settings of a dynamic attribute that its pill in text opens: the dynamic attribute belongs to the codebook, so a change shows in every text that shows it.',
  },
});

/** What the settings of a codebook definition opened from a pill say. */
const codebookDefinitionPopoverMessages = defineMessages({
  savedWithStage: {
    id: 'protocolBuilder.codebookDefinitionPopover.savedWithStage',
    defaultMessage:
      'Your changes are saved to the codebook when you save this stage.',
    description:
      'Note in the settings of a node type’s label or a dynamic attribute, opened from its pill in the text of a stage. The codebook is where the protocol defines its node types, edge types and the participant.',
  },
  savedOnClose: {
    id: 'protocolBuilder.codebookDefinitionPopover.savedOnClose',
    defaultMessage:
      'Your changes are saved to the codebook when you close these settings.',
    description:
      'Note in the settings of a node type’s label or a dynamic attribute, opened from its pill in text outside a stage editor.',
  },
  remove: {
    id: 'protocolBuilder.codebookDefinitionPopover.remove',
    defaultMessage: 'Remove from this wording',
    description:
      'Button in the settings of a node’s label or a dynamic attribute, opened from its pill in text, that takes the pill out of the text. The label or dynamic attribute itself stays in the codebook.',
  },
});

/** When the changes made in a popover reach the codebook. */
export function SavedNote() {
  const intl = useAppIntl();
  const inStage = useStagedCodebookStore() !== undefined;
  return (
    <Paragraph intent="smallText" emphasis="muted" className="mt-2">
      {intl.formatMessage(
        inStage
          ? codebookDefinitionPopoverMessages.savedWithStage
          : codebookDefinitionPopoverMessages.savedOnClose,
      )}
    </Paragraph>
  );
}

/** “Remove from this wording”, beneath the settings of a definition. */
export function RemoveFromWordingButton({
  onRemove,
}: Readonly<{ onRemove: () => void }>) {
  const intl = useAppIntl();
  return (
    <Button
      type="button"
      size="sm"
      variant="text"
      icon={<X aria-hidden />}
      onClick={onRemove}
    >
      {intl.formatMessage(codebookDefinitionPopoverMessages.remove)}
    </Button>
  );
}

type EntityDefinition = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The entity type that has the dynamic attribute `id`, with its definition.
 * A dynamic attribute's id is unique in the protocol.
 */
const ownerOfDynamicAttribute = (
  codebook: Readonly<Codebook> | undefined,
  id: string,
):
  | Readonly<{ subject: CodebookSubject; entityDefinition: EntityDefinition }>
  | undefined => {
  const owns = (definition: unknown): definition is EntityDefinition =>
    isRecord(definition) &&
    isRecord(definition.dynamicAttributes) &&
    Object.hasOwn(definition.dynamicAttributes, id);
  for (const entity of ['node', 'edge'] as const) {
    for (const [type, definition] of Object.entries(codebook?.[entity] ?? {})) {
      if (owns(definition)) {
        return { subject: { entity, type }, entityDefinition: definition };
      }
    }
  }
  const ego: unknown = codebook?.ego;
  return owns(ego)
    ? { subject: { entity: 'ego' }, entityDefinition: ego }
    : undefined;
};

/**
 * The popover that a dynamic attribute's pill in text opens: its name and
 * what it belongs to, a note that a change applies wherever it is shown, its
 * name and value, and “Remove from this wording”. Changes are kept with the
 * stage, or written to the codebook outside one, when the popover closes
 * (`useCodebookDynamicAttributes`); a popover whose changes cannot be kept
 * stays open and says why.
 */
export function DynamicAttributePopover({
  anchor,
  open,
  onOpenChange,
  valueName,
  onRemove,
}: ValuePopoverProps) {
  const { codebook } = useProtocolContext();
  const parsed = parseDynamicValueName(valueName);
  const id = parsed?.kind === 'dynamicAttribute' ? parsed.id : undefined;
  const found =
    id === undefined ? undefined : ownerOfDynamicAttribute(codebook, id);
  if (id === undefined || found === undefined) return null;
  return (
    <DynamicAttributeSettings
      key={valueName}
      anchor={anchor}
      open={open}
      onOpenChange={onOpenChange}
      id={id}
      subject={found.subject}
      stored={found.entityDefinition}
      codebook={codebook}
      {...(onRemove !== undefined && { onRemove })}
    />
  );
}

function DynamicAttributeSettings({
  anchor,
  open,
  onOpenChange,
  id,
  subject,
  stored,
  codebook,
  onRemove,
}: Readonly<{
  anchor: Element | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  id: string;
  subject: CodebookSubject;
  stored: EntityDefinition;
  codebook: Readonly<Codebook> | undefined;
  onRemove?: () => void;
}>) {
  const intl = useAppIntl();
  const headingId = useId();
  const valueLabelId = useId();
  const valueHintId = useId();
  const { saveDynamicAttribute } = useCodebookDynamicAttributes();
  // The entity type as it opened, so that the changes made here are all
  // written together when the popover closes.
  const [entityDefinition, setEntityDefinition] = useState(stored);
  const [nameError, setNameError] = useState<string>();
  const [valueError, setValueError] = useState<string>();
  const [refusal, setRefusal] = useState<string>();
  const draft = dynamicAttributeOf(entityDefinition, id) ?? {
    name: '',
    text: {},
  };
  const storedName = dynamicAttributeOf(stored, id)?.name ?? '';
  const typeName = useMemo(
    () => typeNameIn(codebook, subject),
    [codebook, subject],
  );

  const changeDefinitions = useCallback(
    (update: (current: TextDefinitions) => TextDefinitions) =>
      setEntityDefinition((current) => withTextDefinitions(current, update)),
    [],
  );

  // Keeps the changes, if there are any, and answers whether the popover
  // may close.
  const commit = async (): Promise<boolean> => {
    if (entityDefinition === stored) return true;
    const issue = dynamicAttributeNameIssue(
      subject,
      entityDefinition,
      id,
      draft.name,
    );
    const written = withDynamicAttribute(entityDefinition, id, {
      name: normalizeCodebookName(draft.name),
      text: draft.text,
    });
    const valueIssue = dynamicAttributeValueIssue(subject, written, id);
    setNameError(issue);
    setValueError(valueIssue.blank);
    if (
      issue !== undefined ||
      valueIssue.blank !== undefined ||
      valueIssue.showsItself
    ) {
      return false;
    }
    const outcome = await saveDynamicAttribute(
      subject,
      id,
      { name: normalizeCodebookName(draft.name), text: draft.text },
      {
        conditions: isRecord(written.conditions) ? written.conditions : {},
        functions: isRecord(written.functions) ? written.functions : {},
      },
    );
    if (outcome.status === 'refused') {
      setRefusal(outcome.message);
      return false;
    }
    return true;
  };

  const close = async () => {
    if (await commit()) onOpenChange(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) onOpenChange(true);
        else void close();
      }}
    >
      <PopoverContent
        anchor={anchor}
        side="bottom"
        align="start"
        aria-labelledby={headingId}
        className="max-h-[80vh] w-[min(32rem,90vw)] overflow-y-auto"
      >
        <div data-dynamic-attribute-popover={id}>
          <Heading id={headingId} level="h4" margin="none">
            {draft.name === '' ? storedName : draft.name}
          </Heading>
          <Paragraph intent="smallText" emphasis="muted" margin="none">
            {intl.formatMessage(messages.of, {
              entity: subject.entity,
              type: typeName,
            })}
          </Paragraph>
          <Alert
            variant="info"
            appearance="soft"
            density="compact"
            className="my-4"
          >
            <AlertDescription>
              {intl.formatMessage(messages.appliesEverywhere)}
            </AlertDescription>
          </Alert>
          <DynamicAttributeFields
            subject={subject}
            codebook={codebook}
            entityDefinition={entityDefinition}
            id={id}
            draft={draft}
            onDraftChange={(next) =>
              setEntityDefinition((current) =>
                withDynamicAttribute(current, id, next),
              )
            }
            onDefinitionsChange={changeDefinitions}
            nameError={
              nameError === undefined
                ? undefined
                : (formatMessageError(nameError, intl) ?? nameError)
            }
            valueError={
              valueError === undefined
                ? undefined
                : (formatMessageError(valueError, intl) ?? valueError)
            }
            disabled={false}
            valueLabelId={valueLabelId}
            valueHintId={valueHintId}
            after={<SavedNote />}
          />
          {refusal !== undefined && (
            <Alert variant="destructive" appearance="soft" density="compact">
              <AlertDescription>
                {formatMessageError(refusal, intl) ?? refusal}
              </AlertDescription>
            </Alert>
          )}
          {onRemove !== undefined && (
            <div className="border-outline flex justify-end border-t pt-3">
              <RemoveFromWordingButton
                onRemove={() => {
                  onRemove();
                  void close();
                }}
              />
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
