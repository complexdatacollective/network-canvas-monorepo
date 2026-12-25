import { createAppIntl, defineMessages } from '@codaco/app-i18n/messages';
import type { IntlShape, MessageDescriptor } from '@codaco/app-i18n/messages';
import {
  type Codebook,
  type CodebookDynamicAttribute,
  type ColorReference,
  type DynamicAttributeType,
  dynamicAttributeReadsEncrypted,
  type LocalizedString,
  DATE_FORMATS_KEYS,
  DATE_RESOLUTION,
  type DateFormat,
  DEFAULT_TYPE as DEFAULT_DATE_FORMAT,
  getNodeTypesWithLayout,
  isValidDateAtResolution,
  type Variable,
  type Variables,
  type VariableType,
  resolveNodeShapeReference,
  type ResolvedNodeShape,
  type Stage,
} from '@codaco/protocol-validation';
import {
  datePickerWindows,
  relativeDatePickerWindow,
  todayYmd,
  readOwnProperty,
} from '@codaco/shared-consts';

import { codebookOwnerOf } from '../codebook/codebookOwners.ts';
import type { CodebookSubject } from '../protocol-context.ts';
import {
  canAuthorRuleForType,
  isFilterOperator,
  isVariableType,
  operandDrawsOnOptions,
  operandIsDate,
  operandNumberRange,
  operandRequirement,
  operatorLabel,
  operatorsAsOptions,
  operatorsForSubject,
  rangeSatisfiesComparison,
  schemaOperatorsFor,
  type RuleAttributeType,
  type RuleOperatorOption,
  type RuleOperatorSubject,
} from './operators.ts';

/**
 * What a rule targets. `rule.type` holds one of these; the entity TYPE a
 * node/edge rule is pointed at lives in `rule.options.type`.
 */
export type RuleTargetType = 'node' | 'edge' | 'ego' | 'interview';

/** The two targets that name a codebook entity type. */
export type RuleEntityTarget = 'node' | 'edge';

export const isRuleTargetType = (value: unknown): value is RuleTargetType =>
  value === 'node' ||
  value === 'edge' ||
  value === 'ego' ||
  value === 'interview';

/** A dynamic attribute, as a rule reads it (`ruleVariables`). */
type DynamicRuleVariable = Readonly<
  {
    name: string;
    dynamic: true;
    /** Whether it reads the answer to an encrypted attribute. */
    encrypted?: boolean;
  } & (
    | { type: Exclude<DynamicAttributeType, 'categorical'> }
    | Pick<
        Extract<CodebookDynamicAttribute, { type: 'categorical' }>,
        'type' | 'options'
      >
  )
>;

/** An attribute or a dynamic attribute that a rule can compare. */
export type RuleVariable = Readonly<Variable> | DynamicRuleVariable;

/** The attributes of one owner that a rule can name, by id. */
type RuleVariables = Readonly<Record<string, RuleVariable>>;

export const isDynamicRuleVariable = (
  variable: RuleVariable | undefined,
): variable is DynamicRuleVariable =>
  variable !== undefined && 'dynamic' in variable;

/** One attribute a rule may address. */
export type RuleVariableOption = Readonly<{
  value: string;
  label: string;
  /** The variable's type, or `'layout'` for a layout of the codebook. */
  type?: RuleAttributeType;
  /** Whether it is a dynamic attribute, which is listed apart. */
  dynamic?: true;
  /**
   * Why a rule cannot be built against this attribute, or absent when it
   * can. The sentence the attribute picker shows for it.
   *
   * Present for a layout, whose answer is a point and which the operand table
   * therefore has no comparison to offer. Said here rather than settled by
   * leaving the layout out, because "not something a rule can ask about" and
   * "not in the codebook" are different things to tell a researcher — and a
   * picker handed only the usable ones cannot tell them apart. It read a
   * stored layout reference, still in the codebook, as an attribute that had
   * been deleted.
   *
   * An encrypted attribute is usable everywhere. Where a rule set reads
   * interview answers it is offered only the presence operators — see
   * `ruleOperatorSubject` — rather than being kept out of the picker.
   */
  unavailableReason?: string;
}>;

const ruleVariableMessages = defineMessages({
  notForRules: {
    id: 'protocolBuilder.ruleCodebook.attributeNotForRules',
    defaultMessage:
      'This attribute cannot be used in a rule. Choose another one.',
    description:
      'Shown beside an attribute that is still in the protocol’s codebook but cannot carry a rule, such as a layout, which stores node positions on a canvas: in the list of attributes a rule can be about, and under the control when a stored rule names it.',
  },
});

/** One authored option of a categorical or ordinal attribute. */
export type RuleChoiceOption = Readonly<{
  value: string | number;
  label: string;
}>;

/** One codebook entity type a node or edge rule may be pointed at. */
export type RuleEntityTypeOption = Readonly<{
  value: string;
  label: string;
  color: ColorReference;
  shape?: ResolvedNodeShape;
  /**
   * The type, or the drawing of its custom shape, is still being read. The
   * chip is drawn in its loading state, at its final size.
   */
  loading?: boolean;
}>;

const EMPTY_VARIABLES: RuleVariables = Object.freeze({});

