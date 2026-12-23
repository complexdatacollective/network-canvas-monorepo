import { isEqual } from 'es-toolkit';
import {
  type FormEvent,
  type ReactNode,
  useCallback,
  useId,
  useMemo,
  useState,
} from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import {
  createMessageError,
  defineMessages,
  formatMessageError,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  type Codebook,
  codebookTextOf,
  dynamicValueNameFor,
  isAttributeDynamicValueRole,
  LABEL_DEFINITION_KEY,
} from '@codaco/protocol-validation';
import {
  CodebookNameSchema,
  normalizeCodebookName,
  normalizeForComparison,
} from '@codaco/shared-consts';

import { nodeLabelNameMessages } from '../../codebook/components/DynamicAttributeList.tsx';
import { useDiscardDraftGuard } from '../../form/discardDraftGuard.ts';
import { codebookDefinitionProblems } from '../../localization/dynamicAttributeProblems.ts';
import {
  dynamicAttributeAsSaved,
  type DynamicAttributeDraft,
  useCodebookDynamicAttributes,
} from '../../localization/useCodebookDynamicAttributes.ts';
import type { CodebookSubject } from '../../protocol-context.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import type { DynamicAttributeOwner } from './codebookDefinitionSlot.ts';
import { CodebookTextField } from './CodebookTextField.tsx';
import type { TextDefinitions } from './editorEnvironment.ts';

const dynamicAttributeMessages = defineMessages({
  createTitle: {
    id: 'protocolBuilder.dynamicAttributeDialog.createTitle',
    defaultMessage: 'Create a dynamic attribute',
    description:
      'Title of the dialog that creates a dynamic attribute: a value, such as a name or a short phrase, that the codebook defines for a node type, an edge type or the participant, and that can be shown in the text of any stage.',
  },
  editTitle: {
    id: 'protocolBuilder.dynamicAttributeDialog.editTitle',
    defaultMessage: 'Edit this dynamic attribute',
    description:
      'Title of the dialog that changes the name and the value of a dynamic attribute of a node type, an edge type or the participant.',
  },
  addedTo: {
    id: 'protocolBuilder.dynamicAttributeDialog.addedTo',
    defaultMessage:
      '{entity, select, node {The new dynamic attribute is added to the {type} node type, and you can use it in any stage.} edge {The new dynamic attribute is added to the {type} edge type, and you can use it in any stage.} other {The new dynamic attribute is added to the participant, and you can use it in any stage.}}',
    description:
      'Says where a new dynamic attribute is created. entity is node, edge or ego (the participant, the person being interviewed). type is the name of the node or edge type, such as “Person” or “Friends”. A stage is one screen of the interview.',
  },
  nameLabel: {
    id: 'protocolBuilder.dynamicAttributeDialog.nameLabel',
    defaultMessage: 'Name',
    description:
      'Label of the field for the name of a dynamic attribute. The name is shown on the pill that stands for the dynamic attribute in a text editor.',
  },
  descriptionLabel: {
    id: 'protocolBuilder.dynamicAttributeDialog.descriptionLabel',
    defaultMessage: 'Description',
    description:
      'Label of the field for the description of a dynamic attribute, which may be left empty.',
  },
  descriptionHint: {
    id: 'protocolBuilder.dynamicAttributeDialog.descriptionHint',
    defaultMessage:
      'Explain what this dynamic attribute shows. The description helps anyone who edits the protocol, and is shown under the name of the dynamic attribute. Participants never see it.',
    description:
      'Guidance under the field for the description of a dynamic attribute. The description is optional.',
  },
  valueLabel: {
    id: 'protocolBuilder.dynamicAttributeDialog.valueLabel',
    defaultMessage: 'Value',
    description:
      'Label of the editor of what a dynamic attribute shows: words, attributes, functions and logic, in one line.',
  },
  valueHint: {
    id: 'protocolBuilder.dynamicAttributeDialog.valueHint',
    defaultMessage:
      'Use a dynamic attribute for a value that stands on its own, such as a name or a short phrase. If the wording of a sentence depends on an answer, add logic to the sentence instead.',
    description:
      'Guidance under the value of a dynamic attribute. Logic is an item in the Insert menu of a text editor, which chooses between versions of the wording according to the participant’s answers.',
  },
  valuePlaceholder: {
    id: 'protocolBuilder.dynamicAttributeDialog.valuePlaceholder',
    defaultMessage:
      'Write the value, or insert attributes and logic from the toolbar…',
    description:
      'Placeholder in the empty editor of a dynamic attribute’s value. The toolbar above the editor has an Attribute button, and an Insert button whose menu contains Logic.',
  },
  nameRequired: {
    id: 'protocolBuilder.dynamicAttributeDialog.nameRequired',
    defaultMessage: 'Enter a name.',
    description:
      'Shown under the name field of a dynamic attribute when it is empty.',
  },
  nameInvalid: {
    id: 'protocolBuilder.dynamicAttributeDialog.nameInvalid',
    defaultMessage:
      'A name cannot contain line breaks, tabs or other control characters.',
    description:
      'Shown under the name field of a dynamic attribute when the name contains a character that cannot be stored in a name, such as a line break or a tab.',
  },
  nameTaken: {
    id: 'protocolBuilder.dynamicAttributeDialog.nameTaken',
    defaultMessage:
      'An attribute or a dynamic attribute named “{name}” already exists.',
    description:
      'Shown under the name field of a dynamic attribute when an attribute or another dynamic attribute of the same node type, edge type or participant already has that name. name is what the researcher typed.',
  },
  labelNameHint: {
    id: 'protocolBuilder.dynamicAttributeDialog.labelNameHint',
    defaultMessage:
      'Every node type has this dynamic attribute. It is shown as the label of each node of the type, on the node and in lists of nodes. It cannot be renamed or deleted.',
    description:
      'Guidance under the name of a node type’s label, in the dialog that edits it. The label is a dynamic attribute that every node type has, so its name is shown but cannot be changed.',
  },
  nameReserved: {
    id: 'protocolBuilder.dynamicAttributeDialog.nameReserved',
    defaultMessage:
      'The name “label” is reserved for the label that every node type has. Choose another name.',
    description:
      'Shown under the name field of a dynamic attribute of a node type when the researcher names it “label”. Every node type has a dynamic attribute with that name, which is its label. The name that is refused is the English word “label”, whatever language the interface is in, so keep “label” in English; you may add the name under which the label is shown in your language.',
  },
  createAndInsert: {
    id: 'protocolBuilder.dynamicAttributeDialog.createAndInsert',
    defaultMessage: 'Create and insert',
    description:
      'Button that creates the dynamic attribute and puts it into the text that the researcher was writing.',
  },
  create: {
    id: 'protocolBuilder.dynamicAttributeDialog.create',
    defaultMessage: 'Create',
    description:
      'Button that adds the new dynamic attribute to the node type, edge type or participant being edited.',
  },
  save: {
    id: 'protocolBuilder.dynamicAttributeDialog.save',
    defaultMessage: 'Save',
    description:
      'Button that keeps the changes to a dynamic attribute of the node type, edge type or participant being edited.',
  },
});

