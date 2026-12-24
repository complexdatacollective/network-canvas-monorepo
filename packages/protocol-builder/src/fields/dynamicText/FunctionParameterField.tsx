import { ArrowRight, Plus } from 'lucide-react';
import { type ReactNode, useContext, useId, useRef, useState } from 'react';

import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import DatePickerField from '@codaco/fresco-ui/form/fields/DatePicker';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import RadioGroupField from '@codaco/fresco-ui/form/fields/RadioGroup';
import SelectField from '@codaco/fresco-ui/form/fields/Select/Styled';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  findAttributeCandidates,
  type FunctionKind,
  type FunctionParameterDefinition,
} from '@codaco/protocol-validation';

import { StageEditorFormContext } from '../../form/stageEditorContext.ts';
import { useProtocolLocalization } from '../../localization/ProtocolLocalization.tsx';
import { useHasProtocolBuilderHost } from '../../state/context.ts';
import { nodeTypeColor } from '../attributeGroups.ts';
import EntityTypePickerField from '../EntityTypePickerField.tsx';
import { VariablePill } from '../VariablePill.tsx';
import type { FunctionParameterSource } from './editorEnvironment.ts';
import { valueDescription } from './entityGroups.ts';
import {
  firstLettersOf,
  functionName,
  functionParameterMessages,
  functionParameters,
  functionDescription,
  initialsOf,
} from './functionCatalog.ts';
import {
  FunctionParameterMenu,
  literalMessages,
} from './FunctionParameterMenu.tsx';
import {
  chosenInSlot,
  clearedSlot,
  type FunctionPillData,
  type FunctionUseDraft,
  isWithinControl,
  parameterProblemOf,
  parameterProblemText,
  parameterValueOf,
  parameterValuesOf,
  type SlotChoice,
  slotKeyOf,
  slotShapeOf,
  subjectRoleOf,
  typedIntoSlot,
  withAddedValue,
  withoutValueAt,
} from './functionPill.ts';
import { PillPopoverHeading } from './PillPopoverContent.tsx';

