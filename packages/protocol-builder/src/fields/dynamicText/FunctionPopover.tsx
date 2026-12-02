import { ArrowRight } from 'lucide-react';
import {
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import { firstSettingsControlIn } from '@codaco/fresco-ui/form/fields/RichTextEditor';
import SelectField from '@codaco/fresco-ui/form/fields/Select/Styled';
import { Popover } from '@codaco/fresco-ui/Popover';
import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  type Codebook,
  codebookDefinitionsOf,
  type DynamicValueRole,
  dynamicAttributeValueNames,
  dynamicValueNameFor,
  findAttributeCandidates,
  type FunctionKind,
  type FunctionNodeRole,
  FunctionNodeRoleSchema,
  type FunctionUse,
  FunctionUseSchema,
  functionInputName,
  functionReadsDynamicAttribute,
  LABEL_DEFINITION_KEY,
  parseDynamicValueName,
} from '@codaco/protocol-validation';

import { StageEditorFormContext } from '../../form/stageEditorContext.ts';
import { functionRoleOf } from '../../localization/dynamicValueCatalog.ts';
import { useHasProtocolBuilderHost } from '../../state/context.ts';
import { nodeTypeColor } from '../attributeGroups.ts';
import EntityTypePickerField from '../EntityTypePickerField.tsx';
import { IntegerFieldControl } from '../IntegerField.tsx';
import type { VariablePickerOption } from '../VariablePickerField.tsx';
import VariablePickerField from '../VariablePickerField.tsx';
import { VariablePill } from '../VariablePill.tsx';
import type { ValuePopoverProps } from './codebookDefinitionSlot.ts';
import {
  type FunctionSettingsSource,
  type TextOwner,
  useDynamicTextEnvironment,
} from './editorEnvironment.ts';
import {
  type CatalogFunction,
  FUNCTION_CATALOG,
  firstLettersOf,
  functionName,
  functionsOf,
  initialsOf,
  TODAY,
} from './functionCatalog.ts';
import {
  PillPopoverContent,
  PillPopoverHeading,
} from './PillPopoverContent.tsx';
import { RemoveFromWordingButton } from './RemoveFromWordingButton.tsx';

