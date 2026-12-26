import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import {
  type Codebook,
  type CodebookDynamicAttribute,
  type DynamicAttributeValue,
  type FunctionUse,
  isValueCases,
  type LocaleTag,
  type OptionValue,
  ownerDefinitionOf,
  parseDynamicValueName,
} from '@codaco/protocol-validation';
import { readOwnProperty } from '@codaco/shared-consts';

import { contextualAttributeName } from '../../fields/contextualAttributeNames.ts';
import { dateText } from '../../fields/dynamicText/functionCatalog.ts';
import {
  type ProtocolLocalization,
  resolveTranslation,
} from '../../localization/localizedText.ts';
import type { CodebookSubject } from '../../protocol-context.ts';
import type { FunctionRuleReading } from '../../rules/ruleDescription.ts';
import { shortConditionSentence } from '../../rules/shortRuleSentence.ts';

/** What is said of the value of a dynamic attribute. */
export const definitionMessages = defineMessages({
  boolean: {
    id: 'protocolBuilder.dynamicAttribute.booleanSummary',
    defaultMessage: 'True when {rules}',
    description:
      'Says briefly when a Boolean dynamic attribute is true, beside its name in a list. rules is the rules in words, such as “age is at least 18 and closeness is at least 4”.',
  },
  noValue: {
    id: 'protocolBuilder.dynamicAttribute.noValue',
    defaultMessage: 'no value',
    description:
      'One of the values that a dynamic attribute can have, at the end of a list of them such as “Child, Adult or no value”: the dynamic attribute then has no value.',
  },
  add: {
    id: 'protocolBuilder.dynamicAttribute.sumPhrase',
    defaultMessage: 'the sum of {values}',
    description:
      'The value of a dynamic attribute in words, such as “the sum of household size and 2”. values is a list of two or more values in words.',
  },
  subtract: {
    id: 'protocolBuilder.dynamicAttribute.differencePhrase',
    defaultMessage: '{first} minus {second}',
    description:
      'The value of a dynamic attribute in words, such as “household size minus 1”. first and second are values in words.',
  },
  multiply: {
    id: 'protocolBuilder.dynamicAttribute.productPhrase',
    defaultMessage: 'the product of {values}',
    description:
      'The value of a dynamic attribute in words, such as “the product of hours worked and 52”. values is a list of two or more values in words, which are multiplied.',
  },
  divide: {
    id: 'protocolBuilder.dynamicAttribute.quotientPhrase',
    defaultMessage: '{first} divided by {second}',
    description:
      'The value of a dynamic attribute in words, such as “household size divided by 2”. first and second are values in words.',
  },
  average: {
    id: 'protocolBuilder.dynamicAttribute.averagePhrase',
    defaultMessage: 'the average of {values}',
    description:
      'The value of a dynamic attribute in words, such as “the average of closeness and trust”. values is a list of two or more values in words.',
  },
  numberOfNodes: {
    id: 'protocolBuilder.dynamicAttribute.countPhrase',
    defaultMessage: 'the number of {type} nodes',
    description:
      'The value of a dynamic attribute in words, such as “the number of Friend nodes”. type is the name of a node type.',
  },
  edgesOfType: {
    id: 'protocolBuilder.dynamicAttribute.edgesOfTypePhrase',
    defaultMessage: 'the node’s number of {type} edges',
    description:
      'The value of a dynamic attribute in words, such as “the node’s number of Friend edges”: the result of the function Number of edges, which counts the edges (relationships) that join the node to other nodes. type is the name of an edge type. It can also be the subject of a comparison, such as “the node’s number of Friend edges is greater than 2”.',
  },
  edgesOfAnyType: {
    id: 'protocolBuilder.dynamicAttribute.edgesOfAnyTypePhrase',
    defaultMessage: 'the node’s number of edges',
    description:
      'The value of a dynamic attribute in words: the result of the function Number of edges, where it counts the edges (relationships) of every type that join the node to other nodes. It can also be the subject of a comparison, such as “the node’s number of edges is greater than 2”.',
  },
  nodeNumber: {
    id: 'protocolBuilder.dynamicAttribute.nodeNumberPhrase',
    defaultMessage:
      'the position of the node among the nodes of its type, in the order in which they were added',
    description:
      'The value of a dynamic attribute in words: the contextual attribute Node number, which is 1 for the first node of a type that was added to the interview, 2 for the second, and so on.',
  },
  yearsSince: {
    id: 'protocolBuilder.dynamicAttribute.yearsPhrase',
    defaultMessage: 'the number of whole years since {date}',
    description:
      'The value of a dynamic attribute in words, such as “the number of whole years since date of birth”. date is the name of a date attribute, or a date in words.',
  },
  today: {
    id: 'protocolBuilder.dynamicAttribute.todayPhrase',
    defaultMessage: 'the date of the interview',
    description:
      'The value of a dynamic attribute in words: the contextual attribute Today’s date.',
  },
  firstLetters: {
    id: 'protocolBuilder.dynamicAttribute.firstLettersPhrase',
    defaultMessage:
      '{count, plural, =0 {the first letters of {text}} one {the first letter of {text}} other {the first # letters of {text}}}',
    description:
      'The value of a dynamic attribute in words, such as “the first 2 letters of nickname”. text is a value in words, such as the name of an attribute. count is how many letters are taken; it is 0 where the number is itself worked out during the interview.',
  },
  initials: {
    id: 'protocolBuilder.dynamicAttribute.initialsPhrase',
    defaultMessage: 'the initials of {text}',
    description:
      'The value of a dynamic attribute in words, such as “the initials of name”. text is a value in words, such as the name of an attribute.',
  },
  findAttribute: {
    id: 'protocolBuilder.dynamicAttribute.findPhrase',
    defaultMessage:
      'the answer to the Text attribute with “{text}” in its name',
    description:
      'The value of a dynamic attribute in words, such as “the answer to the Text attribute with “name” in its name”. text is what the function Find attribute looks for in the names of the attributes of the node. “Text” is the name of a type of attribute.',
  },
  subtractFrom: {
    id: 'protocolBuilder.dynamicAttribute.differenceFromPhrase',
    defaultMessage: '{first}, minus {second}',
    description:
      'The value of a dynamic attribute in words, such as “the sum of age and height, minus 1”, where first is the result of a function in words. The comma ends the words for first, so that it is clear that the second value is subtracted from all of it. second is a value in words.',
  },
  divideFrom: {
    id: 'protocolBuilder.dynamicAttribute.quotientFromPhrase',
    defaultMessage: '{first}, divided by {second}',
    description:
      'The value of a dynamic attribute in words, such as “the sum of age and height, divided by 2”, where first is the result of a function in words. The comma ends the words for first, so that it is clear that all of it is divided. second is a value in words.',
  },
  result: {
    id: 'protocolBuilder.dynamicAttribute.resultPhrase',
    defaultMessage: 'the result of {phrase}',
    description:
      'A subtraction or a division inside a longer value in words, such as “the sum of age and the result of height minus 1”. phrase is the subtraction or division in words, such as “height minus 1”.',
  },
  pair: {
    id: 'protocolBuilder.dynamicAttribute.pairPhrase',
    defaultMessage: '{first}, and {second}',
    description:
      'Two values in words, joined for “the sum of”, “the product of” or “the average of”, where first is the result of a function in words, such as “the sum of the product of age and 2, and height”. The comma ends the words for first.',
  },
  single: {
    id: 'protocolBuilder.dynamicAttribute.singleSentence',
    defaultMessage: 'The value is {value}.',
    description:
      'Says what the value of a dynamic attribute is, under its settings. value is the value in words, such as “the sum of household size and 1”.',
  },
  booleanSentence: {
    id: 'protocolBuilder.dynamicAttribute.booleanSentence',
    defaultMessage: 'The value is true when {rules}. Otherwise it is false.',
    description:
      'Says what the value of a Boolean dynamic attribute is, under its rules. rules is the rules in words, such as “age is at least 18 and closeness is at least 4”.',
  },
  metCase: {
    id: 'protocolBuilder.dynamicAttribute.metCase',
    defaultMessage: '{value} if {rules}',
    description:
      'One of the values that a dynamic attribute can have, with the rules that choose it, in the sentence “The value is Child if age is less than 18, and Adult otherwise.”',
  },
  notMetCase: {
    id: 'protocolBuilder.dynamicAttribute.notMetCase',
    defaultMessage: '{value} unless {rules}',
    description:
      'One of the values that a dynamic attribute can have, with the rules that must not match for it to be chosen, in a sentence such as “The value is Adult unless age is less than 18, and Child otherwise.”',
  },
  otherwiseCase: {
    id: 'protocolBuilder.dynamicAttribute.otherwiseCase',
    defaultMessage: '{value} otherwise',
    description:
      'The value that a dynamic attribute has when no rules match, last in the sentence “The value is Child if age is less than 18, and Adult otherwise.”',
  },
  joinedCases: {
    id: 'protocolBuilder.dynamicAttribute.joinedCases',
    defaultMessage: '{cases}, and {last}',
    description:
      'Joins the last of the values that a dynamic attribute can have to those before it. cases is one or more values with their rules, separated by commas; last is the value that it has otherwise.',
  },
  undescribed: {
    id: 'protocolBuilder.dynamicAttribute.undescribed',
    defaultMessage: 'The value is described here when it is complete.',
    description:
      'Shown under the settings of a dynamic attribute, in place of the sentence that describes its value, while part of the value is still missing.',
  },
  noType: {
    id: 'protocolBuilder.dynamicAttribute.noType',
    defaultMessage: 'Select a type to set the value of this attribute.',
    description:
      'Shown in the editor of a new dynamic attribute, in place of the settings of its value, before a type has been selected.',
  },
  usage: {
    id: 'protocolBuilder.dynamicAttribute.usage',
    defaultMessage:
      'Rules can test this attribute, and it is included in exported data.',
    description:
      'Shown under the settings of a dynamic attribute: what it can be used for.',
  },
});