const messages = defineMessages({
  findAttributeDescription: {
    id: 'protocolBuilder.functions.findAttributeDescription',
    defaultMessage:
      'Shows the answer to the first of the node’s Text attributes that has an answer and whose name contains the text to look for. When the text to look for is a regular expression, the attribute’s name must match the regular expression instead. Attributes whose whole name is the text to look for, or whose whole name matches the regular expression, are tried first. The other attributes are tried after them. Within each of these two groups, attributes are tried in the order in which the codebook lists them.',
    description:
      'Explains the function Find attribute above its parameters. “Text” is the name that Architect gives to the type of attribute that stores text, and must match its own translation. A regular expression is a pattern of text written in a standard notation. The codebook is where the protocol defines its node types and their attributes.',
  },
  nodeNumberDescription: {
    id: 'protocolBuilder.functions.nodeNumberDescription',
    defaultMessage:
      'The node’s position among the {nodeType} nodes, in the order in which they were added: 1, 2, 3 and so on. When a node is deleted, the nodes after it are numbered again.',
    description:
      'Explains the function Node number above its parameters. nodeType is the name of the node type, such as “Person”.',
  },
  nodeNumberAnyTypeDescription: {
    id: 'protocolBuilder.functions.nodeNumberAnyTypeDescription',
    defaultMessage:
      'The node’s position among the nodes of its type, in the order in which they were added: 1, 2, 3 and so on. When a node is deleted, the nodes after it are numbered again.',
    description:
      'Explains the function Node number above its parameters, for a node that can be of any type (one end of an edge).',
  },
  noParameters: {
    id: 'protocolBuilder.functions.noParameters',
    defaultMessage: 'This function has no parameters.',
    description:
      'Shown in the popover of a function that has no parameters to choose, such as Node number or Today’s date. A parameter is a value that a function is given, such as the text that Find attribute looks for.',
  },
  languagesNote: {
    id: 'protocolBuilder.functions.languagesNote',
    defaultMessage: 'The parameters are the same in every language.',
    description:
      'Note under the parameters of a function, in a protocol with more than one language: a change to a parameter in one language changes it in every language.',
  },
  kindLabel: {
    id: 'protocolBuilder.functions.searchKind',
    defaultMessage: 'Look for',
    description:
      'Label of the choice between Text and Regular expression for the parameter of the function Find attribute: how the text that it looks for is read.',
  },
  anyValue: {
    id: 'protocolBuilder.functions.useValue',
    defaultMessage: 'Use a value',
    description:
      'Button beside a parameter of a function that the researcher can type, such as the text that Find attribute looks for. It opens a list of values of the right type, such as an attribute that contains text, whose answer is used instead.',
  },
  chooseValue: {
    id: 'protocolBuilder.functions.chooseValue',
    defaultMessage: 'Choose a value',
    description:
      'Button for a parameter of a function that can only be a value, such as the attribute whose first letters First letters takes. It opens a list of values of the right type.',
  },
  removeValue: {
    id: 'protocolBuilder.functions.removeValue',
    defaultMessage: 'Remove',
    description:
      'Button beside the value chosen for a parameter of a function, which takes the value out of the parameter.',
  },
  listedValue: {
    id: 'protocolBuilder.functions.listedValue',
    defaultMessage: '{label} {number}',
    description:
      'Label of one of the values of a function that takes several, such as each number that the function Add adds: “Value 1”, “Value 2” and so on. label is the name of the parameter, such as “Value”; number is the place of the value among the others.',
  },
  addValue: {
    id: 'protocolBuilder.functions.addValue',
    defaultMessage: 'Add a value',
    description:
      'Button under the values of a function that takes several, such as the numbers that the function Add adds. It adds a field for one more value.',
  },
  deleteValue: {
    id: 'protocolBuilder.functions.deleteValue',
    defaultMessage: 'Delete value {number}',
    description:
      'Button beside one of the values of a function that takes several, such as the numbers that the function Add adds. It deletes the field and its value. number is the place of the value among the others, as in its label “Value 3”.',
  },
  nodeTypePlaceholder: {
    id: 'protocolBuilder.functions.nodeTypePlaceholder',
    defaultMessage: 'Choose a node type',
    description:
      'Shown in the node type control of the function Number of nodes before the researcher has chosen the node type whose nodes it counts.',
  },
  matchesNow: {
    id: 'protocolBuilder.functions.matchesNow',
    defaultMessage:
      'Attributes that the Find attribute function currently finds for {nodeType} nodes',
    description:
      'Heading above the attributes that the function Find attribute would look at today, in the order in which it looks at them. “Find attribute” is the name of the function. nodeType is the name of the node type, such as “Person”.',
  },
  noMatches: {
    id: 'protocolBuilder.functions.noMatches',
    defaultMessage:
      '{search, select, pattern {No Text attribute of {nodeType} nodes has a name that matches the regular expression in “Text to look for”.} other {No Text attribute of {nodeType} nodes has a name that contains the text in “Text to look for”.}}',
    description:
      'Shown under the parameter of the function Find attribute when none of the Text attributes of the node type has a name that contains the text, or matches the regular expression, that the researcher typed in that parameter. “Text to look for” is the label of that parameter, and must match its own translation. search is “pattern” when the function looks for a regular expression, and “text” when it looks for text. nodeType is the name of the node type, such as “Person”. “Text” is the name that Architect gives to the type of attribute that stores text, and must match its own translation.',
  },
  valueSearch: {
    id: 'protocolBuilder.functions.valueSearch',
    defaultMessage:
      'Looks for a Text attribute whose name contains the answer to {value}, among the attributes of {nodeType} nodes. That answer is known only during the interview, so the attributes that the function finds cannot be listed here.',
    description:
      'Shown under the parameter of the function Find attribute, in place of the list of attributes that it finds, when the text that it looks for in the names of the attributes is the answer to another value. The function finds an attribute whose name contains that answer. value is the name of that value, such as “nickname”; nodeType is the name of the node type, such as “Person”. “Text” is the name that Architect gives to the type of attribute that stores text, and must match its own translation.',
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
      'A first name and a family name used in an example of what the function Initials does, such as “Alice Smith becomes AS”. Use a common full name in your language, with a space between the first name and the family name, because Initials takes the first letter of each part of an answer that is separated by spaces. In a language that is written without spaces between words, such as Chinese or Japanese, still put a space between the two names, or the example shows only one letter.',
  },
  example: {
    id: 'protocolBuilder.functions.example',
    defaultMessage: 'For example, <b>{example}</b> becomes <b>{result}</b>.',
    description:
      'An example of what the function First letters or Initials does to an answer, under its parameters. example is a name, such as “Alice Smith”; result is what the function makes of it, such as “AS”. The b tags make both bold.',
  },
});