const messages = defineMessages({
  findAttributeDescription: {
    id: 'protocolBuilder.functions.findAttributeDescription',
    defaultMessage:
      'Shows the answer to the first of the node’s text attributes whose name contains this text and that has an answer. An attribute whose name is exactly this text is tried first, then the others in codebook order.',
    description:
      'Explains the function Find attribute in its settings. The codebook is where the protocol defines its node types and their attributes; codebook order is the order in which the attributes are listed there.',
  },
  nodeNumberDescription: {
    id: 'protocolBuilder.functions.nodeNumberDescription',
    defaultMessage:
      'The node’s position among the {nodeType} nodes, in the order in which they were added: 1, 2, 3 and so on. When a node is deleted, the nodes after it are numbered again.',
    description:
      'Explains the function Node number in its settings. nodeType is the name of the node type, such as “Person”.',
  },
  nodeNumberAnyTypeDescription: {
    id: 'protocolBuilder.functions.nodeNumberAnyTypeDescription',
    defaultMessage:
      'The node’s position among the nodes of its type, in the order in which they were added: 1, 2, 3 and so on. When a node is deleted, the nodes after it are numbered again.',
    description:
      'Explains the function Node number in its settings, for a node that can be of any type (one end of an edge).',
  },
  numberOfNodesDescription: {
    id: 'protocolBuilder.functions.numberOfNodesDescription',
    defaultMessage: 'How many nodes of a type the network contains.',
    description: 'Explains the function Number of nodes in its settings.',
  },
  firstLettersDescription: {
    id: 'protocolBuilder.functions.firstLettersDescription',
    defaultMessage: 'Shows the first letters of the answer to an attribute.',
    description: 'Explains the function First letters in its settings.',
  },
  initialsDescription: {
    id: 'protocolBuilder.functions.initialsDescription',
    defaultMessage:
      'Shows the first letter of each word of the answer to an attribute.',
    description: 'Explains the function Initials in its settings.',
  },
  todayDescription: {
    id: 'protocolBuilder.functions.todayDescription',
    defaultMessage:
      'The date on the day of the interview, written in the way that is usual in the participant’s language.',
    description: 'Explains the function Today’s date in its settings.',
  },
  noSettings: {
    id: 'protocolBuilder.functions.noSettings',
    defaultMessage: 'This function has no settings.',
    description:
      'Shown in the settings of a function that has none to choose, such as Node number or Today’s date.',
  },
  searchLabel: {
    id: 'protocolBuilder.functions.searchLabel',
    defaultMessage: 'Text to look for',
    description:
      'Label of the box in the settings of the function Find attribute where the researcher types the text that it looks for in the names of the node’s attributes, such as “name”.',
  },
  searchRequired: {
    id: 'protocolBuilder.functions.searchRequired',
    defaultMessage: 'Enter the text to look for.',
    description:
      'Shown under the box for the text that the function Find attribute looks for, while the box is empty.',
  },
  searchHasSpaces: {
    id: 'protocolBuilder.functions.searchHasSpaces',
    defaultMessage: 'The text cannot start or end with a space.',
    description:
      'Shown under the box for the text that the function Find attribute looks for, when the text starts or ends with a space.',
  },
  searchTooLong: {
    id: 'protocolBuilder.functions.searchTooLong',
    defaultMessage:
      'The text can be at most {maxLength, plural, one {# character} other {# characters}} long.',
    description:
      'Shown under the box for the text that the function Find attribute looks for, when the text is longer than the protocol allows. maxLength is the largest number of characters allowed, such as 100.',
  },
  matchesNow: {
    id: 'protocolBuilder.functions.matchesNow',
    defaultMessage: 'Attributes of {nodeType} nodes that it finds now',
    description:
      'Heading above the attributes that the function Find attribute would look at today, in the order in which it looks at them. nodeType is the name of the node type, such as “Person”.',
  },
  noMatches: {
    id: 'protocolBuilder.functions.noMatches',
    defaultMessage:
      'No text attribute of {nodeType} nodes has a name that contains this text.',
    description:
      'Shown in the settings of the function Find attribute when none of the text attributes of the node type has a name that contains the text that it looks for. nodeType is the name of the node type, such as “Person”.',
  },
  valueLabel: {
    id: 'protocolBuilder.functions.valueLabel',
    defaultMessage: 'Attribute',
    description:
      'Label of the control in the settings of the functions First letters and Initials where the researcher chooses the attribute whose answer the function reads.',
  },
  valueHint: {
    id: 'protocolBuilder.functions.valueHint',
    defaultMessage:
      'The attribute can also be a dynamic attribute or another function.',
    description:
      'Guidance under the attribute control in the settings of the functions First letters and Initials. A dynamic attribute is wording that the codebook defines for a node type, an edge type or the participant; a function is a calculation that Network Canvas provides.',
  },
  valueHintForRules: {
    id: 'protocolBuilder.functions.valueHintForRules',
    defaultMessage: 'The attribute can also be another function.',
    description:
      'Guidance under the attribute control in the settings of the functions First letters and Initials, where a rule compares the function’s result (so a dynamic attribute cannot be chosen).',
  },
  valueRequired: {
    id: 'protocolBuilder.functions.valueRequired',
    defaultMessage: 'Choose an attribute.',
    description:
      'Shown under the attribute control in the settings of the functions First letters and Initials while no attribute is chosen.',
  },
  noTextValues: {
    id: 'protocolBuilder.functions.noTextValues',
    defaultMessage: 'There is no attribute that contains text to choose here.',
    description:
      'Shown in place of the attribute list in the settings of the functions First letters and Initials, when the entity has no attribute that records text.',
  },
  countLabel: {
    id: 'protocolBuilder.functions.countLabel',
    defaultMessage: 'How many letters',
    description:
      'Label of the box in the settings of the function First letters where the researcher chooses how many letters it keeps.',
  },
  countInvalid: {
    id: 'protocolBuilder.functions.countInvalid',
    defaultMessage: 'Enter a whole number from {min} to {max}.',
    description:
      'Shown under the box for how many letters the function First letters keeps, when what is entered is not a whole number in the range that the protocol allows. min and max are the smallest and largest numbers allowed, such as 1 and 100.',
  },
  nodeTypeLabel: {
    id: 'protocolBuilder.functions.nodeTypeLabel',
    defaultMessage: 'Node type',
    description:
      'Label of the control in the settings of the function Number of nodes where the researcher chooses the node type whose nodes it counts.',
  },
  nodeTypePlaceholder: {
    id: 'protocolBuilder.functions.nodeTypePlaceholder',
    defaultMessage: 'Choose a node type',
    description:
      'Shown in the node type control of the settings of the function Number of nodes before the researcher has chosen the node type whose nodes it counts.',
  },
  nodeTypeRequired: {
    id: 'protocolBuilder.functions.nodeTypeRequired',
    defaultMessage: 'Choose a node type.',
    description:
      'Shown under the node type control in the settings of the function Number of nodes while no node type is chosen.',
  },
  exampleName: {
    id: 'protocolBuilder.functions.exampleName',
    defaultMessage: 'Alice',
    description:
      'A first name used in an example of what the function First letters does, such as “Alice becomes A”. Use a common first name in your language.',
  },
  exampleFullName: {
    id: 'protocolBuilder.functions.exampleFullName',
    defaultMessage: 'Alice Smith',
    description:
      'A first name and a family name used in an example of what the function Initials does, such as “Alice Smith becomes AS”. Use a common full name in your language.',
  },
  example: {
    id: 'protocolBuilder.functions.example',
    defaultMessage: 'For example, <b>{example}</b> becomes <b>{result}</b>.',
    description:
      'An example of what the function First letters or Initials does to an answer, under its settings. example is a name, such as “Alice Smith”; result is what the function makes of it, such as “AS”. The b tags make both bold.',
  },
  insert: {
    id: 'protocolBuilder.functions.insert',
    defaultMessage: 'Insert',
    description:
      'Button under the settings of a function chosen from the list of what can be inserted into text, which puts the function into the text with these settings.',
  },
  back: {
    id: 'protocolBuilder.functions.back',
    defaultMessage: 'Back',
    description:
      'Button under the settings of a function chosen from the list of what can be inserted into text, which goes back to the list without inserting it.',
  },
});

