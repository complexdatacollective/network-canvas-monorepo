import {
  CASED_VARIABLE_TYPES,
  CONTEXTUAL_ATTRIBUTE_KEYS,
  CONTEXTUAL_ATTRIBUTES,
  CONTEXTUAL_VALUES,
  type ContextualAttribute,
  contextualAttributeDefinition,
  type ContextualAttributeRefusal,
  definitionContextualRefusal,
  type DynamicValueRole,
  type DynamicValueSiteContext,
  dynamicValueNameFor,
  dynamicValueStatus,
  dynamicValueTypeOf,
  dynamicValueUnshowableReason,
  FALSE_CASE,
  FUNCTION_DEFINITIONS,
  type FunctionInput,
  functionInputs,
  type FunctionUse,
  isInterviewContextualAttribute,
  isAttributeDynamicValueRole,
  isLabelledDynamicValueRole,
  nodeContextualAttributeNamed,
  optionCaseKey,
  type ParsedDynamicValuePath,
  parseDynamicValueName,
  TRUE_CASE,
  type VariableType,
} from '@codaco/protocol-validation';
import { readOwnProperty } from '@codaco/shared-consts';

/**
 * Something a piece of text can show at one place: a value the interview
 * knows, an attribute, the Label or a dynamic attribute of an entity in
 * context there, a dynamic attribute of the interview, or a use of a function
 * declared beside the text. What
 * Architect offers to insert, built from the same availability rules the
 * protocol is validated against (`dynamicValueStatus`).
 */
export type DynamicValueChoice = Readonly<{
  /**
   * The name the text uses for it (`dynamicValueNameFor`), such as
   * `ego_<variable id>`. A researcher never reads it: its pill is labelled
   * from the attribute's name.
   */
  name: string;
  /**
   * What it is: a contextual attribute of a node or of the interview, a
   * contextual value of built-in wording, an attribute, a node's Label, a
   * dynamic attribute of an entity's type or of the interview, a use of a
   * function, or a condition declared beside the text.
   */
  kind:
    | 'contextualAttribute'
    | 'contextual'
    | 'attribute'
    | 'label'
    | 'dynamicAttribute'
    | 'function'
    | 'condition';
  /** The condition a condition value names. */
  condition?: Readonly<{ id: string }>;
  /** The use of a function that a function value names. */
  function?: FunctionUse;
  /**
   * The role whose value it is: for a function, the role of the entity that
   * it is read on. Undefined for a contextual or a dynamic attribute of
   * the interview, a contextual value and a function that is about no entity
   * (Number of nodes).
   */
  role: DynamicValueRole | undefined;
  /**
   * The attribute's id, the dynamic attribute's id, the function's id, the
   * contextual attribute's key, or the contextual value's id; empty for a label.
   */
  variableId: string;
  /**
   * The codebook's name for the attribute or the dynamic attribute;
   * undefined for anything else.
   */
  variableName: string | undefined;
  /** The researcher's description of a dynamic attribute that has one. */
  description?: string;
  /**
   * Its type, as `dynamicValueTypeOf` gives it for every kind of value: the
   * one type vocabulary of values, by which a function's parameter accepts
   * only the values of its own type.
   */
  variableType: VariableType;
  /** Whether it can be missing, so text shows it only when it is not. */
  optional: boolean;
  /** Whether text can choose a version by its number. */
  numeric: boolean;
  /**
   * The answers text can choose a version by, for a categorical, ordinal or
   * boolean attribute or dynamic attribute, each with the case key that
   * chooses it; for a Boolean
   * or categorical contextual value, the cases that its wording gives a
   * version (`true` alone for a Boolean value, as Network Canvas's wording
   * gives `true` and any other value).
   */
  options: readonly DynamicValueOption[];
  /**
   * Why text cannot show it as words, though it can choose wording by it, or
   * undefined when it can: a yes/no attribute shows its answers' labels, so
   * one without labels for both answers needs them first (`needsLabels`),
   * an on/off switch, which never has any, cannot be shown (`switch`), and a
   * Boolean dynamic attribute, or a Boolean or categorical contextual value,
   * only chooses the version of the wording that is shown (`chooses`).
   */
  unshowable: 'needsLabels' | 'switch' | 'chooses' | undefined;
  /**
   * Why neither text nor a rule here can use it, for a contextual attribute of
   * something that is in context: lists show it with the reason.
   */
  refusal?: ContextualAttributeRefusal;
}>;