/** The name that every node type's Label has, which no other may take. */
const LABEL_NAME = 'label';

type EntityDefinition = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const recordOf = (value: unknown): Readonly<Record<string, unknown>> =>
  isRecord(value) ? value : {};

/** The dynamic attribute `id` of an entity type, as it is stored. */
export const dynamicAttributeOf = (
  entityDefinition: EntityDefinition,
  id: string,
): DynamicAttributeDraft | undefined => {
  // A node type's Label is stored as its `label`, and has no name of its
  // own to edit.
  if (id === LABEL_DEFINITION_KEY) {
    return { name: '', text: codebookTextOf(entityDefinition.label) };
  }
  const stored = recordOf(entityDefinition.dynamicAttributes)[id];
  if (!isRecord(stored)) return undefined;
  return {
    name: typeof stored.name === 'string' ? stored.name : '',
    ...(typeof stored.description === 'string' && {
      description: stored.description,
    }),
    text: isRecord(stored.text)
      ? Object.fromEntries(
          Object.entries(stored.text).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string',
          ),
        )
      : {},
  };
};

/** The entity type with its dynamic attribute `id` written as `draft`. */
export const withDynamicAttribute = (
  entityDefinition: EntityDefinition,
  id: string,
  draft: DynamicAttributeDraft,
): EntityDefinition =>
  id === LABEL_DEFINITION_KEY
    ? { ...entityDefinition, label: draft.text }
    : {
        ...entityDefinition,
        dynamicAttributes: {
          ...recordOf(entityDefinition.dynamicAttributes),
          [id]: draft,
        },
      };