/**
 * Said under a function's parameters, and in the bubble of a slot of its
 * pill, in a protocol of more than one language.
 */
export const languagesNoteMessage = messages.languagesNote;

const exampleTags = {
  b: (chunks: ReactNode) => <strong key="b">{chunks}</strong>,
};

type ParametersProps = Readonly<{
  /** The function. */
  kind: FunctionKind;
  /** The pill's own use, among `data`'s. */
  rootId?: string;
  data?: FunctionPillData;
  onChange: (data: FunctionPillData) => void;
  /** A field loses the keyboard: a new undo step for the next change. */
  onFieldBlur?: () => void;
  source: FunctionParameterSource;
  /** A value that no parameter may read: one that reads the pill (`readsPill`). */
  refuses?: (name: string) => boolean;
  readOnly?: boolean;
}>;

/**
 * The parameters of one function: its name, what it does, a field for each
 * parameter (`FunctionParameterField`), the fields of each function nested
 * in a parameter, and, in a protocol of more than one language, that the
 * parameters are the same in every language. Used in the popover that a
 * function's pill opens.
 */
export function FunctionParameters({
  kind,
  rootId,
  data,
  onChange,
  onFieldBlur,
  source,
  refuses,
  readOnly = false,
}: ParametersProps) {
  const intl = useAppIntl();
  const id = useId();
  const localization = useProtocolLocalization();
  const use =
    rootId === undefined || data === undefined ? undefined : data.uses[rootId];
  const description = descriptionOf(intl, kind, use, source);
  const parameters = functionParameters(kind);
  const multilingual = (localization?.locales.length ?? 0) > 1;
  return (
    // Each field is spaced by its own margin.
    <div data-function-parameters={kind}>
      <PillPopoverHeading>
        <Heading level="h4" margin="none" id={`${id}-title`}>
          {functionName(intl, kind)}
        </Heading>
      </PillPopoverHeading>
      <Paragraph intent="smallText" emphasis="muted">
        {description}
      </Paragraph>
      {parameters.length === 0 && (
        <Paragraph intent="smallText" emphasis="muted">
          {intl.formatMessage(messages.noParameters)}
        </Paragraph>
      )}
      {rootId !== undefined && data !== undefined && use !== undefined && (
        <UseParameters
          rootId={rootId}
          ofUse={rootId}
          data={data}
          onChange={onChange}
          {...(onFieldBlur !== undefined && { onFieldBlur })}
          {...(refuses !== undefined && { refuses })}
          source={source}
          readOnly={readOnly}
        />
      )}
      {use !== undefined &&
        (use.function === 'firstLetters' || use.function === 'initials') && (
          <Paragraph intent="smallText" emphasis="muted">
            {intl.formatMessage(messages.example, {
              ...exampleOf(use, intl.locale, (descriptor) =>
                intl.formatMessage(descriptor),
              ),
              ...exampleTags,
            })}
          </Paragraph>
        )}
      {parameters.length > 0 && multilingual && (
        <Paragraph intent="smallText" emphasis="muted" margin="none">
          {intl.formatMessage(messages.languagesNote)}
        </Paragraph>
      )}
    </div>
  );
}

/** What a function does, as its parameters' heading says it. */
const descriptionOf = (
  intl: IntlShape,
  kind: FunctionKind,
  use: FunctionUseDraft | undefined,
  source: FunctionParameterSource,
): string => {
  switch (kind) {
    case 'findAttribute':
      return intl.formatMessage(messages.findAttributeDescription);
    case 'nodeNumber': {
      const type = source.entities.find(
        (each) => each.role === use?.about,
      )?.type;
      const name =
        type === undefined ? undefined : source.codebook?.node?.[type]?.name;
      return typeof name === 'string'
        ? intl.formatMessage(messages.nodeNumberDescription, { nodeType: name })
        : intl.formatMessage(messages.nodeNumberAnyTypeDescription);
    }
    case 'numberOfNodes':
    case 'firstLetters':
    case 'initials':
    case 'add':
    case 'subtract':
    case 'multiply':
    case 'divide':
    case 'average':
    case 'yearsSince':
    case 'today':
    default:
      return functionDescription(intl, kind);
  }
};