export type DynamicValueOption = Readonly<{
  /**
   * The select case key that chooses this answer: the option's id written
   * as a name (`optionCaseKey`), or `true` and `false` for a yes/no value.
   */
  caseKey: string;
  /** The stored option value. */
  value: string | number | boolean;
  /** The option's label as the codebook holds it, if it has one. */
  label: unknown;
}>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isOptionValue = (value: unknown): value is string | number | boolean =>
  typeof value === 'string' ||
  typeof value === 'number' ||
  typeof value === 'boolean';

// `variable.type` is whatever a stored protocol holds, so ask the set as a set of
// anything: a value that is not a cased type is simply not in it.
const casedTypes: ReadonlySet<unknown> = CASED_VARIABLE_TYPES;

/**
 * The answers text can give a version for: a yes/no attribute's two, with
 * the labels its options give them, and each option of a categorical or
 * ordinal attribute that has an id, in codebook order.
 */
const optionsOf = (variable: Record<string, unknown>): DynamicValueOption[] => {
  if (!casedTypes.has(variable.type)) return [];
  const options: unknown[] = Array.isArray(variable.options)
    ? variable.options
    : [];
  if (variable.type === 'boolean') {
    const labelFor = (value: boolean): unknown => {
      const option = options.find(
        (each) => isRecord(each) && each.value === value,
      );
      return isRecord(option) ? option.label : undefined;
    };
    return [
      { caseKey: TRUE_CASE, value: true, label: labelFor(true) },
      { caseKey: FALSE_CASE, value: false, label: labelFor(false) },
    ];
  }
  return options.flatMap((option) =>
    isRecord(option) &&
    typeof option.id === 'string' &&
    isOptionValue(option.value)
      ? [
          {
            caseKey: optionCaseKey(option.id),
            value: option.value,
            label: option.label,
          },
        ]
      : [],
  );
};

/** The one case a yes/no value that is never shown is worded for. */
const FLAG_OPTIONS: readonly DynamicValueOption[] = [
  { caseKey: TRUE_CASE, value: true, label: undefined },
];

/**
 * The contextual values that built-in wording at this place can show or
 * choose its version by (`DynamicValueSiteContext.contextual`), in the order
 * in which its binding names them.
 */
const contextualChoices = (
  context: DynamicValueSiteContext,
): DynamicValueChoice[] =>
  Object.entries(context.contextual ?? {}).flatMap(
    ([name, entry]): DynamicValueChoice[] => {
      const parsed: ParsedDynamicValuePath = { kind: 'contextual', name };
      if (dynamicValueStatus(parsed, context).status !== 'available') {
        return [];
      }
      const { type } = CONTEXTUAL_VALUES[entry.value];
      const options: DynamicValueOption[] =
        type === 'boolean'
          ? [...FLAG_OPTIONS]
          : type === 'categorical'
            ? (entry.cases ?? []).map((caseKey) => ({
                caseKey,
                value: caseKey,
                label: undefined,
              }))
            : [];
      return [
        {
          name,
          kind: 'contextual',
          role: undefined,
          variableId: entry.value,
          variableName: undefined,
          variableType: dynamicValueTypeOf(parsed, context) ?? type,
          // Network Canvas always supplies it, though a name or a list of
          // names can be empty.
          optional: type === 'text',
          numeric: type === 'number',
          options,
          unshowable:
            type === 'boolean' || type === 'categorical'
              ? 'chooses'
              : undefined,
        },
      ];
    },
  );

/**
 * The value that `attribute` is of the node of `role`, or, without one, of the
 * interview. Undefined where it is not about that, or has no name in text.
 */
const contextualPathOf = (
  attribute: ContextualAttribute,
  role: DynamicValueRole | undefined,
):
  | Extract<ParsedDynamicValuePath, { kind: 'contextualAttribute' }>
  | undefined => {
  if (role === undefined) {
    return isInterviewContextualAttribute(attribute)
      ? { kind: 'contextualAttribute', attribute }
      : undefined;
  }
  const { nameWord } = contextualAttributeDefinition(attribute);
  const named =
    nameWord === undefined ? undefined : nodeContextualAttributeNamed(nameWord);
  return named !== undefined && isLabelledDynamicValueRole(role)
    ? { kind: 'contextualAttribute', attribute: named, role }
    : undefined;
};

/**
 * Everything text at this place can show: the contextual values of built-in
 * wording first, then for each available role its node's label, where it is
 * a node, its attributes in codebook order, its dynamic attributes by name and
 * its contextual attributes, the roles this place is about first and the participant's own after
 * them, then the interview's dynamic attributes and its contextual attributes.
 */