/**
 * The formatter used when a caller has none of its own.
 *
 * Every display surface threads the reader's own `intl` in. This is the
 * fallback for the pure readers a host reaches outside a stage editor — the
 * printable protocol summary and this package's own module tests — which have
 * a rule and a codebook and nothing else.
 */
const englishIntl = createAppIntl({ locale: 'en' });

/**
 * What a codebook definition is called, or the id it is filed under when it
 * has no name of its own.
 *
 * The schema requires a `name` on a node type, an edge type and a variable
 * alike, but an EMPTY one satisfies it — and an empty name is not a name: it
 * leaves the rule sentence reading "exists", and the edit and delete controls
 * of the row it describes named after nothing at all. One helper for every
 * reader of a codebook name, because the type list the editor offers and the
 * sentence a host prints have to call the same definition the same thing.
 */
export const codebookLabel = (
  name: string | undefined,
  fallback: string,
): string => (name === undefined || name === '' ? fallback : name);

export const DEFAULT_NODE_COLOR: ColorReference = 'node-color-seq-1';
export const DEFAULT_EDGE_COLOR: ColorReference = 'edge-color-seq-1';

/** A dynamic attribute as a rule reads it: its value, by its type. */
const asRuleVariable = (
  codebook: Readonly<Codebook>,
  owner: CodebookSubject,
  id: string,
  definition: CodebookDynamicAttribute,
): DynamicRuleVariable => {
  const { name } = definition;
  const read = {
    name,
    dynamic: true,
    encrypted: dynamicAttributeReadsEncrypted(codebook, {
      owner,
      kind: 'dynamicAttribute',
      id,
    }),
  } as const;
  return definition.type === 'categorical'
    ? { ...read, type: definition.type, options: definition.options }
    : { ...read, type: definition.type };
};

const variablesOf = (
  codebook: Readonly<Codebook>,
  owner: CodebookSubject,
): RuleVariables => {
  const variables: RuleVariables =
    owner.entity === 'interview'
      ? EMPTY_VARIABLES
      : ((owner.entity === 'ego'
          ? codebook.ego
          : readOwnProperty<Readonly<{ variables?: Readonly<Variables> }>>(
              codebook[owner.entity],
              owner.type,
            )
        )?.variables ?? EMPTY_VARIABLES);
  const dynamicAttributes = Object.entries(
    codebookOwnerOf(codebook, owner)?.dynamicAttributes ?? {},
  );
  if (dynamicAttributes.length === 0) return variables;
  return Object.freeze({
    ...variables,
    ...Object.fromEntries(
      dynamicAttributes.map(([id, definition]) => [
        id,
        asRuleVariable(codebook, owner, id, definition),
      ]),
    ),
  });
};

// Whether a dynamic attribute reads an encrypted answer takes a walk of all
// that it reads, and every row and control of a rule set asks for these.
const variablesByCodebook = new WeakMap<
  Readonly<Codebook>,
  Map<string, RuleVariables>
>();

/**
 * The attributes that a rule about `target` can name, by id: the ordinary
 * attributes of its owner, then the dynamic ones. The interview has only
 * dynamic attributes. A rule about a node or an edge has none until its type is
 * chosen, or once that type has been deleted. The Label is not among them.
 *
 * Every reader of a rule asks here (the sentence, the operators, the control
 * for the value, what is wrong with a rule), so a dynamic attribute is
 * compared as an attribute of its type is.
 */
export const ruleVariables = (
  codebook: Readonly<Codebook>,
  target: RuleTargetType,
  entityTypeId: string | undefined,
): RuleVariables => {
  const isEntity = target === 'node' || target === 'edge';
  if (isEntity && (entityTypeId === undefined || entityTypeId === '')) {
    return EMPTY_VARIABLES;
  }
  const owner: CodebookSubject = isEntity
    ? { entity: target, type: entityTypeId ?? '' }
    : { entity: target };
  const known = variablesByCodebook.get(codebook) ?? new Map();
  variablesByCodebook.set(codebook, known);
  const key = `${target}:${isEntity ? entityTypeId : ''}`;
  const variables = known.get(key) ?? variablesOf(codebook, owner);
  known.set(key, variables);
  return variables;
};

/** Whether the codebook still describes the entity type a rule names. */
export const ruleEntityTypeExists = (
  codebook: Readonly<Codebook>,
  target: RuleTargetType,
  entityTypeId: string | undefined,
): boolean => {
  if (target === 'ego') return codebook.ego !== undefined;
  // Every protocol has an interview, whether or not the codebook defines
  // anything for it.
  if (target === 'interview') return true;
  if (entityTypeId === undefined || entityTypeId === '') return false;
  return codebook[target]?.[entityTypeId] !== undefined;
};

/**
 * Every attribute of an entity, each saying why a rule cannot be built
 * against it where one cannot.
 *
 * Marked rather than filtered: which of these a picker OFFERS is the picker's
 * decision, and it needs the rest to tell an attribute a rule cannot ask about
 * from one the codebook no longer has.
 *
 * A type outside the schema's own catalogue is the one thing dropped. Nothing
 * is known about it — not even that it is an attribute — and a parsed codebook
 * cannot hold one.
 */