const exampleTags = {
  b: (chunks: ReactNode) => <strong key="b">{chunks}</strong>,
};

/** A function's settings while they are being chosen, any of them unset. */
export type FunctionDraft = Readonly<{
  search?: string;
  value?: string;
  count?: number | string;
  nodeType?: string;
}>;

/** The settings of a stored use of a function, to edit. */
const draftOfUse = (use: FunctionUse): FunctionDraft => {
  switch (use.function) {
    case 'findAttribute':
      return { search: use.search };
    case 'numberOfNodes':
      return { nodeType: use.nodeType };
    case 'firstLetters':
      return { value: use.value, count: use.count };
    case 'initials':
      return { value: use.value };
    case 'nodeNumber':
    default:
      return {};
  }
};

/** What a new use of a function starts with. */
export const initialDraft = (
  kind: FunctionKind,
  source: Pick<FunctionSettingsSource, 'codebook'>,
): FunctionDraft => {
  if (kind === 'firstLetters') return { count: 1 };
  if (kind === 'numberOfNodes') {
    // Where there is only one node type, it is the one to count.
    const types = Object.keys(source.codebook?.node ?? {});
    return types.length === 1 && types[0] !== undefined
      ? { nodeType: types[0] }
      : {};
  }
  return {};
};

const asNodeRole = (
  role: DynamicValueRole | undefined,
): FunctionNodeRole | undefined => {
  const parsed = FunctionNodeRoleSchema.safeParse(role);
  return parsed.success ? parsed.data : undefined;
};

/**
 * The use of a function that a draft describes, read on the node `role`
 * where the function is about a node, or undefined while a setting is
 * missing or refused.
 */
export const functionUseOfDraft = (
  kind: FunctionKind,
  role: DynamicValueRole | undefined,
  draft: FunctionDraft,
): FunctionUse | undefined => {
  const about = asNodeRole(role);
  const candidate = (() => {
    switch (kind) {
      case 'findAttribute':
        return { function: kind, about, search: draft.search };
      case 'nodeNumber':
        return { function: kind, about };
      case 'numberOfNodes':
        return { function: kind, nodeType: draft.nodeType };
      case 'firstLetters':
        return { function: kind, value: draft.value, count: draft.count };
      case 'initials':
      default:
        return { function: kind, value: draft.value };
    }
  })();
  const parsed = FunctionUseSchema.safeParse(candidate);
  return parsed.success ? parsed.data : undefined;
};

/**
 * The limits that the protocol puts on the settings of functions, read from
 * the schema that refuses a setting beyond them (`FunctionUseSchema`), so
 * that they are written once.
 */