/** What First letters or Initials makes of an example name. */
const exampleOf = (
  use: FunctionUseDraft,
  locale: string,
  say: (descriptor: (typeof messages)['exampleName']) => string,
): Readonly<{ example: string; result: string }> => {
  if (use.function === 'initials') {
    const example = say(messages.exampleFullName);
    return { example, result: initialsOf(example, locale) };
  }
  const example = say(messages.exampleName);
  const count = parameterValueOf(use, 'count');
  const letters =
    count !== undefined && typeof count !== 'string' && 'number' in count
      ? count.number
      : 1;
  return { example, result: firstLettersOf(example, letters, locale) };
};

type UseParametersProps = Readonly<{
  rootId: string;
  ofUse: string;
  data: FunctionPillData;
  onChange: (data: FunctionPillData) => void;
  onFieldBlur?: () => void;
  source: FunctionParameterSource;
  refuses?: (name: string) => boolean;
  readOnly: boolean;
}>;

/** A field for each parameter of the use `ofUse` of a pill. */
function UseParameters(props: UseParametersProps) {
  const use = props.data.uses[props.ofUse];
  if (use === undefined) return null;
  return (
    <>
      {functionParameters(use.function).map((parameter) => {
        const ParameterField =
          parameter.repeated === undefined
            ? FunctionParameterField
            : RepeatedParameterFields;
        return (
          <ParameterField
            key={parameter.key}
            {...props}
            use={use}
            parameter={parameter}
          />
        );
      })}
    </>
  );
}

type ParameterProps = UseParametersProps &
  Readonly<{
    use: FunctionUseDraft;
    parameter: FunctionParameterDefinition;
  }>;

/**
 * The fields of a parameter that is a list of values (`repeated`): one for
 * each value, numbered, and a button that adds one more. A value that the
 * function can do without has a button that deletes it.
 */
function RepeatedParameterFields(props: ParameterProps) {
  const intl = useAppIntl();
  const { rootId, ofUse, use, parameter, data, onChange, onFieldBlur } = props;
  const addButton = useRef<HTMLButtonElement>(null);
  const places = parameterValuesOf(use, parameter).map((_, index) => index);
  const removable = places.length > (parameter.repeated?.min ?? 0);
  return (
    <>
      {places.map((index) => (
        <FunctionParameterField
          key={index}
          {...props}
          index={index}
          {...(removable && {
            onDelete: () => {
              onChange(
                withoutValueAt(
                  rootId,
                  data,
                  slotKeyOf(ofUse, parameter.key, index),
                ),
              );
              onFieldBlur?.();
              // The button that was pressed may be gone.
              addButton.current?.focus();
            },
          })}
        />
      ))}
      {!props.readOnly && (
        <Button
          ref={addButton}
          type="button"
          className="not-last:mb-8"
          icon={<Plus aria-hidden />}
          onClick={() => {
            onChange(withAddedValue(data, ofUse, parameter.key));
            onFieldBlur?.();
          }}
        >
          {intl.formatMessage(messages.addValue)}
        </Button>
      )}
    </>
  );
}

/**
 * One parameter's field, by the kinds that it accepts: a box for text, a
 * regular expression or a number (with a choice between text and a regular
 * expression where it takes both), or a date; a node type; and, where it can read a
 * value, a button that opens the menu of values of its type
 * (`FunctionParameterMenu`). A chosen value is drawn as its pill with
 * Remove, which goes back to typing. A function chosen as the value has its
 * own fields beneath it. For a parameter that is a list, it is the field of
 * the value at `index`, with its number in its label.
 */