/** The entity type with its conditions and functions changed by `update`. */
export const withTextDefinitions = (
  entityDefinition: EntityDefinition,
  update: (current: TextDefinitions) => TextDefinitions,
): EntityDefinition => {
  const next = update({
    conditions: recordOf(entityDefinition.conditions),
    functions: recordOf(entityDefinition.functions),
  });
  return {
    ...entityDefinition,
    conditions: next.conditions,
    functions: next.functions,
  };
};

/**
 * What the dialog changes of an entity type, compared by value: the
 * dynamic attribute `id` (with no empty wording) and the conditions and
 * functions that its value reads. The editors write an equal but new
 * entity type as they settle, which is not a change.
 */
const editedPart = (entityDefinition: EntityDefinition, id: string) => {
  const dynamicAttribute = dynamicAttributeOf(entityDefinition, id);
  return {
    name: dynamicAttribute?.name ?? '',
    description: dynamicAttribute?.description?.trim() ?? '',
    text: Object.fromEntries(
      Object.entries(dynamicAttribute?.text ?? {}).filter(
        ([, message]) => message !== '',
      ),
    ),
    conditions: recordOf(entityDefinition.conditions),
    functions: recordOf(entityDefinition.functions),
  };
};

/**
 * What is wrong with the name of the dynamic attribute `id` of an entity
 * type: none, one that cannot be stored, one that an attribute or another
 * dynamic attribute of the type already has, or “label” on a node type.
 * Encoded (`createMessageError`).
 */
const dynamicAttributeNameIssue = (
  subject: CodebookSubject,
  entityDefinition: EntityDefinition,
  id: string,
  name: string,
): string | undefined => {
  const normalized = normalizeCodebookName(name);
  if (normalized === '') {
    return createMessageError(dynamicAttributeMessages.nameRequired);
  }
  if (!CodebookNameSchema.safeParse(normalized).success) {
    return createMessageError(dynamicAttributeMessages.nameInvalid);
  }
  const compared = normalizeForComparison(normalized);
  if (
    subject.entity === 'node' &&
    compared === normalizeForComparison(LABEL_NAME)
  ) {
    return createMessageError(dynamicAttributeMessages.nameReserved);
  }
  const taken = [
    ...Object.values(recordOf(entityDefinition.variables)),
    ...Object.entries(recordOf(entityDefinition.dynamicAttributes)).flatMap(
      ([otherId, other]) => (otherId === id ? [] : [other]),
    ),
  ].some(
    (other) =>
      isRecord(other) &&
      typeof other.name === 'string' &&
      normalizeForComparison(other.name) === compared,
  );
  return taken
    ? createMessageError(dynamicAttributeMessages.nameTaken, {
        name: normalized,
      })
    : undefined;
};

/**
 * What is wrong with the value of the dynamic attribute `id` of an entity
 * type that has it as `entityDefinition` has: none; a sentence said under
 * the value, for a value with no wording in any language or with an “If”
 * that has no rules; or wording that shows the dynamic attribute itself
 * (said by the value's editor in the language that has it). Encoded
 * (`createMessageError`).
 */
const dynamicAttributeValueIssue = (
  subject: CodebookSubject,
  entityDefinition: EntityDefinition,
  id: string,
): Readonly<{ value?: string; showsItself: boolean }> => {
  const problems = codebookDefinitionProblems(subject, entityDefinition).filter(
    (problem) => problem.key === id,
  );
  const value = problems.find((problem) => problem.locale === undefined);
  return {
    ...(value !== undefined && { value: value.message }),
    showsItself: problems.some((problem) => problem.locale !== undefined),
  };
};

/**
 * What is wrong with the dynamic attribute `id` as `entityDefinition` holds
 * it, read afresh from the draft each time: its name's problem, its value's
 * problem (`value`), and whether a problem shows itself in the value's own
 * editor (`showsItself`). And the entity type with the dynamic attribute
 * written as it is saved (`written`). `blocks` says whether anything stops
 * it being saved.
 */
export const dynamicAttributeDraftIssues = (
  subject: CodebookSubject,
  entityDefinition: EntityDefinition,
  id: string,
) => {
  const draft = dynamicAttributeOf(entityDefinition, id) ?? {
    name: '',
    text: {},
  };
  // The Label's name is fixed.
  const name =
    id === LABEL_DEFINITION_KEY
      ? undefined
      : dynamicAttributeNameIssue(subject, entityDefinition, id, draft.name);
  const written = withDynamicAttribute(
    entityDefinition,
    id,
    dynamicAttributeAsSaved(draft),
  );
  const valueIssue = dynamicAttributeValueIssue(subject, written, id);
  return {
    name,
    value: valueIssue.value,
    written,
    blocks:
      name !== undefined ||
      valueIssue.value !== undefined ||
      valueIssue.showsItself,
  };
};