/** What a definition is described from. */
export type DescribeDefinitionContext = Readonly<{
  /** The codebook, with the owner as it is being edited. */
  codebook: Readonly<Codebook>;
  owner: CodebookSubject;
  localization?: ProtocolLocalization | undefined;
  locale?: LocaleTag | undefined;
}>;

const ownerOf = ({ codebook, owner }: DescribeDefinitionContext) =>
  ownerDefinitionOf(codebook, owner);

const CALCULATIONS = new Set<FunctionUse['function']>([
  'add',
  'subtract',
  'multiply',
  'divide',
  'average',
]);

/**
 * A definition's values in words. `within` is the functions that are being
 * described: a function that reads itself, which the schema refuses, is
 * described as a value that is missing.
 */
class Describer {
  readonly #intl: IntlShape;
  readonly #context: DescribeDefinitionContext;

  constructor(intl: IntlShape, context: DescribeDefinitionContext) {
    this.#intl = intl;
    this.#context = context;
  }

  #use(id: string): FunctionUse | undefined {
    return readOwnProperty(ownerOf(this.#context)?.functions, id);
  }

  /** The function that gives a value, if one does. */
  #giving(value: DynamicAttributeValue): FunctionUse | undefined {
    if (!('value' in value)) return undefined;
    const parsed = parseDynamicValueName(value.value);
    return parsed?.kind === 'function' ? this.#use(parsed.id) : undefined;
  }