const SETTING_LIMITS = (() => {
  let searchMaxLength: number | null = null;
  let countMin: number | null = null;
  let countMax: number | null = null;
  for (const option of FunctionUseSchema.options) {
    const { shape } = option;
    if ('search' in shape) searchMaxLength = shape.search.maxLength;
    if ('count' in shape) {
      countMin = shape.count.minValue;
      countMax = shape.count.maxValue;
    }
  }
  if (searchMaxLength === null || countMin === null || countMax === null) {
    throw new Error(
      'The schema of the functions no longer gives the limits of their settings.',
    );
  }
  return { searchMaxLength, countMin, countMax };
})();

/** Why a setting of a draft is refused, by setting. */
const draftProblems = (
  kind: FunctionKind,
  draft: FunctionDraft,
): Partial<Record<keyof FunctionDraft, keyof typeof messages>> => {
  const parameters = FUNCTION_CATALOG[kind].parameters;
  const problems: Partial<Record<keyof FunctionDraft, keyof typeof messages>> =
    {};
  if (parameters.includes('search')) {
    const search = draft.search ?? '';
    if (search.trim() === '') problems.search = 'searchRequired';
    else if (search !== search.trim()) problems.search = 'searchHasSpaces';
    else if (search.length > SETTING_LIMITS.searchMaxLength) {
      problems.search = 'searchTooLong';
    }
  }
  if (parameters.includes('value') && (draft.value ?? '') === '') {
    problems.value = 'valueRequired';
  }
  if (parameters.includes('count')) {
    const { count } = draft;
    if (
      typeof count !== 'number' ||
      !Number.isInteger(count) ||
      count < SETTING_LIMITS.countMin ||
      count > SETTING_LIMITS.countMax
    ) {
      problems.count = 'countInvalid';
    }
  }
  if (parameters.includes('nodeType') && (draft.nodeType ?? '') === '') {
    problems.nodeType = 'nodeTypeRequired';
  }
  return problems;
};

/**
 * Whether the value `name` reads a Label or a dynamic attribute, directly or
 * through the functions whose results it takes.
 */
const readsDynamicAttribute = (
  name: string,
  functions: Readonly<Record<string, FunctionUse>>,
): boolean => {
  const parsed = parseDynamicValueName(name);
  if (parsed?.kind === 'label' || parsed?.kind === 'dynamicAttribute') {
    return true;
  }
  return (
    parsed?.kind === 'function' &&
    functionReadsDynamicAttribute(parsed.id, functions)
  );
};

/**
 * Whether the value `name` reads the use of a function `id`: through the
 * value that each function reads, and through the definitions whose text
 * it shows (`definitionReads` gives the values that one shows). A use that
 * read such a value would read its own result, which the protocol refuses.
 */
const readsFunctionUse = (
  name: string,
  id: string,
  functions: Readonly<Record<string, FunctionUse>>,
  definitionReads: (name: string) => readonly string[],
): boolean => {
  const visited = new Set<string>();
  const pending = [name];
  while (pending.length > 0) {
    const next = pending.pop();
    if (next === undefined || visited.has(next)) continue;
    visited.add(next);
    const parsed = parseDynamicValueName(next);
    if (parsed?.kind === 'function') {
      if (parsed.id === id) return true;
      const use = Object.hasOwn(functions, parsed.id)
        ? functions[parsed.id]
        : undefined;
      const input = use === undefined ? undefined : functionInputName(use);
      if (input !== undefined) pending.push(input);
    } else {
      pending.push(...definitionReads(next));
    }
  }
  return false;
};

/**
 * The values that the text of the owner's Label or dynamic attribute
 * `name` shows, for a codebook owner, read from the codebook. The
 * definition being edited is read as showing the use `editing`, whose pill
 * it contains before the codebook does. A stage's functions are never shown
 * by a definition, whose text declares its own.
 */
const ownDefinitionReads =
  (
    owner: TextOwner,
    codebook: Readonly<Codebook> | undefined,
    editing: string,
  ) =>
  (name: string): readonly string[] => {
    if (owner.kind !== 'codebook') return [];
    const parsed = parseDynamicValueName(name);
    const key =
      parsed?.kind === 'label' && parsed.role === owner.entity
        ? LABEL_DEFINITION_KEY
        : parsed?.kind === 'dynamicAttribute' && parsed.role === owner.entity
          ? parsed.id
          : undefined;
    if (key === undefined) return [];
    if (key === owner.definition) return [functionValueName(editing)];
    const entityDefinition =
      owner.entity === 'ego'
        ? codebook?.ego
        : owner.type === undefined
          ? undefined
          : codebook?.[owner.entity]?.[owner.type];
    const definitions = codebookDefinitionsOf(entityDefinition);
    return Object.hasOwn(definitions, key)
      ? dynamicAttributeValueNames(definitions[key])
      : [];
  };