/** What a finished dialog hands back. */
export type DynamicAttributeSubmission = Readonly<{
  /** The entity type with the dynamic attribute written into it. */
  entityDefinition: EntityDefinition;
  dynamicAttribute: DynamicAttributeDraft;
  /** The entity type's conditions and functions, which its text reads. */
  definitions: TextDefinitions;
}>;

export type DynamicAttributeDialogProps = Readonly<{
  open: boolean;
  onClose: () => void;
  onExitComplete?: () => void;
  /**
   * `createAndInsert` creates the dynamic attribute from a text's Attribute
   * menu, which then shows it; `create` and `edit` are the codebook's own
   * editor of the entity type.
   */
  mode: 'create' | 'createAndInsert' | 'edit';
  subject: CodebookSubject;
  /** The node or edge type's name; not read for the participant. */
  typeName: string;
  codebook: Readonly<Codebook> | undefined;
  /** The entity type as it is now, without the dynamic attribute's changes. */
  entityDefinition: EntityDefinition;
  /** The dynamic attribute's id: minted by the caller for a new one. */
  dynamicAttributeId: string;
  /**
   * Keeps the dynamic attribute. Answers with a sentence for a refusal, or
   * undefined once it is kept, when the dialog closes.
   */
  onSubmit: (
    submission: DynamicAttributeSubmission,
  ) => Promise<string | undefined> | string | undefined;
}>;

/**
 * The dialog that creates or changes a dynamic attribute of a node type, an
 * edge type or the participant: its name, its description, and its value, which is one line
 * of rich text with attributes, functions and inline logic
 * (`CodebookTextField`).
 */
export function DynamicAttributeDialog(props: DynamicAttributeDialogProps) {
  // A dialog for another dynamic attribute starts from what is stored. A
  // host opens each dialog under a key of its own, so that reopening one
  // starts afresh.
  return (
    <DynamicAttributeDialogBody key={props.dynamicAttributeId} {...props} />
  );
}

