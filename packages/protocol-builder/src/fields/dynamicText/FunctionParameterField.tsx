import { ArrowRight, Plus, X } from 'lucide-react';
import { type ReactNode, useId, useRef } from 'react';

import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button, IconButton } from '@codaco/fresco-ui/Button';
import type { ConfirmOptions } from '@codaco/fresco-ui/dialogs/DialogProvider';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { cx } from '@codaco/fresco-ui/utils/cva';
import {
  findAttributeCandidates,
  type FunctionKind,
  type FunctionParameterDefinition,
} from '@codaco/protocol-validation';

import { ValuePicker } from '../../codebook/dynamicAttributes/ValuePicker.tsx';
import { useProtocolLocalization } from '../../localization/ProtocolLocalization.tsx';
import { VariablePill } from '../VariablePill.tsx';
import type { FunctionParameterSource } from './editorEnvironment.ts';
import {
  firstLettersOf,
  functionDescription,
  functionName,
  functionParameterMessages,
  functionParameters,
  initialsOf,
} from './functionCatalog.ts';
import {
  type FunctionPillData,
  type FunctionUseDraft,
  isWithinControl,
  nestedIdOf,
  parameterProblemOf,
  parameterProblemText,
  parameterValueOf,
  parameterValuesOf,
  slotKeyOf,
  subjectRoleOf,
  type ValueDraft,
  valueInSlot,
  withAddedValue,
  withoutValueAt,
  withValueInSlot,
} from './functionPill.ts';
import { PillPopoverHeading } from './PillPopoverContent.tsx';

const messages = defineMessages({
  findAttributeDescription: {
    id: 'protocolBuilder.functions.findAttributeDescription',
    defaultMessage:
      'The answer to the first of the node’s Text attributes that has an answer and whose name contains the text to look for. When the text to look for is a regular expression, the attribute’s name must match the regular expression instead. Attributes whose whole name is the text to look for, or whose whole name matches the regular expression, are tried first. The other attributes are tried after them. Within each of these two groups, attributes are tried in the order in which the codebook lists them.',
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
        <div className="@container/value mb-4">
          <UseParameters
            rootId={rootId}
            ofUse={rootId}
            data={data}
            onChange={onChange}
            {...(onFieldBlur !== undefined && { onFieldBlur })}
            {...(refuses !== undefined && { refuses })}
            source={source}
            showsProblems
            readOnly={readOnly}
          />
        </div>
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
  /**
   * Whether each parameter that is not complete says what it needs: always in
   * the popover of a pill, and in a form once saving it has been refused.
   */
  showsProblems?: boolean;
  /**
   * Makes a change that puts `after` in the place of `before`, at once or after
   * asking: for a form, whose changes cannot be undone. `finalFocus` is where the
   * keyboard goes once a change that asked has removed the control that made it.
   */
  confirmChange?: (
    before: ValueDraft,
    after: ValueDraft,
    change: () => void,
    finalFocus?: ConfirmOptions['finalFocus'],
  ) => void;
  disabled?: boolean;
  readOnly?: boolean;
}>;

/**
 * A row for each parameter of the use `ofUse`, and beneath each the rows of the
 * function that gives its value, to any depth. The rows need an ancestor that
 * is the size container `value`, by which they have one column or two.
 */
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

/** The rows of a function that gives a value, set in beneath that value. */
export function NestedParameters(props: UseParametersProps) {
  const use = props.data.uses[props.ofUse];
  if (use === undefined || functionParameters(use.function).length === 0) {
    return null;
  }
  return (
    <div className="border-outline ms-4 mt-1.5 border-s-2 ps-5">
      <UseParameters {...props} />
    </div>
  );
}

type ParameterProps = UseParametersProps &
  Readonly<{
    use: FunctionUseDraft;
    parameter: FunctionParameterDefinition;
  }>;

/**
 * The rows of a parameter that is a list of values (`repeated`): one for
 * each value, numbered, and a button that adds one more. A value that the
 * function can do without has a button that deletes it.
 */
function RepeatedParameterFields(props: ParameterProps) {
  const intl = useAppIntl();
  const {
    rootId,
    ofUse,
    use,
    parameter,
    data,
    onChange,
    onFieldBlur,
    confirmChange,
  } = props;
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
              const slotKey = slotKeyOf(ofUse, parameter.key, index);
              const remove = () => {
                onChange(withoutValueAt(rootId, data, slotKey));
                onFieldBlur?.();
                // The button that was pressed may be gone.
                addButton.current?.focus();
              };
              if (confirmChange === undefined) remove();
              else {
                confirmChange(
                  valueInSlot(data, slotKey),
                  { uses: {}, value: undefined },
                  remove,
                  () => addButton.current,
                );
              }
            },
          })}
        />
      ))}
      {props.readOnly !== true && (
        <div className="py-1.5 @min-[30rem]/value:ms-39">
          <Button
            ref={addButton}
            type="button"
            size="sm"
            icon={<Plus aria-hidden />}
            disabled={props.disabled}
            onClick={() => {
              onChange(withAddedValue(data, ofUse, parameter.key));
              onFieldBlur?.();
            }}
          >
            {intl.formatMessage(messages.addValue)}
          </Button>
        </div>
      )}
    </>
  );
}