  #named(name: string, within: readonly string[]): string | undefined {
    const parsed = parseDynamicValueName(name);
    const owner = ownerOf(this.#context);
    switch (parsed?.kind) {
      case 'attribute':
        return readOwnProperty(owner?.variables, parsed.variableId)?.name;
      case 'dynamicAttribute':
        return readOwnProperty(owner?.dynamicAttributes, parsed.id)?.name;
      case 'interviewDynamicAttribute':
        return readOwnProperty(
          this.#context.codebook.interview?.dynamicAttributes,
          parsed.id,
        )?.name;
      case 'function':
        return this.functionPhrase(parsed.id, within);
      case 'contextualAttribute':
        // Those with a phrase of their own read better in a sentence than by
        // name.
        return parsed.attribute === 'today' || parsed.attribute === 'nodeNumber'
          ? this.#intl.formatMessage(definitionMessages[parsed.attribute])
          : contextualAttributeName(this.#intl, parsed.attribute);
      case 'condition':
      case 'label':
      case 'contextual':
      case undefined:
      default:
        return undefined;
    }
  }

  value(
    value: DynamicAttributeValue,
    within: readonly string[] = [],
  ): string | undefined {
    if ('number' in value) return this.#intl.formatNumber(value.number);
    if ('date' in value) return dateText(this.#intl, value.date);
    return this.#named(value.value, within);
  }

  /** Whether a calculation gives a value, whose words can contain “and”. */
  #isCalculated(value: DynamicAttributeValue): boolean {
    const kind = this.#giving(value)?.function;
    return kind !== undefined && CALCULATIONS.has(kind);
  }

  /**
   * A value in words, as a part of a calculation. Of the calculations, only a
   * subtraction and a division are not a noun with what it is made of (“the sum
   * of…”), so each is named as a result.
   */
  #part(
    value: DynamicAttributeValue,
    within: readonly string[],
  ): string | undefined {
    const phrase = this.value(value, within);
    const kind = this.#giving(value)?.function;
    return phrase !== undefined && (kind === 'subtract' || kind === 'divide')
      ? this.#intl.formatMessage(definitionMessages.result, { phrase })
      : phrase;
  }