export const ruleVariableOptions = (
  variables: RuleVariables,
  intl: IntlShape = englishIntl,
): RuleVariableOption[] =>
  Object.entries(variables).flatMap<RuleVariableOption>(
    ([variableId, definition]) => {
      const type: unknown = definition.type;
      if (!isVariableType(type)) return [];
      return [
        {
          value: variableId,
          label: codebookLabel(definition.name, variableId),
          type,
          ...(isDynamicRuleVariable(definition) && { dynamic: true }),
          ...(canAuthorRuleForType(type)
            ? {}
            : {
                unavailableReason: intl.formatMessage(
                  ruleVariableMessages.notForRules,
                ),
              }),
        },
      ];
    },
  );

/**
 * The layout a node rule's attribute names, when it names a layout of the
 * codebook rather than a variable of the node type. A layout is shared by
 * every node type, so a stored rule resolves it whether or not a stage gives
 * its node type a position there.
 */
export const ruleLayout = (
  codebook: Readonly<Codebook>,
  target: RuleTargetType | undefined,
  entityTypeId: string | undefined,
  attributeId: string | undefined,
): Readonly<{ name: string }> | undefined => {
  if (target !== 'node' || attributeId === undefined || attributeId === '') {
    return undefined;
  }
  if (
    ruleVariables(codebook, target, entityTypeId)[attributeId] !== undefined
  ) {
    return undefined;
  }
  return codebook.layouts?.[attributeId];
};

/**
 * The layouts a node rule's attribute picker lists after the node type's
 * variables: the ones a stage gives the type positions in, and the one the
 * rule already holds, which is resolved from `codebook.layouts` even where no
 * stages are known. Each is listed as unavailable, because a position has no
 * value a rule can compare against.
 */
export const ruleLayoutOptions = (
  codebook: Readonly<Codebook>,
  stages: readonly Readonly<Stage>[] | undefined,
  nodeTypeId: string | undefined,
  heldId: string | undefined,
  intl: IntlShape = englishIntl,
): RuleVariableOption[] => {
  const layouts = codebook.layouts ?? {};
  const nodeVariables = ruleVariables(codebook, 'node', nodeTypeId);
  const typeLayouts =
    stages === undefined || nodeTypeId === undefined
      ? []
      : Object.keys(layouts).filter((layoutId) =>
          getNodeTypesWithLayout({ codebook, stages }, layoutId).includes(
            nodeTypeId,
          ),
        );
  const listed = Object.keys(layouts).filter(
    (layoutId) =>
      nodeVariables[layoutId] === undefined &&
      (typeLayouts.includes(layoutId) || layoutId === heldId),
  );
  return listed.map((layoutId) => ({
    value: layoutId,
    label: codebookLabel(layouts[layoutId]?.name, layoutId),
    type: 'layout',
    unavailableReason: intl.formatMessage(ruleVariableMessages.notForRules),
  }));
};

/**
 * What kind of attribute a rule names: `'layout'` for a layout of the
 * codebook, otherwise the type of the node, edge or ego variable.
 */
export const ruleAttributeType = (
  codebook: Readonly<Codebook>,
  target: RuleTargetType | undefined,
  entityTypeId: string | undefined,
  attributeId: string | undefined,
): RuleAttributeType | undefined => {
  if (ruleLayout(codebook, target, entityTypeId, attributeId) !== undefined) {
    return 'layout';
  }
  return target === undefined
    ? undefined
    : ruleVariableType(
        ruleVariables(codebook, target, entityTypeId),
        attributeId,
      );
};

export const ruleVariable = (
  variables: RuleVariables,
  variableId: string | undefined,
): RuleVariable | undefined =>
  variableId === undefined || variableId === ''
    ? undefined
    : variables[variableId];

/**
 * The type the codebook gives this attribute, whether or not a rule could be
 * BUILT against one.
 *
 * Every type the schema has answers here, including one the editor offers no
 * operator for: a protocol may already hold a rule against such an attribute,
 * and reading its type as unknown would report it as an attribute the codebook
 * has lost rather than as the operand problem it is.
 */
export const ruleVariableType = (
  variables: RuleVariables,
  variableId: string | undefined,
): VariableType | undefined => {
  const type: unknown = ruleVariable(variables, variableId)?.type;
  return isVariableType(type) ? type : undefined;
};

/**
 * How a datetime attribute's own date picker is configured, as far as a rule's
 * operand control honours it.
 *
 * A rule's operand is compared against the stored answer verbatim, so the date
 * control has to be the SAME control the attribute is answered with — every
 * part of it, not only its resolution. The resolution decides what an answer
 * looks like (a year-resolution answer is `"1994"`, and a full date entered
 * beside it equals nothing); the bounds decide which answers exist at all, so
 * an operand outside them is a rule that can never match, entered in a control
 * that let the researcher pick it.
 *
 * The two datetime variable shapes say it differently, and both are read the
 * way the INTERVIEW reads them. A `DatePicker` names its resolution and its
 * bounds, and what an UNAUTHORED bound means there depends on which control
 * the resolution renders. At full resolution it is a native date input with no
 * `min`/`max` attribute, and the interview validates a submitted answer
 * against the authored side alone, so an absent bound is genuinely no bound:
 * inventing the control's 1920-to-today default would refuse dates a
 * participant can still enter. At month or year resolution the control is a
 * pair of closed dropdowns, and it builds them from that default window
 * whether or not the codebook authored one — there is no year in the list
 * outside it, so an operand outside it is a comparison nothing can satisfy.
 * That derivation is `datePickerWindows` in `@codaco/shared-consts`, the same
 * function fresco-ui's `DatePickerField` builds its dropdowns from. A
 * `RelativeDatePicker` names no `min`/`max` at all — it names an anchor and a
 * span either side of it — and is ALWAYS bounded: the anchor defaults to
 * today and the span to the shared before/after constants, so the same window
 * is derived whether the codebook authored one or not. That derivation is
 * `relativeDatePickerWindow` in `@codaco/shared-consts`, the same function
 * `@codaco/interview`'s `buildDatePickerBoundProps` turns into the hard bounds
 * a submitted answer is validated against — so a rule operand is judged
 * against exactly the dates a participant could have answered with.
 *
 * An unanchored relative window moves with the clock, so the same stored
 * operand can fall out of it as time passes. It is judged against the window
 * as of TODAY rather than as of the day the rule was written, because today's
 * is the window the interview will apply to the next answer — which is the
 * only one that decides whether the rule can still match.
 */