function FunctionParameterField({
  rootId,
  ofUse,
  use,
  parameter,
  data,
  onChange,
  onFieldBlur,
  source,
  refuses,
  readOnly,
  index,
  onDelete,
}: ParameterProps &
  Readonly<{
    /** The place of the value, for a parameter that is a list. */
    index?: number;
    /** Deletes the value and its place in the list, where it can be. */
    onDelete?: () => void;
  }>) {
  const intl = useAppIntl();
  const id = useId();
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const hasHost = useHasProtocolBuilderHost();
  const stageForm = useContext(StageEditorFormContext);
  const kind: FunctionKind = use.function;
  const slotKey = slotKeyOf(ofUse, parameter.key, index);
  const value = parameterValuesOf(use, parameter)[index ?? 0];
  const shape = slotShapeOf(parameter, value, data);
  const parameterMessages = functionParameterMessages(kind, parameter.key);
  const parameterLabel =
    parameterMessages === undefined
      ? parameter.label
      : intl.formatMessage(parameterMessages.label);
  const label =
    index === undefined
      ? parameterLabel
      : intl.formatMessage(messages.listedValue, {
          label: parameterLabel,
          number: index + 1,
        });
  const problem = parameterProblemOf(parameter, value);
  const errors =
    problem === undefined ? [] : [parameterProblemText(intl, problem)];
  const nodeTypes = Object.keys(source.codebook?.node ?? {});
  const choose = (choice: SlotChoice) => {
    onChange(chosenInSlot(rootId, data, slotKey, choice, nodeTypes).data);
    onFieldBlur?.();
  };
  const menu =
    menuAnchor === null ? null : (
      <FunctionParameterMenu
        anchor={menuAnchor}
        kind={kind}
        parameter={parameter}
        value={value}
        role={subjectRoleOf(use, data)}
        source={source}
        {...(refuses !== undefined && { refuses })}
        withinControl={isWithinControl(data, ofUse)}
        onChoose={(choice) => {
          setMenuAnchor(null);
          choose(choice);
          menuButton.current?.focus();
        }}
        onDismiss={() => {
          setMenuAnchor(null);
          menuButton.current?.focus();
        }}
      />
    );
  const valueButton = parameter.values !== undefined && !readOnly && (
    <Button
      ref={menuButton}
      type="button"
      aria-haspopup="listbox"
      aria-expanded={menuAnchor !== null}
      onClick={(event) => setMenuAnchor(event.currentTarget)}
    >
      {intl.formatMessage(
        parameter.literals.length > 0
          ? messages.anyValue
          : messages.chooseValue,
      )}
    </Button>
  );
  const deleteButton = onDelete !== undefined && !readOnly && (
    <Button type="button" onClick={onDelete}>
      {intl.formatMessage(messages.deleteValue, { number: (index ?? 0) + 1 })}
    </Button>
  );

  if (shape.kind === 'nodeType') {
    const field = {
      name: `${id}-nodeType`,
      label,
      value: shape.type,
      readOnly,
      errors,
      showErrors: problem !== undefined,
      onChange: (next: unknown) => {
        if (typeof next === 'string' && next !== '') {
          choose({ kind: 'nodeType', type: next });
        }
      },
    };
    // In a stage editor, the node type is chosen as every node type of the
    // stage editor is; elsewhere, from a list of the codebook's types.
    return hasHost && stageForm !== null ? (
      <UnconnectedField
        {...field}
        component={EntityTypePickerField}
        entityType="node"
        // A function counts the nodes of a type that the protocol already
        // has: there is nothing here to make a type for.
        allowCodebookEditing={false}
      />
    ) : (
      <UnconnectedField
        {...field}
        component={SelectField}
        placeholder={intl.formatMessage(messages.nodeTypePlaceholder)}
        options={Object.entries(source.codebook?.node ?? {}).map(
          ([type, definition]) => {
            const color = nodeTypeColor(source.codebook, type);
            return {
              value: type,
              label:
                typeof definition.name === 'string' ? definition.name : type,
              ...(color !== undefined && { color }),
            };
          },
        )}
      />
    );
  }

  if (shape.kind === 'literal') {
    const both =
      parameter.literals.includes('text') &&
      parameter.literals.includes('pattern');
    const typedField = {
      name: `${id}-value`,
      label,
      readOnly,
      errors,
      showErrors: problem !== undefined,
      onChange: (next: string | undefined) =>
        onChange(typedIntoSlot(rootId, data, slotKey, next ?? '')),
    };
    return (
      <div onBlur={onFieldBlur} className="not-last:mb-8">
        {both && (
          <UnconnectedField
            name={`${id}-kind`}
            label={intl.formatMessage(messages.kindLabel)}
            component={RadioGroupField}
            orientation="horizontal"
            readOnly={readOnly}
            value={shape.literal}
            options={[
              {
                value: 'text',
                label: intl.formatMessage(literalMessages.text),
              },
              {
                value: 'pattern',
                label: intl.formatMessage(literalMessages.pattern),
              },
            ]}
            onChange={(next: unknown) => {
              if (next === 'text' || next === 'pattern') {
                choose({ kind: 'literal', literal: next });
              }
            }}
          />
        )}
        {shape.literal === 'date' ? (
          <UnconnectedField
            {...typedField}
            component={DatePickerField}
            value={shape.text}
          />
        ) : (
          <UnconnectedField
            {...typedField}
            component={InputField}
            value={shape.text}
            inputMode={
              shape.literal !== 'number'
                ? 'text'
                : parameter.limits?.whole === true
                  ? 'numeric'
                  : 'decimal'
            }
          />
        )}
        {(valueButton !== false || deleteButton !== false) && (
          // Spaced from what follows as a field is (`fieldSpacingVariants`).
          <div className="flex flex-wrap items-start gap-2 not-last:mb-8">
            {valueButton}
            {deleteButton}
          </div>
        )}
        {menu}
        {kind === 'findAttribute' && (
          <FindAttributePreview use={use} source={source} />
        )}
      </div>
    );
  }

  // A value, a nested function, or nothing chosen yet.
  const labelId = `${id}-label`;
  const chosenName = shape.kind === 'nested' ? undefined : shape.name;
  const nestedKind =
    shape.kind === 'nested' ? data.uses[shape.id]?.function : undefined;
  return (
    <div role="group" aria-labelledby={labelId} className="mb-6">
      <Paragraph id={labelId} intent="smallText" margin="none">
        {label}
      </Paragraph>
      <div className="mt-2 flex flex-wrap items-start gap-2">
        {shape.kind === 'nested' ? (
          <VariablePill
            {...source.naming.pillFor(`function_${shape.id}`)}
            name={functionName(intl, nestedKind ?? kind)}
            kind="function"
            size="sm"
            description={
              nestedKind === undefined
                ? undefined
                : functionDescription(intl, nestedKind)
            }
          />
        ) : (
          chosenName !== undefined && (
            <VariablePill
              {...source.naming.pillFor(chosenName)}
              size="sm"
              description={valueDescription(intl, source, chosenName)}
            />
          )
        )}
        {(shape.kind === 'nested' || chosenName !== undefined) && !readOnly ? (
          <Button
            type="button"
            onClick={() => {
              onChange(clearedSlot(rootId, data, slotKey));
              onFieldBlur?.();
            }}
          >
            {intl.formatMessage(messages.removeValue)}
          </Button>
        ) : (
          valueButton
        )}
        {deleteButton}
      </div>
      {problem !== undefined && (
        <Paragraph
          intent="smallText"
          margin="none"
          className="text-destructive mt-1"
        >
          {errors[0]}
        </Paragraph>
      )}
      {menu}
      {kind === 'findAttribute' && (
        <FindAttributePreview use={use} source={source} />
      )}
      {shape.kind === 'nested' && (
        // The nested function's own fields, set in from the parameter.
        <div className="border-outline mt-3 border-s-2 ps-3">
          <UseParameters
            rootId={rootId}
            ofUse={shape.id}
            data={data}
            onChange={onChange}
            {...(onFieldBlur !== undefined && { onFieldBlur })}
            {...(refuses !== undefined && { refuses })}
            source={source}
            readOnly={readOnly}
          />
        </div>
      )}
    </div>
  );
}