/**
 * Whether a value reads the owner's use of a function `id`, so that the use
 * cannot read it: a function that reads it, or a Label or dynamic attribute
 * of a codebook owner whose text shows it.
 */
export const readersOfUse =
  (
    id: string,
    functions: Readonly<Record<string, FunctionUse>>,
    owner: TextOwner,
    codebook: Readonly<Codebook> | undefined,
  ) =>
  (name: string): boolean =>
    readsFunctionUse(
      name,
      id,
      functions,
      ownDefinitionReads(owner, codebook, id),
    );

/**
 * The values that First letters and Initials can read on the entity `role`:
 * its text attributes, its Label and dynamic attributes (unless the source
 * reads none), and the uses of functions read on it whose result is text.
 * A value that `refuses` names is not offered: for a use being edited,
 * every value that reads it.
 */
export const textValueChoices = (
  source: FunctionSettingsSource,
  role: DynamicValueRole | undefined,
  refuses?: (name: string) => boolean,
): VariablePickerOption[] => {
  const functions = Object.fromEntries(
    source.choices.flatMap((choice) =>
      choice.function === undefined
        ? []
        : [[choice.variableId, choice.function]],
    ),
  );
  return source.choices.flatMap((choice): VariablePickerOption[] => {
    if (choice.role !== role) return [];
    const readable =
      (choice.kind === 'attribute' &&
        choice.variableType === 'text' &&
        choice.unshowable === undefined) ||
      (source.readsDynamicAttributes &&
        (choice.kind === 'label' || choice.kind === 'dynamicAttribute')) ||
      (choice.kind === 'function' &&
        choice.variableType === 'text' &&
        (source.readsDynamicAttributes ||
          !readsDynamicAttribute(choice.name, functions)));
    if (!readable || refuses?.(choice.name) === true) return [];
    return [
      {
        value: choice.name,
        label: presentationalTextValue(source.naming.valueLabel(choice)),
      },
    ];
  });
};

/**
 * The settings of one function: its name, what it does, and a control for
 * each setting that it has. `role` is the entity that it is read on, which
 * decides what its settings offer. Used in the popover that a function's
 * pill opens, in the step of the Insert attribute menu that comes before a
 * function is inserted, and in the rule editor.
 */