export type RuleDateParameters = Readonly<{
  type: DateFormat;
  min?: string;
  max?: string;
}>;

/** What a date operand's control is configured with when nothing says otherwise. */
export const DEFAULT_DATE_PARAMETERS: RuleDateParameters = Object.freeze({
  type: DEFAULT_DATE_FORMAT,
});

const dateBound = (parameters: object, bound: 'min' | 'max') => {
  const value: unknown = Reflect.get(parameters, bound);
  return typeof value === 'string' && value !== '' ? { [bound]: value } : {};
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** A variable's `parameters`, as a record whatever the codebook holds there. */
const variableParameters = (
  variable: RuleVariable,
): Record<string, unknown> | undefined => {
  const parameters: unknown = Reflect.get(variable, 'parameters');
  return isRecord(parameters) ? parameters : undefined;
};

export const ruleVariableDateParameters = (
  variables: RuleVariables,
  variableId: string | undefined,
): RuleDateParameters => {
  const variable = ruleVariable(variables, variableId);
  if (variable?.type !== 'datetime') return DEFAULT_DATE_PARAMETERS;
  const parameters = variableParameters(variable);

  // A relative picker records a full date, and its window is derived rather
  // than authored — so an absent `parameters` record is still bounded.
  if (Reflect.get(variable, 'component') === 'RelativeDatePicker') {
    return {
      type: DEFAULT_DATE_FORMAT,
      ...relativeDatePickerWindow(parameters, todayYmd()),
    };
  }

  if (parameters === undefined) return DEFAULT_DATE_PARAMETERS;
  const resolution: unknown = Reflect.get(parameters, 'type');
  const type = isDateFormat(resolution) ? resolution : DEFAULT_DATE_FORMAT;

  // A month or year picker renders two closed dropdowns rather than an input
  // anyone types into, and it builds them from a window it SYNTHESISES when
  // the codebook authors none — so a rule operand outside that window names a
  // year the list does not contain, and no answer can ever equal it. The
  // window is `datePickerWindows`' coarse pair, the same derivation the
  // control itself renders from, judged as of today because today's is the
  // window the interview will offer the next participant.
  if (type !== 'full') {
    const { coarse } = datePickerWindows(
      {
        ...dateBound(parameters, 'min'),
        ...dateBound(parameters, 'max'),
      },
      todayYmd(),
    );
    return { type, min: coarse.min, max: coarse.max };
  }

  // A full-resolution picker is a native date input, and an unauthored bound
  // there is not a bound at all: the input carries no `min`/`max` attribute,
  // the interview validates a submitted answer against the authored side
  // alone (`buildDatePickerBoundProps`), and the schema's own contradiction
  // analyser models it as contributing no interval. Inventing one here would
  // refuse dates a participant can still enter.
  return {
    type,
    ...dateBound(parameters, 'min'),
    ...dateBound(parameters, 'max'),
  };
};

const DATE_FORMAT_NAMES: ReadonlySet<string> = new Set(DATE_FORMATS_KEYS);

const isDateFormat = (value: unknown): value is DateFormat =>
  typeof value === 'string' && DATE_FORMAT_NAMES.has(value);

const authoredOptions = (
  variables: RuleVariables,
  variableId: string | undefined,
) => {
  const variable = ruleVariable(variables, variableId);
  // Only these two kinds of attribute have a set of choices a rule's operand
  // is picked FROM. A boolean variable also carries `options`, but they are
  // the labels its input control puts on true and false — offering them as
  // rule operands would save a rule comparing an attribute against the word
  // its control happens to print.
  if (variable?.type !== 'categorical' && variable?.type !== 'ordinal') {
    return undefined;
  }
  return variable.options.length > 0 ? variable.options : undefined;
};

/**
 * The authored option set of a categorical/ordinal attribute, if it has one.
 *
 * The stored operand is compared against these values, so they keep the type
 * the codebook authored them with — coercing a numeric option to a string
 * here would save a rule that no longer matches anything.
 *
 * An option's label is written in each of the protocol's languages, and which
 * one a rule is read in is the caller's to say: `labelText` turns a label into
 * the words shown. An option with no words in that language is named by its
 * value.
 */
export const ruleVariableChoices = (
  variables: RuleVariables,
  variableId: string | undefined,
  labelText: (label: LocalizedString) => string,
): RuleChoiceOption[] | undefined =>
  authoredOptions(variables, variableId)?.map(({ value, label }) => {
    const text = labelText(label);
    return { value, label: text === '' ? String(value) : text };
  });

/**
 * What a rule's operator list is chosen for, once its attribute is known.
 *
 * An encrypted attribute in a rule set that reads interview answers is its
 * own subject: rules there are checked without the participant's passphrase,
 * so its answers are ciphertext to them and only whether it was answered can
 * be asked. A rule with no attribute, or one the codebook no longer types, is
 * offered the presence operators, as before an attribute is chosen.
 */
export const ruleOperatorSubject = (
  variables: RuleVariables,
  variableId: string | undefined,
  {
    allowEncryptedAttributes = false,
  }: Readonly<{
    /** Whether the rule set may compare an encrypted attribute; see `describeRule`. */
    allowEncryptedAttributes?: boolean;
  }> = {},
): RuleOperatorSubject => {
  const variableType = ruleVariableType(variables, variableId);
  if (variableType === undefined) return 'exists';
  return ruleVariable(variables, variableId)?.encrypted === true &&
    !allowEncryptedAttributes
    ? 'encrypted'
    : variableType;
};

/**
 * The operators offered for a rule's subject: an attribute of a given type,
 * an encrypted one, or — for a rule with no attribute yet, a presence rule or
 * a variable rule mid-authoring — the existence operators the `exists`
 * subject holds.
 *
 * The operator the rule ALREADY holds is added to the list when the list does
 * not contain it, in the same way `stageDestinationOptions` keeps an
 * unreachable destination and `VariablePickerControl` keeps a deleted
 * attribute. The list is deliberately narrower than the schema — a date
 * attribute is not offered the relational operators that the schema still
 * accepts for it, and a collaborator's retype can leave an operator its new
 * type does not allow — and a native select falls back to its placeholder when the value
 * matches no option. That fallback is display-only: nothing clears the stored
 * operator, so leaving it out showed the researcher an unanswered control over
 * a rule that then saved exactly as it was.
 *
 * Whether the extra option can be CHOSEN again is the difference between the
 * two cases. One the schema still accepts is the researcher's own rule, so it
 * stays selectable; one the attribute's type does not allow has to be replaced,
 * so it is shown and disabled. An encrypted attribute's list already holds
 * every operator the schema accepts for it, so anything else is disabled.
 */
export const ruleOperatorOptions = (
  subject: RuleOperatorSubject,
  operator?: unknown,
  intl: IntlShape = englishIntl,
): RuleOperatorOption[] => {
  const allowed = operatorsForSubject(subject);
  const options = operatorsAsOptions(intl).filter((option) =>
    allowed.has(option.value),
  );
  if (!isFilterOperator(operator) || allowed.has(operator)) return options;

  const stillValid =
    subject !== 'encrypted' &&
    isOperatorValidForAttributeType(
      operator,
      subject === 'exists' ? undefined : subject,
    );
  return [
    ...options,
    {
      value: operator,
      label: intl.formatMessage(
        stillValid
          ? keptOperatorMessages.noLongerOffered
          : keptOperatorMessages.notValidHere,
        { operator: operatorLabel(operator, intl) },
      ),
      ...(stillValid ? {} : { disabled: true }),
    },
  ];
};

/**
 * How the one operator a rule already holds is labelled when the editor would
 * not offer it.
 *
 * The whole label is one message with the operator phrase named inside it,
 * rather than a phrase with a parenthesis glued after it: where the note sits
 * relative to the phrase is a decision for whoever writes the language.
 */
const keptOperatorMessages = defineMessages({
  noLongerOffered: {
    id: 'protocolBuilder.ruleCodebook.operatorNoLongerOffered',
    defaultMessage: '{operator} (no longer offered)',
    description:
      'Label for an operator a stored rule already uses which this editor no longer offers, shown so the researcher can read their own rule. The protocol schema still accepts it, so it can be chosen again. operator is the operator phrase, e.g. "is greater than".',
  },
  notValidHere: {
    id: 'protocolBuilder.ruleCodebook.operatorNotValidHere',
    defaultMessage: '{operator} (not valid for this attribute)',
    description:
      'Label for an operator a stored rule already uses which the protocol schema does not allow against this attribute type, usually because a collaborator changed the attribute. Shown but not selectable. operator is the operator phrase, e.g. "is greater than".',
  },
});

/**
 * Whether the protocol schema accepts this operator against an attribute of
 * this type.
 *
 * Read from the schema's own table rather than from the set the editor offers,
 * which is deliberately narrower: a stored protocol may hold an attribute-level
 * `EXISTS` that today's editor would not build, and reporting a rule the schema
 * accepts as broken would send the researcher to fix something that is not
 * wrong. Answers `true` for an attribute whose type is unknown — a deleted
 * attribute is reported as deleted, and nothing is known about what its
 * operator ought to be.
 */
export const isOperatorValidForAttributeType = (
  operator: string,
  variableType: RuleAttributeType | undefined,
): boolean => {
  if (variableType === undefined) return true;
  const allowed = schemaOperatorsFor(variableType);
  return allowed === undefined || allowed.includes(operator);
};

/**
 * Whether the stored operand is something the interview could ever compare
 * against an attribute of this type.
 *
 * The companion to `isOperatorValidForAttributeType`, and needed beside it
 * because an operator can survive a retype that its operand cannot: `EXACTLY`
 * is legal for a number and for a categorical alike, but a number answers with
 * a number and a categorical answers with the list of options that were
 * selected, so the operand a collaborator's retype leaves behind compares
 * against nothing. The protocol schema accepts a number, a string, a boolean
 * or a list at `value` whatever the attribute is, so the builder is the only
 * place this can be caught.
 *
 * Read off the same operand table the editor's controls are, so a value this
 * accepts is exactly a value the editor could have committed — and a rule the
 * schema has no operand for at all (a comparison against a layout, whose
 * answer is a point) is reported rather than passed as text.
 *
 * Answers `true` wherever nothing is known or nothing is compared: an
 * attribute the codebook has lost, an operator outside the schema's set, an
 * existence operator, and an operand that is simply absent — which is an
 * unfinished rule, reported as one.
 */
export const isOperandValidForAttributeType = (
  operator: string,
  variableType: RuleAttributeType | undefined,
  value: unknown,
): boolean => {
  if (variableType === undefined) return true;
  if (!isFilterOperator(operator)) return true;

  const requirement = operandRequirement(variableType, operator);
  // No operand the protocol can hold for this pair at all, so whatever is
  // stored there compares against nothing.
  if (requirement === undefined) return false;
  if (requirement.kind === 'none') return true;
  if (value === undefined || value === null) return true;
  return requirement.holds(value);
};

/**
 * What is wrong with one value a rule compares against an option-bearing
 * attribute.
 *
 * `unknownOption` — the value is the SHAPE an option has, and is simply not
 * one of the options this attribute authors any more.
 * `unusableValue` — the value is not a shape an option can have AT ALL. An
 * option's value is a string or a number, so nothing else can ever equal one:
 * the v7→v8 migration rewrites a boolean option DEFINITION to its string form
 * (`true` becomes `"true"`) without rewriting the rule operands that name it,
 * which leaves `[true]` beside the option `"true"` and a comparison the
 * interview's `===` can never satisfy.
 */
export type OperandOptionProblem =
  | Readonly<{ kind: 'unknownOption'; value: string | number }>
  | Readonly<{ kind: 'unusableValue'; describedAs: MessageDescriptor }>;

/**
 * What a value that cannot be an option is, in words a researcher can read.
 *
 * Named rather than counted: "a Boolean value" says which of their rules to
 * look at, where "an invalid value" would send them through all of them.
 */
const unusableValueMessages = defineMessages({
  empty: {
    id: 'protocolBuilder.ruleCodebook.unusableValueEmpty',
    defaultMessage: 'an empty value',
    description:
      'Noun phrase naming what a rule compares an attribute against when nothing is stored there. Interpolated into a sentence saying that value cannot be one of the attribute’s authored choices, so it reads as the object of "compares against".',
  },
  list: {
    id: 'protocolBuilder.ruleCodebook.unusableValueList',
    defaultMessage: 'a list',
    description:
      'Noun phrase naming what a rule compares an attribute against when several values are stored where one option was expected. Interpolated into a sentence saying that value cannot be one of the attribute’s authored choices, so it reads as the object of "compares against".',
  },
  boolean: {
    id: 'protocolBuilder.ruleCodebook.unusableValueBoolean',
    defaultMessage: 'a Boolean value',
    description:
      'Noun phrase naming what a rule compares an attribute against when a Boolean value (true or false) is stored where one option was expected. Interpolated into a sentence saying that value cannot be one of the attribute’s authored choices, so it reads as the object of "compares against".',
  },
  object: {
    id: 'protocolBuilder.ruleCodebook.unusableValueObject',
    defaultMessage: 'an object',
    description:
      'Noun phrase naming what a rule compares an attribute against when a structured value is stored where one option was expected. Interpolated into a sentence saying that value cannot be one of the attribute’s authored choices, so it reads as the object of "compares against".',
  },
  other: {
    id: 'protocolBuilder.ruleCodebook.unusableValueOther',
    defaultMessage: 'a value an option cannot have',
    description:
      'Noun phrase naming what a rule compares an attribute against when the stored value is of no kind an authored option could ever be. Interpolated into a sentence saying that value cannot be one of the attribute’s authored choices, so it reads as the object of "compares against".',
  },
});

/**
 * The DESCRIPTOR rather than a formatted phrase, because the two callers need
 * it at different moments. `describeRule` formats it straight away with the
 * formatter it was handed; the editor's refusal encodes it as a reference
 * inside a message error that `FieldErrors` resolves when it renders. Handing
 * back a string would force this module to pick a language before either
 * caller knows which one is wanted, and the one that reads the refusal would
 * be stuck with an English phrase inside a Spanish sentence.
 */
const describeUnusableValue = (value: unknown): MessageDescriptor => {
  if (value === null || value === undefined) return unusableValueMessages.empty;
  if (Array.isArray(value)) return unusableValueMessages.list;
  if (typeof value === 'boolean') return unusableValueMessages.boolean;
  if (typeof value === 'object') return unusableValueMessages.object;
  return unusableValueMessages.other;
};

/** Whether this operand is one the rule has simply not been given yet. */
const isUnenteredOperand = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

/**
 * Everything wrong with the option values this rule names.
 *
 * The third way the codebook can move under a rule, and the one neither
 * `isOperatorValidForAttributeType` nor `isOperandValidForAttributeType`
 * catches: the attribute is still there, still option-bearing, and the operand
 * is still the SHAPE an option has — it is simply no longer one of the options
 * the attribute authors, because a collaborator renamed or deleted it. Nothing
 * about the rule looks wrong; it just cannot match an answer any participant
 * can give.
 *
 * The value's SHAPE is checked before its membership, and a value that is not
 * a string or a number is reported rather than skipped. Excluding it from the
 * membership test instead — which is what a type guard in the filter did —
 * hid the one operand that is guaranteed never to match: a boolean the v8
 * migration left beside the string option it became.
 *
 * Membership is by identity, which is how the interview compares them: the
 * option whose value is the number `1` is not matched by the string `"1"`, and
 * `authoredOptions` keeps the authored type for exactly this reason.
 *
 * Returns the offending values rather than a verdict, so a caller can say
 * which option went missing. Empty for every comparison whose operand is not
 * picked from an option list at all, and for an operand that is not there yet
 * — an unfinished rule is reported as unfinished.
 */
export const operandOptionProblems = (
  variables: RuleVariables,
  variableId: string | undefined,
  operator: string,
  value: unknown,
): OperandOptionProblem[] => {
  const variableType = ruleVariableType(variables, variableId);
  if (!operandDrawsOnOptions(variableType, operator)) return [];
  if (isUnenteredOperand(value)) return [];

  const authored = new Set<string | number>(
    (authoredOptions(variables, variableId) ?? []).map(
      (option) => option.value,
    ),
  );
  const items: unknown[] = Array.isArray(value) ? value : [value];
  return items.flatMap<OperandOptionProblem>((item) => {
    if (typeof item !== 'string' && typeof item !== 'number') {
      return [
        {
          kind: 'unusableValue',
          describedAs: describeUnusableValue(item),
        },
      ];
    }
    return authored.has(item) ? [] : [{ kind: 'unknownOption', value: item }];
  });
};

/**
 * What is wrong with a date a rule compares an attribute against.
 *
 * `wrongResolution` — the attribute no longer records dates at this precision,
 * so no answer can ever equal the operand: a variable retyped from a full date
 * to a year records `"2020"`, and a rule holding `"2020-05-14"` beside it
 * compares against a string no participant can produce.
 * `impossibleDate` — the operand is the right shape for the resolution and
 * still not a date: `2020-02-31` and `2020-13-01` are neither on the calendar
 * nor enterable in the native date control, which sanitises them to nothing,
 * so no answer can ever equal one.
 * `outOfRange` — the operand is a date of the right shape that the attribute's
 * own picker cannot record, because its bounds have moved.
 */
export type OperandDateProblem =
  | Readonly<{ kind: 'wrongResolution'; value: string; resolution: DateFormat }>
  | Readonly<{ kind: 'impossibleDate'; value: string }>
  | Readonly<{ kind: 'outOfRange'; value: string }>;

/**
 * A date problem nobody has written words for, which TypeScript proves cannot
 * happen: a kind added above arrives as a typecheck failure at each of the two
 * places that has to say it — the row and the dialog — rather than as a rule
 * marked with an empty sentence.
 */
export const assertNoSuchDateProblem = (problem: never): never => {
  throw new Error(
    `No message is written for the date problem ${JSON.stringify(problem)}.`,
  );
};

/**
 * Two ISO date strings compared as the bound that would refuse one is.
 *
 * Truncated to the shorter of the two before comparing, which is what
 * fresco-ui's own `min`/`max` validation does (`compareDateStrings`): a bound
 * and an answer may be at different resolutions, and a year overlapping a
 * full-date bound is inside it. Stated the same way here so a stored operand
 * is reported by exactly the rule that would have refused it on entry.
 */
const compareDateStrings = (a: string, b: string): number => {
  const length = Math.min(a.length, b.length);
  const left = a.slice(0, length);
  const right = b.slice(0, length);
  if (left < right) return -1;
  return left > right ? 1 : 0;
};

/**
 * Everything wrong with the date this rule compares against.
 *
 * The companion to `operandOptionProblems`, for the other kind of attribute
 * whose answers are a KNOWN set rather than anything of the right type: a
 * datetime attribute records dates at one resolution, between two bounds, and
 * both are ordinary edits to the variable — made in the codebook editor, long
 * after the rule was written, by someone who cannot see the rule.
 *
 * Nothing else catches this. The operand table asks only that a date operand
 * be text, the protocol schema asks the same, and the interview compares the
 * operand against the stored answer verbatim — so a rule left holding
 * `"2020-05-14"` against an attribute now answered `"2020"` reads perfectly
 * and can never match again.
 *
 * Empty for every comparison whose operand is not a date at all — a pattern
 * comparison against a datetime attribute is a regular expression — and for an
 * operand that is not there yet, which is an unfinished rule reported as one.
 */
export const operandDateProblems = (
  variables: RuleVariables,
  variableId: string | undefined,
  operator: string,
  value: unknown,
): OperandDateProblem[] => {
  const variableType = ruleVariableType(variables, variableId);
  if (!operandIsDate(variableType, operator)) return [];
  // A date operand that is not text at all is not a date to check against the
  // picker; it is the wrong kind of value, which `isOperandValidForAttributeType`
  // reports.
  if (typeof value !== 'string' || value === '') return [];

  const parameters = ruleVariableDateParameters(variables, variableId);
  // Asked in two steps, from the schema's own statements about a date, because
  // the two failures are different things to tell a researcher: a date at the
  // wrong PRECISION is one the attribute stopped recording, while a date that
  // is the right precision and still not on the calendar was never a date at
  // all. `DATE_RESOLUTION`/`isValidDateAtResolution` are what the protocol
  // schema holds an authored picker BOUND to, so a rule operand and a codebook
  // bound are read by one definition of a date rather than by two.
  if (!DATE_RESOLUTION[parameters.type].pattern.test(value)) {
    return [{ kind: 'wrongResolution', value, resolution: parameters.type }];
  }
  if (!isValidDateAtResolution(value, parameters.type)) {
    return [{ kind: 'impossibleDate', value }];
  }

  const { min, max } = parameters;
  if (min !== undefined && compareDateStrings(value, min) < 0) {
    return [{ kind: 'outOfRange', value }];
  }
  if (max !== undefined && compareDateStrings(value, max) > 0) {
    return [{ kind: 'outOfRange', value }];
  }
  return [];
};

/**
 * What is wrong with a number a rule compares an attribute against.
 *
 * `unreachableOptionCount` — the rule counts selected options, and names a
 * count this attribute's own option list puts out of reach: an attribute
 * offering two options can only ever have 0, 1 or 2 of them selected, so
 * `more than 2`, `exactly 3` and `fewer than 0` are comparisons no answer
 * satisfies. The count is bounded by the codebook, and a collaborator deleting
 * an option moves that bound under a rule that was reachable when it was
 * written.
 * `unreachableScale` — the attribute records a normalised reading, and the
 * rule names a number off that scale. A variable retyped to `scalar` leaves
 * behind the operand it was compared against as a plain number, and `more than
 * 5` is then a comparison no reading can satisfy.
 */
export type OperandNumberProblem =
  | Readonly<{
      kind: 'unreachableOptionCount';
      value: number;
      optionCount: number;
    }>
  | Readonly<{
      kind: 'unreachableScale';
      value: number;
      min: number;
      max: number;
    }>;

/**
 * A number problem nobody has written words for, which TypeScript proves
 * cannot happen — the same guard `assertNoSuchDateProblem` is, and for the
 * same two readers: the row and the dialog.
 */
export const assertNoSuchNumberProblem = (problem: never): never => {
  throw new Error(
    `No message is written for the number problem ${JSON.stringify(problem)}.`,
  );
};

/**
 * Everything wrong with the number this rule compares against.
 *
 * The third companion to `operandOptionProblems` and `operandDateProblems`,
 * for the third way an attribute's answers are drawn from a known set: a
 * count of selected options runs from none to all of them, and a scalar
 * reading runs from 0 to 1. Both bounds are the codebook's, and neither is
 * checked anywhere else — the operand table asks only that the value be a
 * number of the right kind, the protocol schema asks the same, and the
 * interview compares it against the stored answer verbatim. So a rule left
 * asking for three selected options against an attribute that offers two
 * reads perfectly and can never match.
 *
 * Only what can NEVER match is reported, which is why the operator decides and
 * not the range alone: `not exactly 3` beside the same two-option attribute
 * matches every answer there is, and calling that broken would send a
 * researcher to fix a rule that fires for everyone.
 *
 * Empty for every comparison the codebook does not bound — a number attribute
 * holds whatever quantity the study measures — and for an operand that is not
 * a number, which is either an unfinished rule or the wrong kind of value, and
 * is reported as one of those.
 */
export const operandNumberProblems = (
  variables: RuleVariables,
  variableId: string | undefined,
  operator: string,
  value: unknown,
): OperandNumberProblem[] => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return [];
  if (!isFilterOperator(operator)) return [];

  const variableType = ruleVariableType(variables, variableId);
  const range = operandNumberRange(
    variableType,
    operator,
    authoredOptions(variables, variableId)?.length,
  );
  if (range === undefined) return [];
  if (rangeSatisfiesComparison(operator, range, value)) return [];

  return [
    range.subject === 'optionCount'
      ? { kind: 'unreachableOptionCount', value, optionCount: range.max }
      : { kind: 'unreachableScale', value, min: range.min, max: range.max },
  ];
};

/**
 * The node or edge types a rule may be pointed at, in codebook order.
 *
 * An edge definition's colour is optional in the schema, so a missing one
 * falls back to the first sequence colour rather than leaving the chip
 * untinted.
 */
export const ruleEntityTypeOptions = (
  codebook: Readonly<Codebook>,
  target: RuleEntityTarget,
  shapeSvgs: Readonly<Record<string, string>>,
): RuleEntityTypeOption[] => {
  if (target === 'edge') {
    return Object.entries(codebook.edge ?? {}).map(([value, definition]) => ({
      value,
      label: codebookLabel(definition.name, value),
      color: definition.color ?? DEFAULT_EDGE_COLOR,
    }));
  }

  return Object.entries(codebook.node ?? {}).map(([value, definition]) => ({
    value,
    label: codebookLabel(definition.name, value),
    color: definition.color,
    shape: resolveNodeShapeReference(
      definition.shape.default,
      definition.customShapes,
      shapeSvgs,
    ),
  }));
};