export const dynamicValueChoices = (
  context: DynamicValueSiteContext,
): DynamicValueChoice[] => {
  const available = (parsed: ParsedDynamicValuePath) =>
    dynamicValueStatus(parsed, context);
  // The contextual attributes of the node of `role`, or of the interview. One
  // that the definitions of the codebook cannot read is among them, with why.
  const contextualAttributesOf = (
    role: DynamicValueRole | undefined,
  ): DynamicValueChoice[] =>
    CONTEXTUAL_ATTRIBUTE_KEYS.flatMap((attribute): DynamicValueChoice[] => {
      const parsed = contextualPathOf(attribute, role);
      if (parsed === undefined) return [];
      const status = available(parsed);
      const refusal =
        status.status === 'available' ||
        context.contextualAttributes?.has(attribute) !== false
          ? undefined
          : definitionContextualRefusal(
              role === undefined ? 'interview' : 'node',
              attribute,
            );
      if (status.status !== 'available' && refusal === undefined) return [];
      return [
        {
          name: dynamicValueNameFor(parsed),
          kind: 'contextualAttribute',
          role,
          variableId: attribute,
          variableName: undefined,
          variableType: CONTEXTUAL_ATTRIBUTES[attribute].type,
          optional: status.status === 'available' && status.argument.optional,
          numeric: status.status === 'available' && status.argument.numeric,
          // The interview language has no cases: each language has its own
          // string.
          options:
            attribute === 'nodeType' && role !== undefined
              ? (context.nodeTypesOf?.(role) ?? []).map((type) => ({
                  caseKey: optionCaseKey(type),
                  value: type,
                  label: undefined,
                }))
              : [],
          unshowable: undefined,
          ...(refusal !== undefined && { refusal }),
        },
      ];
    });
  const labelOf = (role: DynamicValueRole): DynamicValueChoice[] => {
    if (!isLabelledDynamicValueRole(role)) return [];
    const parsed: ParsedDynamicValuePath = { kind: 'label', role };
    const status = available(parsed);
    if (status.status !== 'available') return [];
    return [
      {
        name: dynamicValueNameFor(parsed),
        kind: 'label',
        role,
        variableId: '',
        variableName: undefined,
        variableType: dynamicValueTypeOf(parsed, context) ?? 'text',
        // Missing only where no node may be on screen.
        optional: status.argument.optional,
        numeric: false,
        options: [],
        unshowable: undefined,
      },
    ];
  };
  // The conditions declared beside the text: each true or false, and so
  // only ever worded for, as an "If".
  const conditions = [...(context.conditions ?? [])].flatMap(
    ([id, { about }]): DynamicValueChoice[] => {
      const parsed: ParsedDynamicValuePath = {
        kind: 'condition',
        conditionId: id,
      };
      if (available(parsed).status !== 'available') return [];
      return [
        {
          name: dynamicValueNameFor(parsed),
          kind: 'condition',
          condition: { id },
          role: about ?? 'ego',
          variableId: '',
          variableName: undefined,
          variableType: dynamicValueTypeOf(parsed, context) ?? 'boolean',
          optional: false,
          numeric: false,
          options: FLAG_OPTIONS,
          unshowable: 'switch',
        },
      ];
    },
  );
  const attributesOf = (role: DynamicValueRole): DynamicValueChoice[] =>
    isAttributeDynamicValueRole(role)
      ? Object.entries(context.variablesFor(role) ?? {}).flatMap(
          ([variableId, variable]): DynamicValueChoice[] => {
            const parsed: ParsedDynamicValuePath = {
              kind: 'attribute',
              role,
              variableId,
            };
            if (available(parsed).status !== 'available') return [];
            const full: Record<string, unknown> = isRecord(variable)
              ? variable
              : {};
            return [
              {
                name: dynamicValueNameFor(parsed),
                kind: 'attribute',
                role,
                variableId,
                variableName:
                  typeof full.name === 'string' && full.name.trim() !== ''
                    ? full.name
                    : undefined,
                variableType:
                  dynamicValueTypeOf(parsed, context) ?? variable.type,
                optional: true,
                numeric:
                  variable.type === 'number' || variable.type === 'scalar',
                options: optionsOf(full),
                unshowable:
                  dynamicValueUnshowableReason(variable) === undefined
                    ? undefined
                    : full.component === 'Toggle'
                      ? 'switch'
                      : 'needsLabels',
              },
            ];
          },
        )
      : [];
  // The dynamic attributes of one owner, by name.
  const dynamicAttributeChoices = (
    definitions: DynamicValueSiteContext['interviewDynamicAttributes'],
    role: DynamicValueRole | undefined,
    pathOf: (id: string) => ParsedDynamicValuePath,
  ): DynamicValueChoice[] =>
    Object.entries(definitions ?? {})
      .flatMap(([id, dynamicAttribute]): DynamicValueChoice[] => {
        const { name, description, type } = dynamicAttribute;
        const parsed = pathOf(id);
        const status = available(parsed);
        if (status.status !== 'available') return [];
        return [
          {
            name: dynamicValueNameFor(parsed),
            kind: 'dynamicAttribute',
            role,
            variableId: id,
            variableName: name,
            ...(description !== undefined && { description }),
            variableType: type,
            optional: status.argument.optional,
            numeric: status.argument.numeric,
            options: optionsOf(dynamicAttribute),
            // Its values have no labels, so text can only choose by it.
            unshowable:
              status.argument.unshowable === undefined ? undefined : 'chooses',
          },
        ];
      })
      .toSorted((first, second) =>
        (first.variableName ?? '').localeCompare(second.variableName ?? ''),
      );
  const dynamicAttributesOf = (role: DynamicValueRole): DynamicValueChoice[] =>
    isAttributeDynamicValueRole(role)
      ? dynamicAttributeChoices(
          context.dynamicAttributesFor?.(role),
          role,
          (id) => ({ kind: 'dynamicAttribute', role, id }),
        )
      : [];
  const interviewDynamicAttributes = dynamicAttributeChoices(
    context.interviewDynamicAttributes,
    undefined,
    (id) => ({ kind: 'interviewDynamicAttribute', id }),
  );
  // The uses of functions declared beside the text that it can read here.
  const functions = Object.entries(context.functions ?? {}).flatMap(
    ([id, use]): DynamicValueChoice[] => {
      const parsed: ParsedDynamicValuePath = { kind: 'function', id };
      const status = available(parsed);
      if (status.status !== 'available') return [];
      return [
        {
          name: dynamicValueNameFor(parsed),
          kind: 'function',
          function: use,
          role: functionRoleOf(use, context.functions),
          variableId: id,
          variableName: undefined,
          variableType:
            dynamicValueTypeOf(parsed, context) ??
            FUNCTION_DEFINITIONS[use.function].result,
          optional: status.argument.optional,
          numeric: status.argument.numeric,
          options: [],
          unshowable: undefined,
        },
      ];
    },
  );
  const roles = [...context.roles];
  const attributes = [
    ...roles.filter((role) => role !== 'ego'),
    ...roles.filter((role) => role === 'ego'),
  ].flatMap((role) => [
    ...labelOf(role),
    ...attributesOf(role),
    ...dynamicAttributesOf(role),
    ...contextualAttributesOf(role),
  ]);
  return [
    ...contextualChoices(context),
    ...attributes,
    ...interviewDynamicAttributes,
    ...contextualAttributesOf(undefined),
    ...functions,
    ...conditions,
  ];
};