function DynamicAttributeDialogBody({
  open,
  onClose,
  onExitComplete,
  mode,
  subject,
  typeName,
  codebook,
  entityDefinition: stored,
  dynamicAttributeId: id,
  onSubmit,
}: DynamicAttributeDialogProps) {
  const intl = useAppIntl();
  const formId = useId();
  const valueLabelId = useId();
  const valueHintId = useId();
  // The entity type as the dialog opened on it: `stored` can change while
  // the dialog is open, which is not a change made here.
  const [opened] = useState(stored);
  const [entityDefinition, setEntityDefinition] =
    useState<EntityDefinition>(stored);
  // Problems are shown once a save has been tried, and from then on always
  // as the draft now has them, so a field's message goes as it is fixed.
  const [submitted, setSubmitted] = useState(false);
  const [refusal, setRefusal] = useState<string>();
  const [busy, setBusy] = useState(false);
  // Cancel, Escape, a press outside and the close button ask before they
  // discard changes; a save closes without asking.
  const requestClose = useDiscardDraftGuard({
    hasDraft: () =>
      !isEqual(editedPart(entityDefinition, id), editedPart(opened, id)),
    onClose,
    open,
    blocked: busy,
  });
  const draft = dynamicAttributeOf(entityDefinition, id) ?? {
    name: '',
    text: {},
  };

  const changeDraft = (next: DynamicAttributeDraft) =>
    setEntityDefinition((current) => withDynamicAttribute(current, id, next));
  const changeDefinitions = useCallback(
    (update: (current: TextDefinitions) => TextDefinitions) =>
      setEntityDefinition((current) => withTextDefinitions(current, update)),
    [],
  );

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Stops at this form: the dialog portals out of the DOM but stays a
    // React descendant of the form that it was opened from.
    event.stopPropagation();
    if (busy) return;
    setSubmitted(true);
    const { written, blocks } = dynamicAttributeDraftIssues(
      subject,
      entityDefinition,
      id,
    );
    if (blocks) return;
    setRefusal(undefined);
    setBusy(true);
    try {
      const outcome = await onSubmit({
        entityDefinition: written,
        dynamicAttribute: dynamicAttributeAsSaved(draft),
        definitions: {
          conditions: recordOf(written.conditions),
          functions: recordOf(written.functions),
        },
      });
      if (outcome === undefined) onClose();
      else setRefusal(outcome);
    } finally {
      setBusy(false);
    }
  };

  const decode = (message: string | undefined): string | undefined =>
    message === undefined
      ? undefined
      : (formatMessageError(message, intl) ?? message);
  const issues = submitted
    ? dynamicAttributeDraftIssues(subject, entityDefinition, id)
    : undefined;
  const nameError = decode(issues?.name);
  const valueError = decode(issues?.value);

  return (
    <Dialog
      open={open}
      onExitComplete={onExitComplete}
      closeDialog={requestClose}
      dismissible={!busy}
      title={intl.formatMessage(
        mode === 'edit'
          ? dynamicAttributeMessages.editTitle
          : dynamicAttributeMessages.createTitle,
      )}
      {...(mode !== 'edit' && {
        description: intl.formatMessage(dynamicAttributeMessages.addedTo, {
          entity: subject.entity,
          type: typeName,
        }),
      })}
      footer={
        <>
          <Button type="button" onClick={requestClose} disabled={busy}>
            {intl.formatMessage(commonMessages.cancel)}
          </Button>
          <Button type="submit" form={formId} color="primary" disabled={busy}>
            {intl.formatMessage(
              mode === 'createAndInsert'
                ? dynamicAttributeMessages.createAndInsert
                : mode === 'create'
                  ? dynamicAttributeMessages.create
                  : dynamicAttributeMessages.save,
            )}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={(event) => void submit(event)}>
        <DynamicAttributeFields
          subject={subject}
          codebook={codebook}
          entityDefinition={entityDefinition}
          id={id}
          draft={draft}
          onDraftChange={changeDraft}
          onDefinitionsChange={changeDefinitions}
          nameError={nameError}
          valueError={valueError}
          disabled={busy}
          valueLabelId={valueLabelId}
          valueHintId={valueHintId}
        />
        {refusal !== undefined && (
          <Alert variant="destructive">
            <AlertDescription>{decode(refusal)}</AlertDescription>
          </Alert>
        )}
      </form>
    </Dialog>
  );
}

/**
 * The fields of a dynamic attribute: its name, its description (a Label's is
 * Network Canvas's own, so it has no field), and its value with guidance on
 * what a dynamic attribute is for. Used by the dialog and by the popover
 * that a dynamic attribute's pill opens.
 */
export function DynamicAttributeFields({
  subject,
  codebook,
  entityDefinition,
  id,
  draft,
  onDraftChange,
  onDefinitionsChange,
  nameError,
  valueError,
  disabled,
  valueLabelId,
  valueHintId,
  after,
}: Readonly<{
  subject: CodebookSubject;
  codebook: Readonly<Codebook> | undefined;
  entityDefinition: EntityDefinition;
  id: string;
  draft: DynamicAttributeDraft;
  onDraftChange: (draft: DynamicAttributeDraft) => void;
  onDefinitionsChange: (
    update: (current: TextDefinitions) => TextDefinitions,
  ) => void;
  nameError?: string | undefined;
  valueError?: string | undefined;
  disabled: boolean;
  valueLabelId: string;
  valueHintId: string;
  /** Shown under the guidance, such as when changes are saved. */
  after?: ReactNode;
}>) {
  const intl = useAppIntl();
  const isLabel = id === LABEL_DEFINITION_KEY;
  return (
    <>
      {isLabel ? (
        <UnconnectedField
          name="dynamic-attribute-name"
          label={intl.formatMessage(dynamicAttributeMessages.nameLabel)}
          hint={intl.formatMessage(dynamicAttributeMessages.labelNameHint)}
          component={InputField}
          value={intl.formatMessage(nodeLabelNameMessages.labelName)}
          onChange={() => undefined}
          disabled
        />
      ) : (
        <>
          <UnconnectedField
            name="dynamic-attribute-name"
            label={intl.formatMessage(dynamicAttributeMessages.nameLabel)}
            component={InputField}
            value={draft.name}
            onChange={(name) => onDraftChange({ ...draft, name: name ?? '' })}
            required
            disabled={disabled}
            errors={nameError === undefined ? undefined : [nameError]}
            showErrors
          />
          <UnconnectedField
            name="dynamic-attribute-description"
            label={intl.formatMessage(
              dynamicAttributeMessages.descriptionLabel,
            )}
            hint={intl.formatMessage(dynamicAttributeMessages.descriptionHint)}
            component={InputField}
            value={draft.description ?? ''}
            onChange={(description) =>
              onDraftChange({ ...draft, description: description ?? '' })
            }
            disabled={disabled}
          />
        </>
      )}
      <div className="mb-8">
        <p id={valueLabelId} className="mb-2 font-semibold">
          {intl.formatMessage(dynamicAttributeMessages.valueLabel)}
        </p>
        <CodebookTextField
          id={`dynamic-attribute-${id}`}
          name="dynamic-attribute-value"
          ariaLabelledBy={valueLabelId}
          ariaDescribedBy={valueHintId}
          placeholder={intl.formatMessage(
            dynamicAttributeMessages.valuePlaceholder,
          )}
          disabled={disabled}
          subject={subject}
          definitionKey={id}
          entityDefinition={entityDefinition}
          codebook={codebook}
          text={draft.text}
          onTextChange={(text) => onDraftChange({ ...draft, text })}
          onDefinitionsChange={onDefinitionsChange}
        />
        {valueError !== undefined && (
          <p className="text-destructive mt-1 text-sm" role="alert">
            {valueError}
          </p>
        )}
        <Paragraph
          id={valueHintId}
          intent="smallText"
          emphasis="muted"
          className="mt-2"
        >
          {intl.formatMessage(dynamicAttributeMessages.valueHint)}
        </Paragraph>
        {after}
      </div>
    </>
  );
}