export function FunctionSettings({
  kind,
  role,
  draft,
  onDraftChange,
  source,
  refuses,
  readOnly = false,
  showProblems = true,
  headingAbove = false,
}: Readonly<{
  kind: CatalogFunction;
  role: DynamicValueRole | undefined;
  draft: FunctionDraft;
  onDraftChange: (draft: FunctionDraft) => void;
  source: FunctionSettingsSource;
  /** A value that is not offered to read: one that reads the use being edited. */
  refuses?: (name: string) => boolean;
  readOnly?: boolean;
  /** Whether a setting that is missing says so. */
  showProblems?: boolean;
  /**
   * Whether the name of the function is drawn above what scrolls, in the
   * heading of the pill's popover that the settings are in
   * (`PillPopoverHeading`).
   */
  headingAbove?: boolean;
}>) {
  const intl = useAppIntl();
  const id = useId();
  const entity = source.entities.find((each) => each.role === role);
  const nodeTypes = Object.entries(source.codebook?.node ?? {});
  // In a stage editor, the node type is chosen as every node type of the
  // stage editor is; elsewhere (a codebook's own text), from a list of the
  // codebook's types, each with its colour.
  const hasHost = useHasProtocolBuilderHost();
  const stageForm = useContext(StageEditorFormContext);
  const choosesTypeInStage = hasHost && stageForm !== null;
  /** What the node type's control takes, whichever control it is. */
  const nodeTypeField = {
    name: `${id}-nodeType`,
    label: intl.formatMessage(messages.nodeTypeLabel),
    value: draft.nodeType,
    readOnly,
    onChange: (next: unknown) =>
      onDraftChange({
        ...draft,
        nodeType: typeof next === 'string' ? next : '',
      }),
  };
  const nodeTypeName = (type: string | undefined) => {
    const name =
      type === undefined ? undefined : source.codebook?.node?.[type]?.name;
    return typeof name === 'string' ? name : undefined;
  };
  const problems = kind === TODAY ? {} : draftProblems(kind, draft);
  const errorsOf = (setting: keyof FunctionDraft) => {
    const problem = problems[setting];
    return problem === undefined
      ? []
      : [
          intl.formatMessage(messages[problem], {
            maxLength: SETTING_LIMITS.searchMaxLength,
            min: SETTING_LIMITS.countMin,
            max: SETTING_LIMITS.countMax,
          }),
        ];
  };
  const description = (() => {
    switch (kind) {
      case 'findAttribute':
        return intl.formatMessage(messages.findAttributeDescription);
      case 'nodeNumber': {
        const typeName = nodeTypeName(entity?.type);
        return typeName === undefined
          ? intl.formatMessage(messages.nodeNumberAnyTypeDescription)
          : intl.formatMessage(messages.nodeNumberDescription, {
              nodeType: typeName,
            });
      }
      case 'numberOfNodes':
        return intl.formatMessage(messages.numberOfNodesDescription);
      case 'firstLetters':
        return intl.formatMessage(messages.firstLettersDescription);
      case 'initials':
        return intl.formatMessage(messages.initialsDescription);
      case TODAY:
      default:
        return intl.formatMessage(messages.todayDescription);
    }
  })();
  const parameters = FUNCTION_CATALOG[kind].parameters;
  const heading = (
    <Heading level="h4" margin="none" id={`${id}-title`}>
      {functionName(intl, kind)}
    </Heading>
  );

  return (
    // Each field is spaced by its own margin.
    <div data-function-settings={kind}>
      {headingAbove ? (
        <PillPopoverHeading>{heading}</PillPopoverHeading>
      ) : (
        heading
      )}
      <Paragraph intent="smallText" emphasis="muted">
        {description}
      </Paragraph>
      {parameters.length === 0 && (
        <Paragraph intent="smallText" emphasis="muted">
          {intl.formatMessage(messages.noSettings)}
        </Paragraph>
      )}
      {parameters.includes('search') && (
        <>
          <UnconnectedField
            name={`${id}-search`}
            label={intl.formatMessage(messages.searchLabel)}
            component={InputField}
            value={draft.search ?? ''}
            readOnly={readOnly}
            errors={errorsOf('search')}
            showErrors={showProblems && problems.search !== undefined}
            onChange={(next: string | undefined) =>
              onDraftChange({ ...draft, search: next ?? '' })
            }
          />
          <FindAttributePreview
            search={draft.search ?? ''}
            type={entity?.type}
            source={source}
          />
        </>
      )}
      {parameters.includes('value') && (
        <UnconnectedField
          name={`${id}-value`}
          label={intl.formatMessage(messages.valueLabel)}
          hint={intl.formatMessage(
            source.readsDynamicAttributes
              ? messages.valueHint
              : messages.valueHintForRules,
          )}
          component={VariablePickerField}
          options={textValueChoices(source, role, refuses)}
          optionPill={(option: VariablePickerOption) =>
            source.naming.pillFor(option.value)
          }
          emptyMessage={intl.formatMessage(messages.noTextValues)}
          value={draft.value}
          readOnly={readOnly}
          errors={errorsOf('value')}
          showErrors={showProblems && problems.value !== undefined}
          onChange={(next: string | undefined) =>
            onDraftChange({ ...draft, value: next ?? '' })
          }
        />
      )}
      {parameters.includes('count') && (
        <UnconnectedField
          name={`${id}-count`}
          label={intl.formatMessage(messages.countLabel)}
          component={IntegerFieldControl}
          value={draft.count}
          readOnly={readOnly}
          errors={errorsOf('count')}
          showErrors={showProblems && problems.count !== undefined}
          onChange={(next: number | string | undefined) =>
            onDraftChange({ ...draft, count: next ?? '' })
          }
        />
      )}
      {parameters.includes('nodeType') &&
        (choosesTypeInStage ? (
          <UnconnectedField
            {...nodeTypeField}
            errors={errorsOf('nodeType')}
            showErrors={showProblems && problems.nodeType !== undefined}
            component={EntityTypePickerField}
            entityType="node"
            // A function counts the nodes of a type that the protocol
            // already has: there is nothing here to make a type for.
            allowCodebookEditing={false}
          />
        ) : (
          <UnconnectedField
            {...nodeTypeField}
            errors={errorsOf('nodeType')}
            showErrors={showProblems && problems.nodeType !== undefined}
            component={SelectField}
            placeholder={intl.formatMessage(messages.nodeTypePlaceholder)}
            options={nodeTypes.map(([type, definition]) => {
              const color = nodeTypeColor(source.codebook, type);
              return {
                value: type,
                label:
                  typeof definition.name === 'string' ? definition.name : type,
                ...(color !== undefined && { color }),
              };
            })}
          />
        ))}
      {(kind === 'firstLetters' || kind === 'initials') && (
        <Paragraph intent="smallText" emphasis="muted">
          {intl.formatMessage(messages.example, {
            ...exampleOf(kind, draft, intl.locale, (descriptor) =>
              intl.formatMessage(descriptor),
            ),
            ...exampleTags,
          })}
        </Paragraph>
      )}
    </div>
  );
}