  /** The values of a calculation, joined, or undefined while one has none. */
  #joined(
    values: readonly DynamicAttributeValue[],
    within: readonly string[],
  ): string | undefined {
    const parts = values.flatMap((value) => this.#part(value, within) ?? []);
    if (parts.length < values.length) return undefined;
    const [first, second] = parts;
    return parts.length === 2 &&
      values[0] !== undefined &&
      this.#isCalculated(values[0]) &&
      first !== undefined &&
      second !== undefined
      ? this.#intl.formatMessage(definitionMessages.pair, { first, second })
      : this.#intl.formatList(parts);
  }

  #pair(
    message: 'subtract' | 'divide',
    first: DynamicAttributeValue,
    second: DynamicAttributeValue,
    within: readonly string[],
  ): string | undefined {
    const before = this.value(first, within);
    const after = this.#part(second, within);
    return before === undefined || after === undefined
      ? undefined
      : this.#intl.formatMessage(
          !this.#isCalculated(first)
            ? definitionMessages[message]
            : message === 'subtract'
              ? definitionMessages.subtractFrom
              : definitionMessages.divideFrom,
          { first: before, second: after },
        );
  }

  /** What the owner's use `id` of a function gives, in words. */
  functionPhrase(
    id: string,
    outer: readonly string[] = [],
  ): string | undefined {
    const use = this.#use(id);
    if (use === undefined || outer.includes(id)) return undefined;
    const within = [...outer, id];
    const intl = this.#intl;
    switch (use.function) {
      case 'add':
      case 'multiply':
      case 'average': {
        const values = this.#joined(use.values, within);
        return values === undefined
          ? undefined
          : intl.formatMessage(definitionMessages[use.function], { values });
      }
      case 'subtract':
        return this.#pair('subtract', use.from, use.subtract, within);
      case 'divide':
        return this.#pair('divide', use.dividend, use.divisor, within);
      case 'yearsSince': {
        const date = this.value(use.date, within);
        return date === undefined
          ? undefined
          : intl.formatMessage(definitionMessages.yearsSince, { date });
      }
      case 'firstLetters': {
        const text = this.value(use.from, within);
        return text === undefined
          ? undefined
          : intl.formatMessage(definitionMessages.firstLetters, {
              text,
              count: 'number' in use.count ? use.count.number : 0,
            });
      }
      case 'initials': {
        const text = this.value(use.from, within);
        return text === undefined
          ? undefined
          : intl.formatMessage(definitionMessages.initials, { text });
      }
      case 'findAttribute': {
        const { search } = use;
        const text = 'pattern' in search ? `/${search.pattern}/` : search.text;
        return intl.formatMessage(definitionMessages.findAttribute, { text });
      }
      case 'numberOfNodes': {
        const type = readOwnProperty(
          this.#context.codebook.node,
          use.nodeType,
        )?.name;
        return type === undefined
          ? undefined
          : intl.formatMessage(definitionMessages.numberOfNodes, { type });
      }
      case 'numberOfEdges': {
        if (use.edgeType === undefined) {
          return intl.formatMessage(definitionMessages.edgesOfAnyType);
        }
        const type = readOwnProperty(
          this.#context.codebook.edge,
          use.edgeType,
        )?.name;
        return type === undefined
          ? undefined
          : intl.formatMessage(definitionMessages.edgesOfType, { type });
      }
      case 'nodeNumber':
        return intl.formatMessage(definitionMessages.nodeNumber);
      case 'today':
        return intl.formatMessage(definitionMessages.today);
      // Only a sort rule can use it, so no value of the codebook reads it.
      case 'existingOrder':
        return undefined;
    }
    return use satisfies never;
  }

  /** The rules of the owner's condition `id`, joined as it combines them. */
  rules(id: string): string | undefined {
    const condition = readOwnProperty(ownerOf(this.#context)?.conditions, id);
    if (condition === undefined || condition.rules.length === 0) {
      return undefined;
    }
    const { codebook, owner, localization, locale } = this.#context;
    const functions: FunctionRuleReading = {
      label: (functionId) => this.functionPhrase(functionId),
      kind: (functionId) => this.#use(functionId)?.function,
    };
    return shortConditionSentence(this.#intl, condition, {
      codebook,
      functions,
      aboutEdge: owner.entity === 'edge',
      ...(localization !== undefined && { localization }),
      ...(locale !== undefined && { locale }),
    });
  }
}