/** The entity type of a codebook as a subject, from an owner's entity. */
const subjectOfOwner = (
  owner: DynamicAttributeOwner,
): CodebookSubject | undefined => {
  if (owner.entity === 'ego') return { entity: 'ego' };
  return owner.type === undefined
    ? undefined
    : { entity: owner.entity, type: owner.type };
};

/** The entity type `subject` in `codebook`, as it is stored. */
const entityDefinitionIn = (
  codebook: Readonly<Codebook> | undefined,
  subject: CodebookSubject,
): EntityDefinition => {
  const definition =
    subject.entity === 'ego'
      ? codebook?.ego
      : codebook?.[subject.entity]?.[subject.type];
  return recordOf(definition);
};

/** The name of a node or edge type, for a sentence that names it. */
export const typeNameIn = (
  codebook: Readonly<Codebook> | undefined,
  subject: CodebookSubject,
): string => {
  const name = entityDefinitionIn(codebook, subject).name;
  return typeof name === 'string' ? name : '';
};

/**
 * The dialog that a text's Attribute menu opens with “Create dynamic
 * attribute”: it creates the dynamic attribute on the entity type of
 * `owner` in the codebook (`useCodebookDynamicAttributes`), then gives the
 * name by which the text shows it on the entity in context
 * (`<role>_dynamic_<id>`).
 */
export function CreateDynamicAttributeDialog({
  open,
  onClose,
  onExitComplete,
  owner,
  dynamicAttributeId,
  onCreated,
}: Readonly<{
  open: boolean;
  onClose: () => void;
  onExitComplete?: () => void;
  owner: DynamicAttributeOwner;
  dynamicAttributeId: string;
  onCreated: (valueName: string) => void;
}>) {
  const { codebook } = useProtocolContext();
  const { saveDynamicAttribute } = useCodebookDynamicAttributes();
  const subject = useMemo(() => subjectOfOwner(owner), [owner]);
  const { role } = owner;
  if (subject === undefined || !isAttributeDynamicValueRole(role)) return null;
  return (
    <DynamicAttributeDialog
      open={open}
      onClose={onClose}
      {...(onExitComplete !== undefined && { onExitComplete })}
      mode="createAndInsert"
      subject={subject}
      typeName={typeNameIn(codebook, subject)}
      codebook={codebook}
      entityDefinition={entityDefinitionIn(codebook, subject)}
      dynamicAttributeId={dynamicAttributeId}
      onSubmit={async ({ dynamicAttribute, definitions }) => {
        const outcome = await saveDynamicAttribute(
          subject,
          dynamicAttributeId,
          dynamicAttribute,
          definitions,
        );
        if (outcome.status === 'refused') return outcome.message;
        onCreated(
          dynamicValueNameFor({
            kind: 'dynamicAttribute',
            role,
            id: dynamicAttributeId,
          }),
        );
        return undefined;
      }}
    />
  );
}