/**
 * The attributes that Find attribute would look at today, in the order in
 * which it looks at them, for a node of a known type: those whose names the
 * text or regular expression finds, or, for a search taken from a value, a
 * note that it can find any of them.
 */
function FindAttributePreview({
  use,
  source,
}: Readonly<{ use: FunctionUseDraft; source: FunctionParameterSource }>) {
  const intl = useAppIntl();
  const type = source.entities.find((each) => each.role === use.about)?.type;
  const definition =
    type === undefined ? undefined : source.codebook?.node?.[type];
  const search = parameterValueOf(use, 'search');
  if (
    definition === undefined ||
    type === undefined ||
    search === undefined ||
    typeof search === 'string'
  ) {
    return null;
  }
  const nodeType = typeof definition.name === 'string' ? definition.name : type;
  if ('value' in search) {
    return (
      <Paragraph
        intent="smallText"
        emphasis="muted"
        data-find-attribute-matches=""
      >
        {intl.formatMessage(messages.valueSearch, {
          value: source.naming.pillFor(search.value).name,
          nodeType,
        })}
      </Paragraph>
    );
  }
  const query =
    'text' in search
      ? search.text.trim() === ''
        ? undefined
        : { text: search.text }
      : 'pattern' in search && search.pattern !== ''
        ? { pattern: search.pattern }
        : undefined;
  if (query === undefined) return null;
  const variables = definition.variables ?? {};
  const matches = findAttributeCandidates(query, variables);
  if (matches.length === 0) {
    return (
      <Paragraph
        intent="smallText"
        emphasis="muted"
        data-find-attribute-matches=""
      >
        {intl.formatMessage(messages.noMatches, {
          nodeType,
          search: 'pattern' in query ? 'pattern' : 'text',
        })}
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