/** What each value or option of a definition is, in words. */
const outcomesOf = (
  describer: Describer,
  definition: CodebookDynamicAttribute,
  context: DescribeDefinitionContext,
) => {
  const options = definition.type === 'categorical' ? definition.options : [];
  return (value: DynamicAttributeValue | OptionValue): string | undefined => {
    if (!('option' in value)) return describer.value(value);
    const option = options.find(({ id }) => id === value.option);
    if (option === undefined) return undefined;
    const { text } = resolveTranslation(
      option.label,
      context.localization,
      context.locale,
    );
    return text === '' ? String(option.value) : text;
  };
};

/**
 * What a dynamic attribute's value is, briefly, for a list of them: “the sum
 * of age and 1”; for a Boolean, when it is true (“True when age is greater
 * than 17”); and for one whose value depends on rules, the values that it can
 * have (“Child, Adult or no value”). `DefinitionSummary` draws it, where it can
 * be drawn. Undefined while part of the value has not
 * been chosen, or names something that no longer exists.
 */
export const definitionSummary = (
  intl: IntlShape,
  definition: CodebookDynamicAttribute,
  context: DescribeDefinitionContext,
): string | undefined => {
  const describer = new Describer(intl, context);
  if (definition.type === 'boolean') {
    const rules = describer.rules(definition.conditionId);
    return rules === undefined
      ? undefined
      : intl.formatMessage(definitionMessages.boolean, { rules });
  }
  const outcomeOf = outcomesOf(describer, definition, context);
  const { value } = definition;
  if (!isValueCases<DynamicAttributeValue | OptionValue>(value)) {
    return outcomeOf(value);
  }
  const outcomes = [
    ...value.cases.map((each) => outcomeOf(each.value)),
    value.otherwise === undefined
      ? intl.formatMessage(definitionMessages.noValue)
      : outcomeOf(value.otherwise),
  ];
  const complete = outcomes.filter((outcome) => outcome !== undefined);
  return complete.length < outcomes.length
    ? undefined
    : intl.formatList([...new Set(complete)], { type: 'disjunction' });
};

/** One of the values that a definition can have, and the rules that choose it. */
type DescribedCase = Readonly<{
  when: 'met' | 'notMet';
  outcome: string;
  conditionId: string;
  /** The case in words. */
  text: string;
}>;

/**
 * What a dynamic attribute's value is, for the sentence of its editor
 * (`DefinitionSentence`): one value, the rules of a Boolean, or the values that
 * rules choose between.
 */
export type DescribedValue =
  | Readonly<{ kind: 'one'; value: string }>
  | Readonly<{ kind: 'boolean'; conditionId: string }>
  | Readonly<{
      kind: 'cases';
      cases: readonly DescribedCase[];
      otherwise: string;
    }>;

/** Undefined where `definitionSummary` is. */
export const describedValue = (
  intl: IntlShape,
  definition: CodebookDynamicAttribute,
  context: DescribeDefinitionContext,
): DescribedValue | undefined => {
  const describer = new Describer(intl, context);
  if (definition.type === 'boolean') {
    const { conditionId } = definition;
    return describer.rules(conditionId) === undefined
      ? undefined
      : { kind: 'boolean', conditionId };
  }
  const outcomeOf = outcomesOf(describer, definition, context);
  const { value } = definition;
  if (!isValueCases<DynamicAttributeValue | OptionValue>(value)) {
    const outcome = outcomeOf(value);
    return outcome === undefined ? undefined : { kind: 'one', value: outcome };
  }
  const cases = value.cases.flatMap(
    ({ value: of, conditionId, when }): DescribedCase[] => {
      const outcome = outcomeOf(of);
      const rules = describer.rules(conditionId);
      return outcome === undefined || rules === undefined
        ? []
        : [
            {
              when,
              outcome,
              conditionId,
              text: intl.formatMessage(caseMessage(when), {
                value: outcome,
                rules,
              }),
            },
          ];
    },
  );
  const otherwise =
    value.otherwise === undefined
      ? intl.formatMessage(definitionMessages.noValue)
      : outcomeOf(value.otherwise);
  return cases.length < value.cases.length || otherwise === undefined
    ? undefined
    : { kind: 'cases', cases, otherwise };
};

/** How a case is said, by whether its rules must match. */
export const caseMessage = (when: 'met' | 'notMet') =>
  when === 'met' ? definitionMessages.metCase : definitionMessages.notMetCase;