/** What First letters or Initials makes of an example name, with these settings. */
const exampleOf = (
  kind: 'firstLetters' | 'initials',
  draft: FunctionDraft,
  locale: string,
  say: (descriptor: (typeof messages)['exampleName']) => string,
): Readonly<{ example: string; result: string }> => {
  if (kind === 'initials') {
    const example = say(messages.exampleFullName);
    return { example, result: initialsOf(example, locale) };
  }
  const example = say(messages.exampleName);
  const count = typeof draft.count === 'number' ? draft.count : 1;
  return { example, result: firstLettersOf(example, count, locale) };
};

/**
 * The attributes that Find attribute would look at today, in the order in
 * which it looks at them, for a node of a known type.
 */
function FindAttributePreview({
  search,
  type,
  source,
}: Readonly<{
  search: string;
  type: string | undefined;
  source: FunctionSettingsSource;
}>) {
  const intl = useAppIntl();
  const definition =
    type === undefined ? undefined : source.codebook?.node?.[type];
  if (definition === undefined || search.trim() === '') return null;
  const variables = definition.variables ?? {};
  const matches = findAttributeCandidates(search, variables);
  const nodeType = typeof definition.name === 'string' ? definition.name : type;
  if (matches.length === 0) {
    return (
      <Paragraph
        intent="smallText"
        emphasis="muted"
        data-find-attribute-matches=""
      >
        {intl.formatMessage(messages.noMatches, { nodeType })}
      </Paragraph>
    );
  }
  return (
    <div data-find-attribute-matches="">
      <Paragraph intent="smallText" margin="none">
        {intl.formatMessage(messages.matchesNow, { nodeType })}
      </Paragraph>
      <ol className="mt-2 mb-4 flex flex-wrap items-center gap-1.5">
        {matches.map((variableId, index) => (
          <li key={variableId} className="flex items-center gap-1.5">
            {index > 0 && (
              <ArrowRight aria-hidden className="size-4 rtl:-scale-x-100" />
            )}
            <VariablePill
              name={variables[variableId]?.name ?? variableId}
              kind="text"
              size="sm"
            />
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * The step of the Insert attribute menu that comes before a function with
 * settings is inserted: its settings, then Insert, which hands over the use
 * that they describe, and Back to the list.
 */
export function FunctionInsertStep({
  kind,
  role,
  source,
  onInsert,
  onBack,
}: Readonly<{
  kind: FunctionKind;
  role: DynamicValueRole | undefined;
  source: FunctionSettingsSource;
  onInsert: (use: FunctionUse) => void;
  onBack: () => void;
}>) {
  const intl = useAppIntl();
  const [draft, setDraft] = useState(() => initialDraft(kind, source));
  const [tried, setTried] = useState(false);
  const use = functionUseOfDraft(kind, role, draft);
  // The step takes the keyboard on its first setting as it opens, in place
  // of the list's search box, which goes with the list.
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (form.current !== null) firstSettingsControlIn(form.current)?.focus();
  }, []);
  return (
    <form
      ref={form}
      // As wide as the list's popover, which it is drawn in, up to a width
      // that its sentences read well at; it scrolls within the room that the
      // popover has on screen.
      className="min-h-0 w-full max-w-96 overflow-y-auto p-3"
      onSubmit={(event) => {
        event.preventDefault();
        // The step is drawn in the menu's popover, outside the page's own
        // form in the document but inside it in React, which would hand
        // the submit on to it: inserting a function must not save the stage.
        event.stopPropagation();
        setTried(true);
        if (use !== undefined) onInsert(use);
      }}
    >
      <FunctionSettings
        kind={kind}
        role={role}
        draft={draft}
        onDraftChange={setDraft}
        source={source}
        showProblems={tried}
      />
      {/* Spaced here: the settings' last field or note has no margin. */}
      <div className="mt-6 flex justify-end gap-2">
        <Button type="button" size="sm" variant="text" onClick={onBack}>
          {intl.formatMessage(messages.back)}
        </Button>
        <Button type="submit" size="sm" color="primary">
          {intl.formatMessage(messages.insert)}
        </Button>
      </div>
    </form>
  );
}

/**
 * The popover that a function's pill opens: the function's settings, which
 * change the use that the pill shows as they are chosen, and Remove from
 * this wording. Today's date has no settings. A setting that is missing is
 * said, and changes nothing until it is given. Read inside a text's editor,
 * whose owner declares the use (`DynamicTextEnvironment`).
 */
export function FunctionPopover({
  anchor,
  open,
  onOpenChange,
  valueName,
  onRemove,
}: ValuePopoverProps) {
  const intl = useAppIntl();
  const environment = useDynamicTextEnvironment();
  const parsed = parseDynamicValueName(valueName);
  const functionId = parsed?.kind === 'function' ? parsed.id : undefined;
  const functions = functionsOf(environment.definitions.functions);
  const stored =
    functionId !== undefined && Object.hasOwn(functions, functionId)
      ? functions[functionId]
      : undefined;
  const kind: CatalogFunction | undefined =
    parsed?.kind === 'intrinsic' && parsed.name === 'now'
      ? TODAY
      : stored?.function;
  if (kind === undefined) return null;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PillPopoverContent
        anchor={anchor}
        aria-label={functionName(intl, kind)}
        className="w-[min(28rem,90vw)]"
      >
        {/* Drawn only while the popover is open, so that its settings start
            from the stored use each time that it opens. */}
        <FunctionPopoverSettings
          key={valueName}
          kind={kind}
          valueName={valueName}
          functionId={functionId}
          stored={stored}
          functions={functions}
          {...(onRemove !== undefined && {
            onRemove: () => {
              onRemove();
              onOpenChange(false);
            },
          })}
        />
      </PillPopoverContent>
    </Popover>
  );
}

function FunctionPopoverSettings({
  kind,
  valueName,
  functionId,
  stored,
  functions,
  onRemove,
}: Readonly<{
  kind: CatalogFunction;
  valueName: string;
  functionId: string | undefined;
  stored: FunctionUse | undefined;
  functions: Readonly<Record<string, FunctionUse>>;
  onRemove?: () => void;
}>) {
  const environment = useDynamicTextEnvironment();
  const [draft, setDraft] = useState<FunctionDraft>(() =>
    stored === undefined ? {} : draftOfUse(stored),
  );
  const { writeDefinitions } = environment;
  const source: FunctionSettingsSource = {
    naming: environment.naming,
    choices: environment.choices,
    entities: environment.entities,
    codebook: environment.codebook,
    readsDynamicAttributes: true,
  };
  const role =
    stored === undefined ? undefined : functionRoleOf(stored, functions);
  const editable = environment.editable && writeDefinitions !== undefined;
  const refuses =
    functionId === undefined
      ? undefined
      : readersOfUse(
          functionId,
          functions,
          environment.owner,
          environment.codebook,
        );

  const change = (next: FunctionDraft) => {
    setDraft(next);
    if (stored === undefined || functionId === undefined || kind === TODAY) {
      return;
    }
    const use = functionUseOfDraft(kind, role, next);
    if (use === undefined) return;
    writeDefinitions?.((current) => ({
      ...current,
      functions: { ...current.functions, [functionId]: use },
    }));
  };

  return (
    <div data-function-popover={valueName}>
      <FunctionSettings
        kind={kind}
        role={role}
        draft={draft}
        onDraftChange={change}
        source={source}
        {...(refuses !== undefined && { refuses })}
        readOnly={!editable}
        headingAbove
      />
      {onRemove !== undefined && environment.editable && (
        // Spaced here: the settings' last field or note has no margin.
        <div className="border-outline mt-4 flex justify-end border-t pt-3">
          <RemoveFromWordingButton onRemove={onRemove} />
        </div>
      )}
    </div>
  );
}

/** The name that the text gives a use of a function. */
export const functionValueName = (id: string): string =>
  dynamicValueNameFor({ kind: 'function', id });