/**
 * One parameter, as the value of a dynamic attribute is chosen: its label, and
 * the control that chooses its value (`ValuePicker`) in the column beside it,
 * or under it where there is no room for two columns. A function chosen as the
 * value has its own rows beneath it. For a parameter that is a list, it is the
 * value at `index`, with its number in its label.
 */
function FunctionParameterField({
  index,
  onDelete,
  use,
  parameter,
  ...shared
}: ParameterProps &
  Readonly<{
    /** The place of the value, for a parameter that is a list. */
    index?: number;
    /** Deletes the value and its place in the list, where it can be. */
    onDelete?: () => void;
  }>) {
  const intl = useAppIntl();
  const id = useId();
  const {
    rootId,
    ofUse,
    data,
    onChange,
    onFieldBlur,
    source,
    refuses,
    showsProblems = false,
    confirmChange,
    disabled = false,
    readOnly = false,
  } = shared;
  const slotKey = slotKeyOf(ofUse, parameter.key, index);
  const draft = valueInSlot(data, slotKey);
  const nested = nestedIdOf(draft.value);
  const parameterMessages = functionParameterMessages(
    use.function,
    parameter.key,
  );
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
  const problem = showsProblems
    ? parameterProblemOf(parameter, draft.value)
    : undefined;
  const labelId = `${id}-label`;
  const problemId = `${id}-problem`;
  const canDelete = onDelete !== undefined && !readOnly;
  return (
    // Not a <fieldset>: Chromium stops drawing rows that are sized by a
    // container query when one inside it changes.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/prefer-tag-over-role -- see above; the blur bubbles up from the controls inside
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- see above
      role="group"
      aria-labelledby={labelId}
      className="min-w-0"
      onBlur={onFieldBlur}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 py-1.5 @min-[30rem]/value:grid-cols-[9rem_minmax(0,1fr)_auto]">
        <span
          id={labelId}
          className="col-span-2 text-sm font-semibold @min-[30rem]/value:col-span-1"
        >
          {label}
        </span>
        <div className={cx('min-w-0', !canDelete && 'col-span-2')}>
          <ValuePicker
            parameter={parameter}
            draft={draft}
            source={source}
            limits={{
              role: subjectRoleOf(use, data),
              refuses,
              withinControl: isWithinControl(data, ofUse),
            }}
            invalid={problem !== undefined}
            disabled={disabled}
            readOnly={readOnly}
            aria-labelledby={labelId}
            aria-describedby={problem === undefined ? undefined : problemId}
            onChange={(next, how) => {
              const change = () =>
                onChange(withValueInSlot(rootId, data, slotKey, next));
              if (how === 'typed') {
                change();
                return;
              }
              const choose = () => {
                change();
                onFieldBlur?.();
              };
              if (confirmChange === undefined) choose();
              else confirmChange(draft, next, choose);
            }}
          />
        </div>
        {canDelete && (
          <IconButton
            icon={<X />}
            size="sm"
            variant="text"
            // Read only by a screen reader, so English.
            aria-label={`Delete value ${(index ?? 0) + 1}`}
            disabled={disabled}
            onClick={onDelete}
          />
        )}
        {problem !== undefined && (
          <p
            id={problemId}
            className="text-destructive-ink col-span-2 text-sm @min-[30rem]/value:col-start-2"
          >
            {parameterProblemText(intl, problem)}
          </p>
        )}
      </div>
      {use.function === 'findAttribute' && (
        <FindAttributePreview use={use} source={source} />
      )}
      {nested !== undefined && <NestedParameters {...shared} ofUse={nested} />}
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