/**
 * The role of the entity that a use of a function is read on: the node that
 * it is about, or the entity whose value it reads (through the functions
 * whose results it takes, among `functions`); undefined for one that is
 * about no entity (Number of nodes).
 */
const functionRoleOf = (
  use: FunctionUse,
  functions: Readonly<Record<string, FunctionUse>> = {},
): DynamicValueRole | undefined => {
  const seen = new Set<FunctionUse>();
  let current: FunctionUse | undefined = use;
  while (current !== undefined && !seen.has(current)) {
    seen.add(current);
    if ('about' in current) return current.about;
    // Only the value whose answer the function changes decides its role;
    // a parameter that controls what it reads never does.
    const input: FunctionInput | undefined = functionInputs(current).find(
      ({ effect }) => effect === 'subject',
    );
    const parsed: ParsedDynamicValuePath | undefined =
      input === undefined ? undefined : parseDynamicValueName(input.name);
    if (parsed === undefined) return undefined;
    if (parsed.kind !== 'function') {
      return 'role' in parsed ? parsed.role : undefined;
    }
    current = readOwnProperty(functions, parsed.id);
  }
  return undefined;
};

/**
 * Whether `choice` is only ever true or false: a condition declared beside
 * the text. It chooses which of two versions of the text is shown. It is
 * never shown.
 */
export const isFlagChoice = (choice: DynamicValueChoice): boolean =>
  choice.kind === 'condition';
