import {
  createAppIntl,
  defineMessages,
  isolateValue,
} from '@codaco/app-i18n/messages';
import type { IntlShape, MessageDescriptor } from '@codaco/app-i18n/messages';
import {
  type Codebook,
  type ContextualAttributeRefusal,
  contextualAttributeDefinition,
  contextualRuleOperators,
  type FilterOperator,
  type FunctionKind,
  type FunctionRuleOperator,
  inlineMarkdownText,
  type LocaleTag,
  type ParsedDynamicValuePath,
  parseDynamicValueName,
  type RuleSiteDefinition,
  isPresenceOperator,
  type PresenceOperator,
} from '@codaco/protocol-validation';

import { booleanValueText } from '../codebook/booleanValue.ts';
import { contextualAttributeLabel } from '../fields/contextualAttributeNames.ts';
import type { FunctionUsePart } from '../fields/dynamicText/functionCatalog.ts';
import { languageAutonym } from '../localization/languageNames.ts';
import {
  type ProtocolLocalization,
  resolveTranslation,
} from '../localization/localizedText.ts';
import {
  contextualOperandType,
  isCompilablePattern,
  isFilterOperator,
  isFunctionRuleOperator,
  operandListType,
  operatorLabel,
  operatorNeedsOperand,
  operatorsForSubject,
  operatorsWithOptionCount,
  operatorsWithRegExp,
  type RuleAttributeType,
} from './operators.ts';
import {
  isCompleteRule,
  isRuleDraft,
  type RuleDraft,
  ruleDraftOptions,
} from './rule.ts';
import {
  assertNoSuchDateProblem,
  assertNoSuchNumberProblem,
  codebookLabel,
  isDynamicRuleVariable,
  isOperandValidForAttributeType,
  isOperatorValidForAttributeType,
  isRuleTargetType,
  type OperandDateProblem,
  operandDateProblems,
  type OperandNumberProblem,
  operandNumberProblems,
  operandOptionProblems,
  hasEntityType,
  type RuleTargetType,
  ruleVariable,
  ruleLayout,
  ruleVariables,
  ruleVariableType,
} from './ruleCodebook.ts';
import {
  dateResolutionMessages,
  isLayoutPlacementRule,
  ruleSubjectMessage,
} from './ruleMessages.ts';

/**
 * The formatter used when a caller has none of its own.
 *
 * `describeRule` is the package's one public rule export, and a host reaches
 * it with a validated protocol and nothing else — the printable protocol
 * summary, an archive job, a server. Those get English; every display surface
 * inside the builder threads the reader's own `intl` in.
 */
const englishIntl = createAppIntl({ locale: 'en' });

/**
 * The entity a rule is about, resolved against the codebook.
 *
 * `missing` says the codebook no longer describes the type this rule names —
 * a collaborator deleted it, or the rule outlived a protocol edit. The
 * remaining fields still describe what the rule SAYS, so a host can show the
 * researcher the rule they have to fix rather than a blank.
 */
export type RuleDescriptionEntity =
  | Readonly<{ kind: 'ego'; label: string; missing: boolean }>
  | Readonly<{ kind: 'interview'; label: string; missing: boolean }>
  /**
   * A node of whatever type, for a rule about a contextual attribute of a node,
   * which names no node type.
   */
  | Readonly<{ kind: 'anyNode'; label: string; missing: false }>
  | Readonly<{
      kind: 'node' | 'edge';
      typeId: string | undefined;
      label: string;
      missing: boolean;
    }>;

export type RuleDescriptionAttribute = Readonly<{
  id: string;
  /** The researcher's name for it, or its id when the codebook has neither. */
  label: string;
  /**
   * Absent when the codebook does not describe this attribute; `'layout'`
   * when it is a layout of the codebook rather than a variable.
   */
  type: RuleAttributeType | undefined;
  /** Whether it is a dynamic attribute. */
  dynamic?: true;
  /** Whether it is a contextual attribute. */
  contextual?: true;
  missing: boolean;
}>;

/** The function whose result a rule compares. */
export type RuleDescriptionFunction = Readonly<{
  /** The function with its parameters, or the words for a function. */
  label: string;
  /**
   * The same words, with each node type and edge type that the parameters
   * name as a part of its own. Absent where the owner's reading gives none.
   */
  parts?: readonly FunctionUsePart[];
  /** Whether the owner no longer declares the use that the rule names. */
  missing: boolean;
  /**
   * How its result is compared, without the function that `operator.text`
   * starts with. Empty until a comparison is chosen.
   */
  comparison: string;
}>;

export type RuleDescriptionOperator = Readonly<{
  id: string | undefined;
  /** How the operator reads in a sentence. */
  text: string;
}>;

/**
 * One operand of a rule, as the rule shows it.
 *
 * `authoredLabel` is true for exactly one kind of operand: an option of a
 * categorical or ordinal attribute that the codebook still has, read as the
 * label that the researcher wrote for it. That label is Markdown everywhere
 * else it is shown. Every other operand is compared verbatim and shown
 * exactly as it is stored: a `contains` operand is a regular expression, the
 * value of an option that the attribute no longer has is a stored value, and
 * so is the value that names an option with no label. Reading one of those as
 * Markdown removes the very characters that it consists of: `.*abc.*` reads
 * back as `.abc.`, `_other_` as `other` and `1.` as nothing at all. That
 * states a rule that the protocol does not contain, in the builder and in the
 * archived summary alike.
 */
type RuleDescriptionOperandItem = Readonly<{
  /** The option's label in place of its value, or the value as stored. */
  value: string | number;
  authoredLabel: boolean;
  /** The id of the node type that `value` is the name of. */
  nodeType?: string;
}>;

export type RuleDescriptionOperand = Readonly<{
  /** One entry per operand. */
  items: readonly RuleDescriptionOperandItem[];
  /**
   * Whether several operands are read with the reader's word for "and" or for
   * "or", which is what the comparison asks of them (`operandListType`). The
   * sentence and the preview both join them by it, in the reader's own list
   * grammar.
   */
  listType: 'conjunction' | 'disjunction';
}>;

/**
 * Each operand as a reader reads it in a sentence: an option's label as the
 * words that it shows, without its Markdown, and anything else exactly as it
 * is stored (see `RuleDescriptionOperandItem`).
 *
 * The sentence shows these readings, and the preview chooses its list words
 * from them (Spanish writes "Ana e Isabel" but "Ana y Juan", which the label
 * `**Isabel**` would hide), so both read the same list the same way.
 */
export const operandReadings = (
  operand: Pick<RuleDescriptionOperand, 'items'>,
): string[] =>
  operand.items.map(({ value, authoredLabel }) =>
    authoredLabel
      ? inlineMarkdownText([String(value)])
          .join('')
          .trim()
      : String(value),
  );

/**
 * Everything that can be wrong with a rule, as one closed list.
 *
 * Enumerated rather than only unioned so that the decision about what the
 * editor DOES with each of them can be a total mapping over this list — see
 * `RULE_PROBLEM_SUMMARIES` in `ruleSet.ts`. The two places that used to name
 * the reportable subset by hand each missed a code, twice: an allowlist cannot
 * be checked against a union, and a rule the row never marked was a rule the
 * researcher had no way of seeing.
 */
export const RULE_PROBLEM_CODES = [
  'unknownTarget',
  'targetNotOffered',
  'missingEntityType',
  'missingAttribute',
  'encryptedAttribute',
  'invalidOperator',
  'invalidOperand',
  'invalidPattern',
  'missingOption',
  'unusableOption',
  'unusableDate',
  'unusableNumber',
  'incomplete',
  'missingId',
  'duplicateId',
  'missingFunction',
  'functionNotAllowed',
  'contextualNotAllowed',
] as const;

export type RuleProblemCode = (typeof RULE_PROBLEM_CODES)[number];

/**
 * The ids held by more than one rule in a set.
 *
 * The one thing wrong with a rule that cannot be seen from the rule: an id is
 * a duplicate only relative to the other rules beside it, so the set has to
 * work it out and hand it in. Stated here, next to the description that
 * reports it, because every reader of a set — the rule list, the field's own
 * verdict, and a host printing a stage out — has to reach the same answer.
 *
 * Only string ids count. A rule holding no id, or something that is not a
 * string, is already reported as `missingId`, and calling two of those
 * duplicates of each other would mark the same rule twice for one fault.
 *
 * The id is read without asking whether the row is a readable rule at all: a
 * rule that does not say what it is about still occupies its id, and the
 * schema counts it when it looks for a duplicate.
 */
export const duplicateRuleIds = (
  rules: readonly unknown[],
): ReadonlySet<string> => {
  const seen = new Set<string>();
  const duplicated = new Set<string>();
  for (const rule of rules) {
    if (typeof rule !== 'object' || rule === null) continue;
    const id: unknown = Reflect.get(rule, 'id');
    if (typeof id !== 'string') continue;
    if (seen.has(id)) duplicated.add(id);
    seen.add(id);
  }
  return duplicated;
};

export type RuleProblem = Readonly<{
  code: RuleProblemCode;
  message: string;
}>;

/**
 * A stored rule read back as a sentence, with everything its ids stand for
 * already resolved.
 *
 * This is the package's one public rule export. It is pure — no React, no
 * form, no editing — because the printable protocol summary needs the same
 * semantics the editor's own preview does, and duplicating the resolution is
 * how the two came to disagree: the summary's attribute chip lost the text
 * saying what kind of attribute it was, leaving a coloured pill with nothing
 * to read.
 *
 * Nothing here throws. A rule may name an entity type or an attribute the
 * codebook no longer has, which is a problem to report and not an error to
 * crash on.
 */
export type RuleDescription = Readonly<{
  target: RuleTargetType | undefined;
  entity: RuleDescriptionEntity | undefined;
  /** Absent for a presence rule, which names no attribute at all. */
  attribute: RuleDescriptionAttribute | undefined;
  /** Only for a rule that compares the result of a function. */
  function?: RuleDescriptionFunction;
  operator: RuleDescriptionOperator;
  /** Absent when the operator takes no operand. */
  operand: RuleDescriptionOperand | undefined;
  /**
   * Whether the sentence has separable parts: a subject that names an
   * attribute, a comparison, and the value it compares against, if the
   * comparison takes one. A rule about a type alone ("Person exists") reads
   * as one unbroken phrase, as does a rule about whether a node has been
   * placed in a layout ("Person placed in the Home layout").
   */
  columns: boolean;
  /** The whole sentence as plain text. */
  text: string;
  /** Empty for a rule the codebook fully describes and the schema accepts. */
  problems: readonly RuleProblem[];
}>;

/** What the functions that a rule can compare may read (`RULE_SITES`). */
export type FunctionLimit = Exclude<RuleSiteDefinition['function'], 'none'>;

/**
 * A node type, an edge type, or an attribute (dynamic or not), that a function
 * names by its id and that the codebook no longer has.
 */
export type MissingReference = Readonly<{
  kind: 'nodeType' | 'edgeType' | 'attribute';
  id: string;
}>;

/**
 * Why a rule cannot compare a contextual attribute: what the tables of the
 * protocol schema say of its place, or, for `notInContext`, that the rules are
 * not about the node that it is a value of.
 */
export type ContextualRuleRefusal = ContextualAttributeRefusal | 'notInContext';

/**
 * How a rule set reads what its rules name by the owner's words: the uses of
 * functions, which only the owner knows, and the contextual attributes that are
 * in context where the rules are.
 */
export type FunctionRuleReading = Readonly<{
  /**
   * A use, as its pill names it, or undefined for one that the owner does
   * not declare.
   */
  label: (id: string) => string | undefined;
  /**
   * The same name in parts, with each node type and edge type that the
   * parameters name as a part of its own, so that a drawing can mark it.
   * Absent, the name is drawn as it is.
   */
  parts?: (id: string) => readonly FunctionUsePart[] | undefined;
  /**
   * The function that the use is a use of, which decides how its result can be
   * compared, or undefined for a use that the owner does not declare.
   */
  kind: (id: string) => FunctionKind | undefined;
  /**
   * Whether the use's result may come from an encrypted attribute, so that a
   * rule can only check whether it has an answer. Absent, no use does.
   */
  readsEncrypted?: (id: string) => boolean;
  /**
   * Which functions a rule can compare here, where the use is not one of them
   * because of what it reads (`ruleSiteAllowsFunction`), or undefined where it
   * is. Absent, a rule can compare every use.
   */
  refusedBy?: (id: string) => FunctionLimit | undefined;
  /**
   * What the use, or a use that its parameters read, names and the codebook no
   * longer has, or undefined where it has everything. Absent, nothing is
   * missing.
   */
  missing?: (id: string) => MissingReference | undefined;
  /**
   * Why a rule here cannot compare the contextual attribute that `name` names,
   * or undefined where it can. Absent, a rule can compare every one.
   */
  contextualRefusal?: (name: string) => ContextualRuleRefusal | undefined;
  /**
   * The node types that a node can have here, by the name of its contextual
   * attribute Node type, or undefined where that is not known, and it can have
   * any.
   */
  nodeTypesOf?: (name: string) => readonly string[] | undefined;
  /** The languages of the protocol, where they are known. */
  languages?: readonly LocaleTag[] | undefined;
}>;

export type DescribeRuleInput = Readonly<{
  /** A stored or in-progress rule. Any shape; nothing here trusts it. */
  rule: unknown;
  codebook: Readonly<Codebook>;
  /**
   * The whole codebook, where `codebook` has only the types that the rules may
   * be about: a rule about another type of it is reported for that, rather than
   * as a rule about a type that was deleted.
   */
  wholeCodebook?: Readonly<Codebook> | undefined;
  /**
   * What the rule set holding this rule may be about, when it is being read
   * inside one.
   *
   * The protocol schema accepts an ego, node or edge rule in a filter's shape
   * and then refuses some of them by WHERE the filter sits: an ego rule is
   * degenerate inside a stage's node/edge filter, so the schema rejects it
   * there and accepts it in skip logic. Which is which is a property of the
   * rule set, not of the rule, so the set has to say — and a set that says
   * nothing (a host printing a rule out of a validated protocol) constrains
   * nothing.
   */
  targets?: readonly RuleTargetType[];
  /**
   * The ids held by more than one rule in the set this rule sits in, from
   * `duplicateRuleIds`.
   *
   * The other thing only the SET can answer. The protocol schema refuses a
   * protocol whose objects repeat an id (`findDuplicateProtocolObjectIds`),
   * and no rule can tell
   * on its own that its id is a repeat. A caller that says nothing — a host
   * printing one rule out of a validated protocol, or the dialog judging the
   * draft it is about to save — reports no duplicate, which is right: a
   * validated protocol has none, and the dialog mints a fresh id rather than
   * committing a second copy of one.
   */
  duplicateIds?: ReadonlySet<string>;
  /**
   * The owner's uses of functions, for a rule set whose rules may compare a
   * function's result. Absent, a function rule is not offered.
   */
  functions?: FunctionRuleReading;
  /**
   * The reader's own formatter, for every word in the sentence and every
   * problem reported beside it.
   *
   * Optional because this module is the package's one public rule export and a
   * host reaches it outside a stage editor — the printable protocol summary
   * has a validated protocol and nothing else. Omitted, the rule reads
   * in English; the builder's own list, field and dialog thread the researcher's
   * formatter in, so what the field says and what the editor says agree.
   */
  intl?: IntlShape;
  /**
   * The protocol's languages, and the one an option label is read in.
   *
   * An operand picked from a categorical or ordinal attribute is named by its
   * option's label, which is written per language; it is read in `locale`,
   * falling back as the interview does. Omitted — a host holding only the
   * codebook — each label reads in the first language it is written in.
   */
  localization?: ProtocolLocalization;
  locale?: LocaleTag;
}>;

/**
 * Operator phrasing, in the two voices a rule sentence needs.
 *
 * An ego rule reads "Ego has Age that is greater than 30"; an alter rule reads
 * "Person where Age is greater than 30". Whole phrases either way — assembling
 * one from "that" plus the alter wording only composes in English, which is
 * why the two voices are two complete tables rather than one plus a prefix.
 *
 * Total over the schema's own operator set, so an operator added to
 * `AllOperators` arrives here as a typecheck failure rather than as a sentence
 * reading the token the protocol files it under.
 */
const ALTER_OPERATOR_TEXT = defineMessages({
  EXISTS: {
    id: 'protocolBuilder.ruleDescription.alterExists',
    defaultMessage: 'has an answer',
    description:
      'Phrase for the rule operator that matches an attribute that has an answer. Blank text and an empty list of options are not answers. Read inside a sentence about a network member (an alter), after the attribute name, with nothing after it: "Person where Age has an answer".',
  },
  NOT_EXISTS: {
    id: 'protocolBuilder.ruleDescription.alterNotExists',
    defaultMessage: 'has no answer',
    description:
      'Phrase for the rule operator that matches an attribute that has no answer. Blank text and an empty list of options are not answers. Read inside a sentence about a network member (an alter), after the attribute name, with nothing after it: "Person where Age has no answer".',
  },
  EXACTLY: {
    id: 'protocolBuilder.ruleDescription.alterExactly',
    defaultMessage: 'is exactly equal to',
    description:
      'Phrase for the rule operator that matches an attribute answered with exactly the value that follows. Read inside a sentence about a network member (an alter), between the attribute name and the value: "Person where Age is greater than 30".',
  },
  NOT: {
    id: 'protocolBuilder.ruleDescription.alterNot',
    defaultMessage: 'is not',
    description:
      'Phrase for the rule operator that matches an attribute answered with anything other than the value that follows. Read inside a sentence about a network member (an alter), between the attribute name and the value: "Person where Age is greater than 30".',
  },
  GREATER_THAN: {
    id: 'protocolBuilder.ruleDescription.alterGreaterThan',
    defaultMessage: 'is greater than',
    description:
      'Phrase for the rule operator that matches an attribute answered with a number above the value that follows. Read inside a sentence about a network member (an alter), between the attribute name and the value: "Person where Age is greater than 30".',
  },
  GREATER_THAN_OR_EQUAL: {
    id: 'protocolBuilder.ruleDescription.alterGreaterThanOrEqual',
    defaultMessage: 'is greater than or equal to',
    description:
      'Phrase for the rule operator that matches an attribute answered with a number above the value that follows, or equal to it. Read inside a sentence about a network member (an alter), between the attribute name and the value: "Person where Age is greater than 30".',
  },
  LESS_THAN: {
    id: 'protocolBuilder.ruleDescription.alterLessThan',
    defaultMessage: 'is less than',
    description:
      'Phrase for the rule operator that matches an attribute answered with a number below the value that follows. Read inside a sentence about a network member (an alter), between the attribute name and the value: "Person where Age is greater than 30".',
  },
  LESS_THAN_OR_EQUAL: {
    id: 'protocolBuilder.ruleDescription.alterLessThanOrEqual',
    defaultMessage: 'is less than or equal to',
    description:
      'Phrase for the rule operator that matches an attribute answered with a number below the value that follows, or equal to it. Read inside a sentence about a network member (an alter), between the attribute name and the value: "Person where Age is greater than 30".',
  },
  CONTAINS: {
    id: 'protocolBuilder.ruleDescription.alterContains',
    defaultMessage: 'contains',
    description:
      'Phrase for the rule operator that matches an attribute whose text answer matches the regular expression that follows. Read inside a sentence about a network member (an alter), between the attribute name and the value: "Person where Age is greater than 30".',
  },
  DOES_NOT_CONTAIN: {
    id: 'protocolBuilder.ruleDescription.alterDoesNotContain',
    defaultMessage: 'does not contain',
    description:
      'Phrase for the rule operator that matches an attribute whose text answer does not match the regular expression that follows. Read inside a sentence about a network member (an alter), between the attribute name and the value: "Person where Age is greater than 30".',
  },
  INCLUDES: {
    id: 'protocolBuilder.ruleDescription.alterIncludes',
    defaultMessage: 'includes',
    description:
      'Phrase for the rule operator that matches an attribute whose answer includes the options that follow. For an attribute that can be answered with several options, the answer must include every one of them, and the options are joined with the word for “and”; for an attribute that is answered with one option, it must be one of them, and the options are joined with the word for “or”. Read inside a sentence about a network member (an alter), between the attribute name and the value: "Person where Age is greater than 30".',
  },
  EXCLUDES: {
    id: 'protocolBuilder.ruleDescription.alterExcludes',
    defaultMessage: 'excludes',
    description:
      'Phrase for the rule operator that matches an attribute answered with none of the options that follow. Several options are joined with the word for “and”, as in “excludes Low and High”, which means that the answer includes neither of them. Read inside a sentence about a network member (an alter), between the attribute name and the value: "Person where Age is greater than 30".',
  },
  OPTIONS_GREATER_THAN: {
    id: 'protocolBuilder.ruleDescription.alterOptionsGreaterThan',
    defaultMessage: 'has selected options greater than',
    description:
      'Phrase for the rule operator that counts how many options a multiple-choice attribute was answered with and matches a count above the number that follows. Read inside a sentence about a network member (an alter), between the attribute name and the value: "Person where Age is greater than 30".',
  },
  OPTIONS_LESS_THAN: {
    id: 'protocolBuilder.ruleDescription.alterOptionsLessThan',
    defaultMessage: 'has selected options less than',
    description:
      'Phrase for the rule operator that counts how many options a multiple-choice attribute was answered with and matches a count below the number that follows. Read inside a sentence about a network member (an alter), between the attribute name and the value: "Person where Age is greater than 30".',
  },
  OPTIONS_EQUALS: {
    id: 'protocolBuilder.ruleDescription.alterOptionsEquals',
    defaultMessage: 'has selected options equal to',
    description:
      'Phrase for the rule operator that counts how many options a multiple-choice attribute was answered with and matches exactly the number that follows. Read inside a sentence about a network member (an alter), between the attribute name and the value: "Person where Age is greater than 30".',
  },
  OPTIONS_NOT_EQUALS: {
    id: 'protocolBuilder.ruleDescription.alterOptionsNotEquals',
    defaultMessage: 'has selected options not equal to',
    description:
      'Phrase for the rule operator that counts how many options a multiple-choice attribute was answered with and matches any count other than the number that follows. Read inside a sentence about a network member (an alter), between the attribute name and the value: "Person where Age is greater than 30".',
  },
}) satisfies Record<FilterOperator, MessageDescriptor>;

/** The same operators in the ego voice. See `ALTER_OPERATOR_TEXT`. */
const EGO_OPERATOR_TEXT = defineMessages({
  EXISTS: {
    id: 'protocolBuilder.ruleDescription.egoExists',
    defaultMessage: 'that has an answer',
    description:
      'Phrase for the rule operator that matches an attribute that has an answer. Blank text and an empty list of options are not answers. Read inside a sentence about the ego — the interview participant themselves — after the attribute name, with nothing after it: "Ego has Age that has an answer". The English phrase starts with “that” here, but the matching phrase in a sentence about a network member does not.',
  },
  NOT_EXISTS: {
    id: 'protocolBuilder.ruleDescription.egoNotExists',
    defaultMessage: 'that has no answer',
    description:
      'Phrase for the rule operator that matches an attribute that has no answer. Blank text and an empty list of options are not answers. Read inside a sentence about the ego — the interview participant themselves — after the attribute name, with nothing after it: "Ego has Age that has no answer". The English phrase starts with “that” here, but the matching phrase in a sentence about a network member does not.',
  },
  EXACTLY: {
    id: 'protocolBuilder.ruleDescription.egoExactly',
    defaultMessage: 'that is exactly equal to',
    description:
      'Phrase for the rule operator that matches an attribute answered with exactly the value that follows. Read inside a sentence about the ego — the interview participant themselves — between the attribute name and the value: "Ego has Age that is greater than 30". The English phrase starts with “that” here, but the matching phrase in a sentence about a network member does not.',
  },
  NOT: {
    id: 'protocolBuilder.ruleDescription.egoNot',
    defaultMessage: 'that is not',
    description:
      'Phrase for the rule operator that matches an attribute answered with anything other than the value that follows. Read inside a sentence about the ego — the interview participant themselves — between the attribute name and the value: "Ego has Age that is greater than 30". The English phrase starts with “that” here, but the matching phrase in a sentence about a network member does not.',
  },
  GREATER_THAN: {
    id: 'protocolBuilder.ruleDescription.egoGreaterThan',
    defaultMessage: 'that is greater than',
    description:
      'Phrase for the rule operator that matches an attribute answered with a number above the value that follows. Read inside a sentence about the ego — the interview participant themselves — between the attribute name and the value: "Ego has Age that is greater than 30". The English phrase starts with “that” here, but the matching phrase in a sentence about a network member does not.',
  },
  GREATER_THAN_OR_EQUAL: {
    id: 'protocolBuilder.ruleDescription.egoGreaterThanOrEqual',
    defaultMessage: 'that is greater than or equal to',
    description:
      'Phrase for the rule operator that matches an attribute answered with a number above the value that follows, or equal to it. Read inside a sentence about the ego — the interview participant themselves — between the attribute name and the value: "Ego has Age that is greater than 30". The English phrase starts with “that” here, but the matching phrase in a sentence about a network member does not.',
  },
  LESS_THAN: {
    id: 'protocolBuilder.ruleDescription.egoLessThan',
    defaultMessage: 'that is less than',
    description:
      'Phrase for the rule operator that matches an attribute answered with a number below the value that follows. Read inside a sentence about the ego — the interview participant themselves — between the attribute name and the value: "Ego has Age that is greater than 30". The English phrase starts with “that” here, but the matching phrase in a sentence about a network member does not.',
  },
  LESS_THAN_OR_EQUAL: {
    id: 'protocolBuilder.ruleDescription.egoLessThanOrEqual',
    defaultMessage: 'that is less than or equal to',
    description:
      'Phrase for the rule operator that matches an attribute answered with a number below the value that follows, or equal to it. Read inside a sentence about the ego — the interview participant themselves — between the attribute name and the value: "Ego has Age that is greater than 30". The English phrase starts with “that” here, but the matching phrase in a sentence about a network member does not.',
  },
  CONTAINS: {
    id: 'protocolBuilder.ruleDescription.egoContains',
    defaultMessage: 'that contains',
    description:
      'Phrase for the rule operator that matches an attribute whose text answer matches the regular expression that follows. Read inside a sentence about the ego — the interview participant themselves — between the attribute name and the value: "Ego has Age that is greater than 30". The English phrase starts with “that” here, but the matching phrase in a sentence about a network member does not.',
  },
  DOES_NOT_CONTAIN: {
    id: 'protocolBuilder.ruleDescription.egoDoesNotContain',
    defaultMessage: 'that does not contain',
    description:
      'Phrase for the rule operator that matches an attribute whose text answer does not match the regular expression that follows. Read inside a sentence about the ego — the interview participant themselves — between the attribute name and the value: "Ego has Age that is greater than 30". The English phrase starts with “that” here, but the matching phrase in a sentence about a network member does not.',
  },
  INCLUDES: {
    id: 'protocolBuilder.ruleDescription.egoIncludes',
    defaultMessage: 'that includes',
    description:
      'Phrase for the rule operator that matches an attribute whose answer includes the options that follow. For an attribute that can be answered with several options, the answer must include every one of them, and the options are joined with the word for “and”; for an attribute that is answered with one option, it must be one of them, and the options are joined with the word for “or”. Read inside a sentence about the ego — the interview participant themselves — between the attribute name and the value: "Ego has Age that is greater than 30". The English phrase starts with “that” here, but the matching phrase in a sentence about a network member does not.',
  },
  EXCLUDES: {
    id: 'protocolBuilder.ruleDescription.egoExcludes',
    defaultMessage: 'that excludes',
    description:
      'Phrase for the rule operator that matches an attribute answered with none of the options that follow. Several options are joined with the word for “and”, as in “excludes Low and High”, which means that the answer includes neither of them. Read inside a sentence about the ego — the interview participant themselves — between the attribute name and the value: "Ego has Age that is greater than 30". The English phrase starts with “that” here, but the matching phrase in a sentence about a network member does not.',
  },
  OPTIONS_GREATER_THAN: {
    id: 'protocolBuilder.ruleDescription.egoOptionsGreaterThan',
    defaultMessage: 'that has selected options greater than',
    description:
      'Phrase for the rule operator that counts how many options a multiple-choice attribute was answered with and matches a count above the number that follows. Read inside a sentence about the ego — the interview participant themselves — between the attribute name and the value: "Ego has Age that is greater than 30". The English phrase starts with “that” here, but the matching phrase in a sentence about a network member does not.',
  },
  OPTIONS_LESS_THAN: {
    id: 'protocolBuilder.ruleDescription.egoOptionsLessThan',
    defaultMessage: 'that has selected options less than',
    description:
      'Phrase for the rule operator that counts how many options a multiple-choice attribute was answered with and matches a count below the number that follows. Read inside a sentence about the ego — the interview participant themselves — between the attribute name and the value: "Ego has Age that is greater than 30". The English phrase starts with “that” here, but the matching phrase in a sentence about a network member does not.',
  },
  OPTIONS_EQUALS: {
    id: 'protocolBuilder.ruleDescription.egoOptionsEquals',
    defaultMessage: 'that has selected options equal to',
    description:
      'Phrase for the rule operator that counts how many options a multiple-choice attribute was answered with and matches exactly the number that follows. Read inside a sentence about the ego — the interview participant themselves — between the attribute name and the value: "Ego has Age that is greater than 30". The English phrase starts with “that” here, but the matching phrase in a sentence about a network member does not.',
  },
  OPTIONS_NOT_EQUALS: {
    id: 'protocolBuilder.ruleDescription.egoOptionsNotEquals',
    defaultMessage: 'that has selected options not equal to',
    description:
      'Phrase for the rule operator that counts how many options a multiple-choice attribute was answered with and matches any count other than the number that follows. Read inside a sentence about the ego — the interview participant themselves — between the attribute name and the value: "Ego has Age that is greater than 30". The English phrase starts with “that” here, but the matching phrase in a sentence about a network member does not.',
  },
}) satisfies Record<FilterOperator, MessageDescriptor>;

/**
 * How a presence operator reads when it is the whole predicate.
 *
 * Total over the schema's type-level set, which is the only set a rule with no
 * attribute may draw from — so a third one added there arrives as a typecheck
 * failure rather than as a sentence reading its own token.
 */
const PRESENCE_OPERATOR_TEXT = defineMessages({
  EXISTS: {
    id: 'protocolBuilder.ruleDescription.presenceExists',
    defaultMessage: 'exists',
    description:
      'The whole predicate of a rule that asks only whether any network member of a given type is present in the interview network: "Person exists". Follows the type name.',
  },
  NOT_EXISTS: {
    id: 'protocolBuilder.ruleDescription.presenceNotExists',
    defaultMessage: 'does not exist',
    description:
      'The whole predicate of a rule that asks whether no network member of a given type is present in the interview network: "Person does not exist". Follows the type name.',
  },
}) satisfies Record<PresenceOperator, MessageDescriptor>;

/** How a rule that compares the result of a function reads. */
export const functionRuleMessages = defineMessages({
  hasAnswer: {
    id: 'protocolBuilder.ruleDescription.functionHasAnswer',
    defaultMessage: 'has an answer',
    description:
      'Name of the comparison that a rule makes of a function’s result when it matches only if the function gives an answer, as in “Find attribute (name) has an answer”. A function is a calculation that Network Canvas provides, such as Find attribute or Number of edges.',
  },
  hasNoAnswer: {
    id: 'protocolBuilder.ruleDescription.functionHasNoAnswer',
    defaultMessage: 'has no answer',
    description:
      'Name of the comparison that a rule makes of a function’s result when it matches only if the function gives no answer, as in “Find attribute (name) has no answer”.',
  },
  unnamedFunction: {
    id: 'protocolBuilder.ruleDescription.unnamedFunction',
    defaultMessage: 'a function',
    description:
      'Stands for the function that a rule compares, where its name cannot be shown, such as in a summary of the wording or when its parameters were deleted, as in “a function is greater than 3”.',
  },
  comparison: {
    id: 'protocolBuilder.ruleDescription.functionComparison',
    defaultMessage: '{function} {comparison}',
    description:
      'Describes a rule that compares the result of a function, as the start of a sentence; the value that it compares with, if any, follows. function is the function with its parameters, such as “Initials (name)” or “Find attribute (name)”; comparison is how it is compared, such as “is greater than” or “has an answer”.',
  },
});

/**
 * How a function rule's comparison reads: whether the function gives an
 * answer is said as such, and any other comparison as the attribute rules
 * say it.
 */
export const functionOperatorText = (
  operator: FunctionRuleOperator,
  intl: IntlShape = englishIntl,
): string => {
  if (operator === 'EXISTS') {
    return intl.formatMessage(functionRuleMessages.hasAnswer);
  }
  if (operator === 'NOT_EXISTS') {
    return intl.formatMessage(functionRuleMessages.hasNoAnswer);
  }
  return operatorLabel(operator, intl);
};

/**
 * A rule that compares the result of one of the owner's uses of a function,
 * read back. Refused where the rule set reads no functions, and where the
 * owner no longer declares the use.
 */
const describeFunctionRule = (
  rule: RuleDraft,
  {
    functions,
    duplicateIds,
    intl,
  }: Readonly<{
    functions: DescribeRuleInput['functions'];
    duplicateIds: DescribeRuleInput['duplicateIds'];
    intl: IntlShape;
  }>,
): RuleDescription => {
  const problems: RuleProblem[] = [];
  const options = ruleDraftOptions(rule);
  const functionId =
    typeof options.function === 'string' && options.function !== ''
      ? options.function
      : undefined;
  const label =
    functionId === undefined ? undefined : functions?.label(functionId);
  const kind =
    functionId === undefined ? undefined : functions?.kind(functionId);
  if (functions === undefined) {
    problems.push({
      code: 'targetNotOffered',
      message: intl.formatMessage(problemMessages.functionNotOffered),
    });
  } else if (functionId !== undefined && label === undefined) {
    problems.push({
      code: 'missingFunction',
      message: intl.formatMessage(problemMessages.missingFunction),
    });
  } else {
    const limit =
      functionId === undefined ? undefined : functions.refusedBy?.(functionId);
    if (limit !== undefined) {
      problems.push({
        code: 'functionNotAllowed',
        message: intl.formatMessage(FUNCTION_NOT_ALLOWED_MESSAGES[limit]),
      });
    }
    const missing =
      functionId === undefined ? undefined : functions.missing?.(functionId);
    if (missing !== undefined) {
      problems.push(
        missing.kind === 'attribute'
          ? {
              code: 'missingAttribute',
              message: intl.formatMessage(problemMessages.missingAttribute),
            }
          : {
              code: 'missingEntityType',
              message: intl.formatMessage(
                missing.kind === 'nodeType'
                  ? problemMessages.missingNodeType
                  : problemMessages.missingEdgeType,
              ),
            },
      );
    }
  }
  const operatorId =
    typeof options.operator === 'string' && options.operator !== ''
      ? options.operator
      : undefined;
  // Rules are checked without the participant's passphrase, so a result
  // that may come from an encrypted attribute can only be checked for an
  // answer, as an encrypted attribute itself can.
  const readsEncrypted =
    functionId !== undefined &&
    functions?.readsEncrypted?.(functionId) === true;
  if (
    readsEncrypted &&
    operatorId !== undefined &&
    !isPresenceOperator(operatorId)
  ) {
    problems.push({
      code: 'encryptedAttribute',
      message: intl.formatMessage(problemMessages.encryptedFunction),
    });
  } else if (
    kind !== undefined &&
    operatorId !== undefined &&
    !(
      isFunctionRuleOperator(operatorId) &&
      operatorsForSubject({ function: kind }).has(operatorId)
    )
  ) {
    problems.push({
      code: 'invalidOperator',
      message: intl.formatMessage(problemMessages.invalidOperator),
    });
  }
  if (!isCompleteRule(rule)) {
    problems.push({
      code: 'incomplete',
      message: intl.formatMessage(problemMessages.incomplete),
    });
  }
  if (typeof rule.id !== 'string') {
    problems.push({
      code: 'missingId',
      message: intl.formatMessage(problemMessages.missingId),
    });
  } else if (duplicateIds?.has(rule.id) === true) {
    problems.push({
      code: 'duplicateId',
      message: intl.formatMessage(problemMessages.duplicateId),
    });
  }
  const comparison =
    operatorId === undefined
      ? ''
      : isFunctionRuleOperator(operatorId)
        ? functionOperatorText(operatorId, intl)
        : operatorId.toLowerCase();
  // A function that cannot be named is still said to be one, so that the
  // comparison does not read as a rule about its value alone.
  const shown =
    label ??
    (functionId === undefined
      ? undefined
      : intl.formatMessage(functionRuleMessages.unnamedFunction));
  const text =
    shown === undefined || comparison === ''
      ? (shown ?? '')
      : intl.formatMessage(functionRuleMessages.comparison, {
          function: shown,
          comparison,
        });
  const items =
    isFunctionRuleOperator(operatorId) && !operatorNeedsOperand(operatorId)
      ? []
      : operandItems(options.value, storedOperand, intl);
  const operand: RuleDescriptionOperand | undefined =
    items.length === 0
      ? undefined
      : Object.freeze({
          items: Object.freeze(items),
          listType: 'conjunction' as const,
        });
  const parts =
    functionId === undefined ? undefined : functions?.parts?.(functionId);
  return Object.freeze({
    target: undefined,
    entity: undefined,
    attribute: undefined,
    ...(shown !== undefined && {
      function: Object.freeze({
        label: shown,
        ...(parts !== undefined && { parts }),
        missing: label === undefined,
        comparison,
      }),
    }),
    operator: Object.freeze({ id: operatorId, text }),
    operand,
    columns: comparison !== '' && operand !== undefined,
    text: [text, operand === undefined ? '' : operandText(operand, intl)]
      .filter((part) => part !== '')
      .join(' '),
    problems: Object.freeze(problems),
  });
};

/** The contextual attribute that a rule names, or undefined for any other name. */
export const contextualAttributeNamed = (
  name: unknown,
):
  | Extract<ParsedDynamicValuePath, { kind: 'contextualAttribute' }>
  | undefined => {
  const parsed =
    typeof name === 'string' ? parseDynamicValueName(name) : undefined;
  return parsed?.kind === 'contextualAttribute' ? parsed : undefined;
};

/**
 * Why a rule cannot compare the contextual attribute that `name` names, or
 * undefined where it can. The one place whose rules compare no function, and so
 * have no reading, is the filter of a side panel that lists a data file.
 */
export const contextualRefusalOf = (
  name: string,
  { functions, targets }: Pick<DescribeRuleInput, 'functions' | 'targets'>,
): ContextualRuleRefusal | undefined =>
  functions === undefined
    ? targets === undefined
      ? undefined
      : 'notInDataFile'
    : functions.contextualRefusal?.(name);

/** What the values of a rule about a contextual attribute have to be among. */
type ContextualValues = Readonly<{
  /** Whether the protocol has such a node type, or such a language. */
  exists: (value: unknown) => boolean;
  /** Whether the node can be of that type. */
  possible: (value: unknown) => boolean;
}>;

const contextualValuesOf = (
  name: string,
  codebook: Readonly<Codebook>,
  functions: FunctionRuleReading | undefined,
  languages: readonly LocaleTag[] | undefined,
): ContextualValues | undefined => {
  const attribute = contextualAttributeNamed(name)?.attribute;
  if (attribute === 'nodeType') {
    const possible = functions?.nodeTypesOf?.(name);
    return {
      exists: (value) =>
        typeof value === 'string' && Object.hasOwn(codebook.node ?? {}, value),
      possible: (value) =>
        possible === undefined || possible.some((type) => type === value),
    };
  }
  if (attribute === 'interviewLanguage' && languages !== undefined) {
    return {
      exists: (value) => languages.some((language) => language === value),
      possible: () => true,
    };
  }
  return undefined;
};

/**
 * The values that a rule about a contextual attribute compares with and that
 * the protocol does not have: node types, or languages.
 */
export const missingContextualValues = (
  rule: RuleDraft,
  {
    codebook,
    functions,
    localization,
  }: Pick<DescribeRuleInput, 'codebook' | 'functions' | 'localization'>,
): (string | number)[] => {
  const { attribute, value } = ruleDraftOptions(rule);
  const known =
    typeof attribute !== 'string'
      ? undefined
      : contextualValuesOf(
          attribute,
          codebook,
          functions,
          functions?.languages ?? localization?.locales,
        );
  if (known === undefined) return [];
  return (Array.isArray(value) ? value : [value]).filter(
    (each): each is string | number =>
      (typeof each === 'number' || (typeof each === 'string' && each !== '')) &&
      !known.exists(each),
  );
};

/**
 * A rule that compares a contextual attribute, which its name says all of: it is
 * in no codebook, and names no node type.
 */
const describeContextualRule = (
  rule: RuleDraft,
  codebook: Readonly<Codebook>,
  {
    targets,
    duplicateIds,
    functions,
    localization,
    intl,
  }: Pick<
    DescribeRuleInput,
    'targets' | 'duplicateIds' | 'functions' | 'localization'
  > &
    Readonly<{ intl: IntlShape }>,
): RuleDescription => {
  const problems: RuleProblem[] = [];
  const report = (code: RuleProblemCode, message: MessageDescriptor) =>
    problems.push({ code, message: intl.formatMessage(message) });
  const options = ruleDraftOptions(rule);
  const name =
    typeof options.attribute === 'string' && options.attribute !== ''
      ? options.attribute
      : undefined;
  const parsed = contextualAttributeNamed(name);
  const definition =
    parsed === undefined
      ? undefined
      : contextualAttributeDefinition(parsed.attribute);
  const operandType =
    parsed === undefined ? undefined : contextualOperandType(parsed.attribute);
  const operatorId =
    typeof options.operator === 'string' && options.operator !== ''
      ? options.operator
      : undefined;

  const refusal =
    name === undefined || parsed === undefined
      ? undefined
      : contextualRefusalOf(name, { functions, targets });
  if (name !== undefined && parsed === undefined) {
    report('missingAttribute', problemMessages.unknownContextualAttribute);
  } else if (refusal !== undefined) {
    report('contextualNotAllowed', CONTEXTUAL_REFUSAL_MESSAGES[refusal]);
  }

  const operatorValid =
    parsed !== undefined &&
    contextualRuleOperators(parsed.attribute).some(
      (operator) => operator === operatorId,
    );
  if (parsed !== undefined && operatorId !== undefined && !operatorValid) {
    report('invalidOperator', problemMessages.invalidOperator);
  }
  const values = Array.isArray(options.value) ? options.value : [options.value];
  const known =
    name === undefined
      ? undefined
      : contextualValuesOf(
          name,
          codebook,
          functions,
          functions?.languages ?? localization?.locales,
        );
  if (parsed !== undefined && operatorValid && operatorId !== undefined) {
    const missing = missingContextualValues(rule, {
      codebook,
      functions,
      localization,
    });
    if (
      !isOperandValidForAttributeType(operatorId, operandType, options.value)
    ) {
      report('invalidOperand', problemMessages.invalidOperand);
    } else if (missing.length > 0) {
      if (parsed.attribute === 'nodeType') {
        report('missingEntityType', problemMessages.missingNodeType);
      } else {
        report('missingOption', problemMessages.missingLanguage);
      }
    } else if (
      known !== undefined &&
      values.some((value) => known.exists(value) && !known.possible(value))
    ) {
      report('missingEntityType', problemMessages.impossibleNodeType);
    }
    if (
      isFilterOperator(operatorId) &&
      operatorsWithRegExp.has(operatorId) &&
      typeof options.value === 'string' &&
      options.value !== '' &&
      !isCompilablePattern(options.value)
    ) {
      report('invalidPattern', problemMessages.invalidPattern);
    }
    if (definition?.type === 'datetime' && name !== undefined) {
      const [dateProblem] = operandDateProblems(
        { [name]: { name, type: 'datetime', dynamic: true } },
        name,
        operatorId,
        options.value,
      );
      if (dateProblem !== undefined) {
        problems.push({
          code: 'unusableDate',
          message: unusableDateMessage(dateProblem, intl),
        });
      }
    }
  }
  if (!isCompleteRule(rule)) report('incomplete', problemMessages.incomplete);
  if (typeof rule.id !== 'string') {
    report('missingId', problemMessages.missingId);
  } else if (duplicateIds?.has(rule.id) === true) {
    report('duplicateId', problemMessages.duplicateId);
  }

  const attribute: RuleDescriptionAttribute | undefined =
    name === undefined
      ? undefined
      : Object.freeze({
          id: name,
          label:
            parsed === undefined
              ? name
              : contextualAttributeLabel(intl, parsed),
          type: definition?.type,
          contextual: true,
          missing: parsed === undefined,
        });
  const entity: RuleDescriptionEntity | undefined =
    definition === undefined
      ? undefined
      : definition.about === 'interview'
        ? {
            kind: 'interview',
            label: intl.formatMessage(generalMessages.interviewLabel),
            missing: false,
          }
        : {
            kind: 'anyNode',
            label: intl.formatMessage(generalMessages.anyNodeLabel),
            missing: false,
          };
  const readValue = (item: string | number): RuleDescriptionOperandItem => {
    if (typeof item !== 'string' || known?.exists(item) !== true) {
      return storedOperand(item);
    }
    return parsed?.attribute === 'nodeType'
      ? {
          value: codebookLabel(codebook.node?.[item]?.name, item),
          authoredLabel: false,
          nodeType: item,
        }
      : { value: languageAutonym(item), authoredLabel: false };
  };
  const items = isPresenceOperator(operatorId)
    ? []
    : operandItems(options.value, readValue, intl);
  const operand: RuleDescriptionOperand | undefined =
    items.length === 0
      ? undefined
      : Object.freeze({
          items: Object.freeze(items),
          listType: operandListType(operatorId, operandType),
        });
  const operator: RuleDescriptionOperator = Object.freeze({
    id: operatorId,
    text: operatorText(
      operatorId,
      { isEgo: false, isPresenceRule: false },
      intl,
    ),
  });
  return Object.freeze({
    target: entity?.kind === 'interview' ? 'interview' : undefined,
    entity,
    attribute,
    operator,
    operand,
    columns: attribute !== undefined,
    text: sentence(
      { entity, attribute, operator, operand, isEgo: false },
      intl,
    ),
    problems: Object.freeze(problems),
  });
};

const generalMessages = defineMessages({
  anyNodeLabel: {
    id: 'protocolBuilder.ruleDescription.anyNodeLabel',
    defaultMessage: 'Node',
    description:
      'What a rule is said to be about when it compares a contextual attribute of a node, which is a value that Network Canvas supplies, such as Node number. The rule is about a node of any node type. Reads as the subject of the rule sentence: “Node where Node number is greater than 3”. A node is one entity in the network, which may not be a person.',
  },
  egoLabel: {
    id: 'protocolBuilder.ruleDescription.egoLabel',
    defaultMessage: 'Ego',
    description:
      'What a rule about the interview participant themselves (the ego, as opposed to the alters they name) is said to be about. Reads as the subject of the rule sentence: "Ego has Age". Ego is the term of social network analysis for the person being interviewed.',
  },
  interviewLabel: {
    id: 'protocolBuilder.ruleDescription.interviewLabel',
    defaultMessage: 'Interview',
    description:
      'What a rule about the interview itself is said to be about: it compares one of the attributes that belong to the interview rather than to a node, an edge or the participant. Reads as the subject of the rule sentence: "Interview where Household size is greater than 3".',
  },
  unreadableOperand: {
    id: 'protocolBuilder.ruleDescription.unreadableOperand',
    defaultMessage: '(a value this editor cannot read)',
    description:
      'Stands in for the value a rule compares against when the protocol holds something there that cannot be written out at all. Shown in place of the value inside the rule sentence, so the researcher can see which rule to repair.',
  },
});

/**
 * A stored value that is not a string or a number, written out as it stands.
 *
 * Never thrown from and never empty: this is the last thing between a stored
 * operand and a sentence that does not mention it.
 */
const operandLiteral = (item: unknown, intl: IntlShape): string => {
  if (typeof item === 'boolean') return booleanValueText(intl, item);
  const unreadable = () =>
    intl.formatMessage(generalMessages.unreadableOperand);
  try {
    return JSON.stringify(item) ?? unreadable();
  } catch {
    return unreadable();
  }
};

/**
 * The operands a rule compares, each ready to be read out.
 *
 * Two things this deliberately does NOT do. It does not drop a value it cannot
 * recognise — a rule comparing against `[true]` or `[null]` reads as one that
 * compares against nothing at all if it does, which is the one rule the
 * researcher most needs to see. And it substitutes an option's LABEL only for
 * a value that is genuinely one of the shapes an option has: the boolean
 * `true` was previously stringified first and then looked up, so a rule that
 * can never match the option `"true"` was printed under that option's own
 * label.
 *
 * `undefined` is the exception, and is absence rather than a value: an operand
 * that was never entered has nothing to read, and is reported as unfinished.
 */
const operandItems = (
  value: unknown,
  read: (item: string | number) => RuleDescriptionOperandItem,
  intl: IntlShape,
): RuleDescriptionOperandItem[] => {
  const items = Array.isArray(value) ? value : [value];
  return items.flatMap<RuleDescriptionOperandItem>((item) => {
    if (typeof item === 'string' || typeof item === 'number') {
      return [read(item)];
    }
    if (item === undefined) return [];
    return [{ value: operandLiteral(item, intl), authoredLabel: false }];
  });
};

/** An operand that is shown exactly as it is stored. */
const storedOperand = (item: string | number): RuleDescriptionOperandItem => ({
  value: item,
  authoredLabel: false,
});

/**
 * Reads a stored rule back as a sentence.
 *
 * Everything it needs is in the arguments: the rule as stored and the codebook
 * its ids point into. A host with a validated protocol has both, and needs
 * nothing of the builder to print a rule.
 */
export function describeRule({
  rule,
  codebook: reachableCodebook,
  wholeCodebook,
  targets,
  duplicateIds,
  intl = englishIntl,
  localization,
  locale,
  functions,
}: DescribeRuleInput): RuleDescription {
  const problems: RuleProblem[] = [];
  const say = (message: MessageDescriptor, values?: Record<string, string>) =>
    intl.formatMessage(message, values);

  if (!isRuleDraft(rule)) {
    return Object.freeze({
      target: undefined,
      entity: undefined,
      attribute: undefined,
      operator: Object.freeze({ id: undefined, text: '' }),
      operand: undefined,
      columns: false,
      text: '',
      problems: Object.freeze([
        {
          code: 'unknownTarget' as const,
          message: say(problemMessages.unknownTarget),
        },
      ]),
    });
  }

  if (rule.type === 'function') {
    return describeFunctionRule(rule, { functions, duplicateIds, intl });
  }
  if (rule.type === 'contextual') {
    return describeContextualRule(rule, wholeCodebook ?? reachableCodebook, {
      targets,
      duplicateIds,
      functions,
      localization,
      intl,
    });
  }

  const options = ruleDraftOptions(rule);
  const target = isRuleTargetType(rule.type) ? rule.type : undefined;
  if (target === undefined) {
    problems.push({
      code: 'unknownTarget',
      message: say(problemMessages.unknownTarget),
    });
  }

  // A rule that is about something this rule set is not allowed to ask about.
  // The editor does not offer the target here, so the rule was authored
  // elsewhere — and the protocol schema refuses it at the very end, naming a
  // position in an array rather than the row the researcher can act on.
  if (
    target !== undefined &&
    targets !== undefined &&
    !targets.includes(target)
  ) {
    problems.push({
      code: 'targetNotOffered',
      message: say(TARGET_NOT_OFFERED_MESSAGES[target]),
    });
  }

  const entityTypeId =
    typeof options.type === 'string' && options.type !== ''
      ? options.type
      : undefined;
  const attributeId =
    typeof options.attribute === 'string' && options.attribute !== ''
      ? options.attribute
      : undefined;
  const hasAttributeKey = Object.hasOwn(options, 'attribute');

  const outOfReach =
    (target === 'node' || target === 'edge') &&
    entityTypeId !== undefined &&
    !hasEntityType(reachableCodebook, target, entityTypeId) &&
    hasEntityType(wholeCodebook, target, entityTypeId);
  if (outOfReach) {
    problems.push({
      code: 'missingEntityType',
      message: say(
        target === 'node'
          ? problemMessages.nodeTypeOutOfReach
          : problemMessages.edgeTypeOutOfReach,
      ),
    });
  }
  const codebook =
    outOfReach && wholeCodebook !== undefined
      ? wholeCodebook
      : reachableCodebook;

  const entity = describeEntity(codebook, target, entityTypeId, intl);
  if (entity?.missing === true) {
    problems.push({
      code: 'missingEntityType',
      message: say(
        entity.kind === 'node'
          ? problemMessages.missingNodeType
          : entity.kind === 'edge'
            ? problemMessages.missingEdgeType
            : problemMessages.missingEgo,
      ),
    });
  }

  const variables =
    target === undefined ? {} : ruleVariables(codebook, target, entityTypeId);
  const definition = ruleVariable(variables, attributeId);
  // A node rule may name a layout of the codebook, which every node type
  // shares, in place of a variable of its node type.
  const layout = ruleLayout(codebook, target, entityTypeId, attributeId);
  const attributeType =
    layout === undefined ? ruleVariableType(variables, attributeId) : 'layout';

  const attribute: RuleDescriptionAttribute | undefined =
    attributeId === undefined
      ? undefined
      : Object.freeze({
          id: attributeId,
          label: codebookLabel(definition?.name ?? layout?.name, attributeId),
          type: attributeType,
          ...(isDynamicRuleVariable(definition) && { dynamic: true }),
          missing: definition === undefined && layout === undefined,
        });

  if (attribute?.missing === true) {
    problems.push({
      code: 'missingAttribute',
      message: say(problemMessages.missingAttribute),
    });
  }

  const operatorId =
    typeof options.operator === 'string' && options.operator !== ''
      ? options.operator
      : undefined;

  // Rules are checked without the participant's passphrase, wherever they are,
  // so only whether an encrypted attribute was answered can be asked. The
  // protocol schema refuses any other comparison of one (`validateRules`).
  if (
    definition?.encrypted === true &&
    operatorId !== undefined &&
    !isPresenceOperator(operatorId)
  ) {
    problems.push({
      code: 'encryptedAttribute',
      message: say(
        isDynamicRuleVariable(definition)
          ? problemMessages.encryptedDynamicAttribute
          : problemMessages.encryptedAttribute,
      ),
    });
  }
  const isEgo = target === 'ego';
  // A presence rule's operator is the whole predicate ("Person exists"), so it
  // reads differently from the same operator inside an attribute rule.
  const isPresenceRule = !isEgo && target !== 'interview' && !hasAttributeKey;
  // A rule that asks only whether a node has been placed in a layout is said
  // whole by its subject ("Person placed in the Home layout"), so it has no
  // comparison to read after it.
  const placementRule = isLayoutPlacementRule({
    isEgo,
    // As `sentence` and `RulePreview` read it: an entity with no name to show
    // is read as no entity.
    hasEntity: entity !== undefined && entity.label !== '',
    attributeType,
    operatorId,
  });
  const operator: RuleDescriptionOperator = Object.freeze({
    id: operatorId,
    text: placementRule
      ? ''
      : operatorText(operatorId, { isEgo, isPresenceRule }, intl),
  });

  // An operand that names an option of the attribute is read as the label
  // that the researcher wrote for it, in the reader's language. The value of
  // an option that the attribute no longer has, or of one with no words in
  // that language, is not a label: it is shown as it is stored. (The editor's
  // own option list, `ruleVariableChoices`, names an unlabelled option by its
  // value, which is why this reads the codebook's options itself.)
  const authoredOptions =
    definition?.type === 'categorical' || definition?.type === 'ordinal'
      ? definition.options
      : [];
  const readOption = (item: string | number): RuleDescriptionOperandItem => {
    const option = authoredOptions.find(({ value }) => value === item);
    const label =
      option === undefined
        ? ''
        : resolveTranslation(option.label, localization, locale).text;
    return label === ''
      ? storedOperand(item)
      : { value: label, authoredLabel: true };
  };

  // A presence rule and an attribute-existence rule both compare nothing, so
  // whatever a legacy protocol left at `value` is not part of the sentence.
  const isExistenceOperator = isPresenceOperator(operatorId);
  // The option COUNT operators compare how many options are selected, not
  // which, so their operand is a number and never an option label.
  const countsOptions =
    isFilterOperator(operatorId) && operatorsWithOptionCount.has(operatorId);
  const matchesPattern =
    isFilterOperator(operatorId) && operatorsWithRegExp.has(operatorId);
  const rawItems = isExistenceOperator
    ? []
    : operandItems(
        options.value,
        countsOptions || matchesPattern ? storedOperand : readOption,
        intl,
      );
  const operand: RuleDescriptionOperand | undefined =
    rawItems.length === 0
      ? undefined
      : Object.freeze({
          items: Object.freeze(rawItems),
          listType: operandListType(operatorId, attributeType),
        });

  // An operator the schema does not accept for this attribute's type. It
  // arrives from OUTSIDE the editor — a collaborator retyping the variable
  // under a rule that was correct when it was written — so it is reported
  // beside the deleted-reference problems rather than left for the refusal
  // that only comes when the whole stage is saved.
  if (
    attribute !== undefined &&
    !attribute.missing &&
    operatorId !== undefined &&
    !isOperatorValidForAttributeType(operatorId, attributeType)
  ) {
    problems.push({
      code: 'invalidOperator',
      message: say(problemMessages.invalidOperator),
    });
  }

  // The same question, asked of a rule that names no attribute at all. Its
  // operator IS the whole predicate, so the only ones the schema allows are
  // the two that ask whether the type is there — anything else is a
  // comparison against nothing, and the row is where the researcher has to see
  // it. Asked only once the target is readable: which operators are legal
  // depends on what the rule is about, and a rule that does not say is already
  // reported for that.
  if (
    isPresenceRule &&
    target !== undefined &&
    operatorId !== undefined &&
    !isPresenceOperator(operatorId)
  ) {
    problems.push({
      code: 'invalidOperator',
      message: say(problemMessages.invalidPresenceOperator),
    });
  }

  // The same retype seen from the other side. An operator can outlive a change
  // of attribute type where the operand it was entered for cannot — `EXACTLY`
  // is legal for a number and for a multi-select alike, but one answers with a
  // number and the other with the list of options that were selected — and the
  // protocol schema accepts either shape at `value` whatever the attribute is,
  // so nothing downstream of the builder can catch it.
  if (
    attribute !== undefined &&
    !attribute.missing &&
    operatorId !== undefined &&
    !isOperandValidForAttributeType(operatorId, attributeType, options.value)
  ) {
    problems.push({
      code: 'invalidOperand',
      message: say(problemMessages.invalidOperand),
    });
  }

  // A `contains` operand is a regular expression, and one that will not
  // compile is a rule that does not ask what it says: the interview swallows
  // the compile error on purpose, so that one malformed pattern cannot break
  // navigation, and then silently matches nothing — or, for "does not
  // contain", everything — for every participant. Nothing downstream of the
  // builder can report it, because a pattern that will not compile is still a
  // string, which is all the protocol schema asks of one.
  if (
    matchesPattern &&
    typeof options.value === 'string' &&
    options.value !== '' &&
    !isCompilablePattern(options.value)
  ) {
    problems.push({
      code: 'invalidPattern',
      message: say(problemMessages.invalidPattern),
    });
  }

  // The same codebook drift again, one step finer. The attribute is still
  // there and still option-bearing, and the operand is still an option value —
  // it is just no longer one this attribute offers, because a collaborator
  // renamed or deleted that option. The rule reads perfectly and can never
  // match, so nothing but this reports it.
  //
  // Reported in two voices, because the operand can fail in two ways: it names
  // an option this attribute does not have, or it is not the kind of value an
  // option can be at all. The second is not a subset of the first — a boolean
  // left behind by the v8 migration compares against a string option — and
  // saying so in the same sentence would send the researcher looking for an
  // option that never existed.
  const optionProblems =
    attribute !== undefined && !attribute.missing && operatorId !== undefined
      ? operandOptionProblems(variables, attributeId, operatorId, options.value)
      : [];
  if (optionProblems.some((problem) => problem.kind === 'unknownOption')) {
    problems.push({
      code: 'missingOption',
      message: say(problemMessages.missingOption),
    });
  }
  const unusable = optionProblems.find(
    (problem) => problem.kind === 'unusableValue',
  );
  if (unusable !== undefined) {
    problems.push({
      code: 'unusableOption',
      message: say(problemMessages.unusableOption, {
        describedAs: intl.formatMessage(unusable.describedAs),
      }),
    });
  }

  // The same codebook drift once more, for the other attribute whose answers
  // are a known set rather than anything of the right type: a datetime
  // attribute records dates at one resolution and between two bounds, and a
  // rule written before either was changed compares against a date no
  // participant can now record.
  const [dateProblem] =
    attribute !== undefined && !attribute.missing && operatorId !== undefined
      ? operandDateProblems(variables, attributeId, operatorId, options.value)
      : [];
  if (dateProblem !== undefined) {
    problems.push({
      code: 'unusableDate',
      message: unusableDateMessage(dateProblem, intl),
    });
  }

  // And once more for the third attribute whose answers are a known set: the
  // NUMBER of options a categorical attribute can have selected runs from none
  // of them to all of them, and a scalar attribute records a reading on a
  // normalised 0-1 scale. A count past the end of an option list — left there
  // by a collaborator deleting an option — is a comparison no answer can
  // satisfy, and nothing but this reports it.
  const [numberProblem] =
    attribute !== undefined && !attribute.missing && operatorId !== undefined
      ? operandNumberProblems(variables, attributeId, operatorId, options.value)
      : [];
  if (numberProblem !== undefined) {
    problems.push({
      code: 'unusableNumber',
      message: unusableNumberMessage(numberProblem, intl),
    });
  }

  if (!isCompleteRule(rule)) {
    problems.push({
      code: 'incomplete',
      message: say(problemMessages.incomplete),
    });
  }

  // The one part of a rule no control asks for. Both branches of
  // `filterRuleSchema` require `id: z.string()`, so a rule that has none — or
  // holds something that is not a string — is refused when the STAGE is saved,
  // by an issue naming a position in an array rather than the row the
  // researcher can act on. The editor mints one for every rule it commits, so
  // this arrives from a protocol authored elsewhere; reported last because it
  // is the only problem here the researcher repairs simply by opening the rule
  // and finishing it again.
  if (typeof rule.id !== 'string') {
    problems.push({
      code: 'missingId',
      message: say(problemMessages.missingId),
    });
  } else if (duplicateIds?.has(rule.id) === true) {
    // The same id, twice in one set. `findDuplicateProtocolObjectIds` refuses
    // the protocol
    // for it, and the rule ITSELF looks perfect — so this is the one problem
    // that cannot be found without the rules beside it, and the one the
    // researcher has no other way of seeing. Reported on BOTH rows, because
    // neither is the wrong one: repairing either repairs the set, and the
    // editor mints a fresh id for whichever is opened and saved.
    problems.push({
      code: 'duplicateId',
      message: say(problemMessages.duplicateId),
    });
  }

  const columns = attribute !== undefined && !placementRule;

  return Object.freeze({
    target,
    entity,
    attribute,
    operator,
    operand,
    columns,
    text: sentence({ entity, attribute, operator, operand, isEgo }, intl),
    problems: Object.freeze(problems),
  });
}

function describeEntity(
  codebook: Readonly<Codebook>,
  target: RuleTargetType | undefined,
  entityTypeId: string | undefined,
  intl: IntlShape,
): RuleDescriptionEntity | undefined {
  if (target === undefined) return undefined;

  if (target === 'ego') {
    return Object.freeze({
      kind: 'ego' as const,
      label: intl.formatMessage(generalMessages.egoLabel),
      missing: codebook.ego === undefined,
    });
  }

  // Every protocol has an interview, so only its attribute can be missing.
  if (target === 'interview') {
    return Object.freeze({
      kind: 'interview' as const,
      label: intl.formatMessage(generalMessages.interviewLabel),
      missing: false,
    });
  }

  const definition =
    entityTypeId === undefined ? undefined : codebook[target]?.[entityTypeId];
  return Object.freeze({
    kind: target,
    typeId: entityTypeId,
    label: codebookLabel(definition?.name, entityTypeId ?? ''),
    missing: definition === undefined,
  });
}

function operatorText(
  operatorId: string | undefined,
  context: Readonly<{ isEgo: boolean; isPresenceRule: boolean }>,
  intl: IntlShape,
): string {
  if (operatorId === undefined) return '';
  if (context.isPresenceRule) {
    // A presence rule holding an operator the schema does not allow one is
    // read as its own token, for the same reason as below: a rule nobody can
    // read is a rule nobody can fix.
    return isPresenceOperator(operatorId)
      ? intl.formatMessage(PRESENCE_OPERATOR_TEXT[operatorId])
      : operatorId.toLowerCase();
  }
  // An operator the schema itself does not have is read as its own token: a
  // hand-edited protocol can hold one, and printing it is what lets the
  // researcher see which rule to fix.
  if (!isFilterOperator(operatorId)) return operatorId.toLowerCase();
  return intl.formatMessage(
    context.isEgo
      ? EGO_OPERATOR_TEXT[operatorId]
      : ALTER_OPERATOR_TEXT[operatorId],
  );
}

/**
 * The rule as one plain sentence.
 *
 * Three parts, and only three, because that is what a rule IS on screen: the
 * subject the rule is about, the comparison it makes, and the value it
 * compares against. `RulePreview` lays those same three out as three columns
 * in the printable summary, and each of them holds markup there — a node
 * glyph, an attribute pill, a Markdown-rendered operand — so they cannot be
 * one string in the preview and would drift from it if they were one here.
 *
 * Inside each part nothing is glued together. The subject names the entity and
 * the attribute inside one message, so a translator moves the connecting word
 * ("where", "has") rather than having it concatenated on; and the comparison
 * is a whole operator phrase, including for a rule that asks only whether the
 * attribute has an answer: "Person where Age has an answer".
 */
function sentence(
  parts: Readonly<{
    entity: RuleDescriptionEntity | undefined;
    attribute: RuleDescriptionAttribute | undefined;
    operator: RuleDescriptionOperator;
    operand: RuleDescriptionOperand | undefined;
    isEgo: boolean;
  }>,
  intl: IntlShape,
): string {
  const entity = parts.entity?.label ?? '';
  const attribute = parts.attribute?.label;
  // A message isolates the names that it is given; a type's name that is
  // the whole subject is joined to the comparison here, so it is isolated
  // here. The ego and the interview are the interface's own words.
  const subject =
    attribute === undefined
      ? parts.entity?.kind === 'node' || parts.entity?.kind === 'edge'
        ? isolateValue(intl, entity)
        : entity
      : intl.formatMessage(
          ruleSubjectMessage({
            isEgo: parts.isEgo,
            hasEntity: entity !== '',
            attributeType: parts.attribute?.type,
            operatorId: parts.operator.id,
          }),
          entity === '' ? { attribute } : { entity, attribute },
        );

  const sentenceParts = [
    subject,
    parts.operator.text,
    parts.operand === undefined ? '' : operandText(parts.operand, intl),
  ];
  return sentenceParts.filter((part) => part !== '').join(' ');
}

/**
 * A rule's operands, as its sentence ends with them: joined in the reader's
 * own list grammar with the word that the comparison asks for, as the preview
 * draws them beside the comparison. The operands themselves are stored values
 * and option labels, not copy, so `formatList` isolates each one from the
 * words around it.
 */
const operandText = (
  operand: RuleDescriptionOperand,
  intl: IntlShape,
): string =>
  intl.formatList(operandReadings(operand), { type: operand.listType });

/**
 * Everything that can be wrong with a rule, in the words the ROW says it.
 *
 * Addressed to a researcher looking at a list of rules, so every one of them
 * ends by naming the two things they can do about it from there. The dialog
 * says the same faults differently, because a researcher inside it is already
 * standing in front of the control that holds the fault.
 */
const problemMessages = defineMessages({
  functionNotOffered: {
    id: 'protocolBuilder.ruleDescription.problemFunctionNotOffered',
    defaultMessage:
      'This rule compares the result of a function, but the rules in this rule set cannot compare the result of a function. Delete the rule.',
    description:
      'Shown as an error under a list of rules when the rule compares the result of a function (a calculation that Network Canvas provides, such as Number of edges) in a set of rules that cannot compare one: the filter of a side panel that lists the people in a data file.',
  },
  missingFunction: {
    id: 'protocolBuilder.ruleDescription.problemMissingFunction',
    defaultMessage:
      'This rule compares the result of a function whose parameters are no longer in the protocol. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the rule compares the result of a function (a calculation that Network Canvas provides, such as Number of edges) whose parameters have been deleted.',
  },
  unknownContextualAttribute: {
    id: 'protocolBuilder.ruleDescription.problemUnknownContextualAttribute',
    defaultMessage:
      'This rule compares a value that Network Canvas does not have. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the rule should compare a contextual attribute (a value that Network Canvas supplies, such as Today’s date) but does not name one.',
  },
  impossibleNodeType: {
    id: 'protocolBuilder.ruleDescription.problemImpossibleNodeType',
    defaultMessage:
      'This rule compares the node type with a node type that the node cannot have. Edit or delete the rule.',
    description:
      'Shown as an error under the rules of a case of conditional text when the rule checks whether a node is of a certain node type, but the stage never shows a node of that type there. A node type is a kind of network member that the study records, such as a person or a place.',
  },
  missingLanguage: {
    id: 'protocolBuilder.ruleDescription.problemMissingLanguage',
    defaultMessage:
      'This rule compares the interview language with a language that the protocol does not have. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the rule checks the language that the interview is shown in, and names a language that has been removed from the languages of the protocol.',
  },
  unknownTarget: {
    id: 'protocolBuilder.ruleDescription.problemUnknownTarget',
    defaultMessage:
      'This rule does not say what it is about. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the rule never recorded what it is about: a node, an edge, the ego (the person being interviewed), the interview, or the result of a function.',
  },
  missingNodeType: {
    id: 'protocolBuilder.ruleDescription.problemMissingNodeType',
    defaultMessage:
      'This rule refers to a node type that is no longer in the codebook. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the node type the rule names has been deleted. The codebook is the protocol’s definition of the node types, edge types and attributes a study records.',
  },
  missingEdgeType: {
    id: 'protocolBuilder.ruleDescription.problemMissingEdgeType',
    defaultMessage:
      'This rule refers to an edge type that is no longer in the codebook. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the edge type the rule names has been deleted. An edge is a relationship between two network members; the codebook is the protocol’s definition of the types and attributes a study records.',
  },
  nodeTypeOutOfReach: {
    id: 'protocolBuilder.ruleDescription.problemNodeTypeOutOfReach',
    defaultMessage:
      'This rule refers to a node type that these rules are not checked against. Edit or delete the rule.',
    description:
      'Shown as an error under the rules of a case when a rule names a node type other than the type of the node that the rules of the case are checked against. A node type is a kind of network member that the study records, such as a person or a place.',
  },
  edgeTypeOutOfReach: {
    id: 'protocolBuilder.ruleDescription.problemEdgeTypeOutOfReach',
    defaultMessage:
      'This rule refers to an edge type that these rules are not checked against. Edit or delete the rule.',
    description:
      'Shown as an error under the rules of a case when a rule names an edge type other than the type of the edge that the rules of the case are checked against. An edge type is a kind of relationship between two network members, such as a friendship.',
  },
  missingEgo: {
    id: 'protocolBuilder.ruleDescription.problemMissingEgo',
    defaultMessage:
      'This rule refers to the ego, but this protocol no longer defines any ego attributes. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the rule is about the interview participant themselves (the ego) and the protocol records nothing about them any more.',
  },
  missingAttribute: {
    id: 'protocolBuilder.ruleDescription.problemMissingAttribute',
    defaultMessage:
      'This rule refers to an attribute that is no longer in the codebook. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the attribute the rule asks about has been deleted. An attribute is one variable a study records about a node, an edge or the ego.',
  },
  encryptedAttribute: {
    id: 'protocolBuilder.ruleDescription.problemEncryptedAttribute',
    defaultMessage:
      'This rule compares the answers to an encrypted attribute. Rules are checked without the participant’s passphrase, so they can only check whether an encrypted attribute is answered. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the rule compares the answers to an encrypted attribute, for example "is exactly" or "contains". An encrypted attribute’s answers can only be read with the passphrase the participant chose, and rules are checked without it, so the only rules allowed on one are those that check whether it was answered at all.',
  },
  encryptedDynamicAttribute: {
    id: 'protocolBuilder.ruleDescription.problemEncryptedDynamicAttribute',
    defaultMessage:
      'This rule compares a dynamic attribute that reads an encrypted attribute. Rules are checked without the participant’s passphrase, so they can only check whether the dynamic attribute has an answer. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the rule compares a dynamic attribute whose value comes from an encrypted attribute, and the comparison is one such as “is exactly” or “contains”. A dynamic attribute is a value that is worked out during the interview from other values. The answers to an encrypted attribute can be read only with the passphrase that the participant chose. Rules are checked without it, so the only rules allowed on such a dynamic attribute are those that check whether it has an answer.',
  },
  encryptedFunction: {
    id: 'protocolBuilder.ruleDescription.encryptedFunction',
    defaultMessage:
      'This rule compares the result of a function that reads an encrypted attribute. Rules are checked without the participant’s passphrase, so they can only check whether the function has an answer. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the rule compares the result of a function (such as Find attribute or Initials) whose result may come from an encrypted attribute, and the comparison is one such as “is exactly” or “contains”. The answers to an encrypted attribute can be read only with the passphrase that the participant chose. Rules are checked without it, so the only rules allowed on such a function are those that check whether it has an answer.',
  },
  invalidOperator: {
    id: 'protocolBuilder.ruleDescription.problemInvalidOperator',
    defaultMessage:
      'This rule uses an operator that is not valid for its attribute type. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the comparison the rule makes is not one the protocol allows for that kind of attribute — usually because someone changed the attribute after the rule was written.',
  },
  invalidPresenceOperator: {
    id: 'protocolBuilder.ruleDescription.problemInvalidPresenceOperator',
    defaultMessage:
      'This rule asks whether an entity type is present, but uses an operator that cannot ask that. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when a rule about whether any node or edge of a type exists at all uses a comparison that cannot answer that question.',
  },
  invalidOperand: {
    id: 'protocolBuilder.ruleDescription.problemInvalidOperand',
    defaultMessage:
      'This rule compares its attribute against a value of the wrong kind for the attribute’s type. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the stored comparison value is of a kind the attribute is never answered with, so the interview could never match it.',
  },
  invalidPattern: {
    id: 'protocolBuilder.ruleDescription.problemInvalidPattern',
    defaultMessage:
      'This rule compares its attribute against a pattern that is not a valid regular expression, so the interview cannot apply the rule. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the rule’s comparison value is meant to be a regular expression and will not compile. "The interview" is the session a participant takes.',
  },
  missingOption: {
    id: 'protocolBuilder.ruleDescription.problemMissingOption',
    defaultMessage:
      'This rule compares its attribute against an option that is no longer one of that attribute’s choices. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the rule names one of a multiple-choice attribute’s options and that option has since been renamed or deleted.',
  },
  unusableOption: {
    id: 'protocolBuilder.ruleDescription.problemUnusableOption',
    defaultMessage:
      'This rule compares its attribute against {describedAs}, which cannot be one of that attribute’s choices. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the stored comparison value is of no kind an authored option could ever be. describedAs is a noun phrase naming that kind, e.g. "a Boolean value".',
  },
  unusableDateWrongResolution: {
    id: 'protocolBuilder.ruleDescription.problemUnusableDateWrongResolution',
    defaultMessage:
      'This rule compares its attribute against “{value}”, but the attribute is now answered with {resolution}. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the attribute records dates at a different precision from the one the rule’s date is written at. value is the stored date, unchanged; resolution is a noun phrase such as "a year".',
  },
  unusableDateImpossible: {
    id: 'protocolBuilder.ruleDescription.problemUnusableDateImpossible',
    defaultMessage:
      'This rule compares its attribute against “{value}”, which is not a date on the calendar. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the rule’s stored date is the right shape but not a real date, e.g. 31 February. value is the stored date, unchanged.',
  },
  unusableDateOutOfRange: {
    id: 'protocolBuilder.ruleDescription.problemUnusableDateOutOfRange',
    defaultMessage:
      'This rule compares its attribute against “{value}”, which is outside the dates that attribute can record. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the rule’s stored date falls outside the range the attribute’s own date picker offers. value is the stored date, unchanged.',
  },
  unusableNumberOptionCount: {
    id: 'protocolBuilder.ruleDescription.problemUnusableNumberOptionCount',
    defaultMessage:
      'This rule compares the number of selected options against {value}. This attribute offers {optionCount, plural, one {# option} other {# options}}, so between 0 and {optionCount, number} of them can be selected. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the rule counts how many options a multiple-choice attribute was answered with and names a count the option list puts out of reach. value is the number the rule names; optionCount is how many options the attribute offers.',
  },
  unusableNumberScale: {
    id: 'protocolBuilder.ruleDescription.problemUnusableNumberScale',
    defaultMessage:
      'This rule compares its attribute against {value}. The attribute is answered on a scale from {min} to {max}. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the attribute records a reading on a fixed scale and the rule names a number off it. value is the number the rule names; min and max are the ends of the scale.',
  },
  incomplete: {
    id: 'protocolBuilder.ruleDescription.problemIncomplete',
    defaultMessage:
      'This rule is not complete. Edit it to fill in every part, or delete it.',
    description:
      'Shown as an error under a list of rules when one of the rule’s parts was never answered.',
  },
  missingId: {
    id: 'protocolBuilder.ruleDescription.problemMissingId',
    defaultMessage:
      'This rule has no identifier, so this protocol cannot be saved with it. Edit the rule to give it one, or delete the rule.',
    description:
      'Shown as an error under a list of rules when the rule carries no internal identifier. Nothing on screen asks for one — opening and saving the rule supplies it — so the sentence names that repair.',
  },
  duplicateId: {
    id: 'protocolBuilder.ruleDescription.problemDuplicateId',
    defaultMessage:
      'Another rule in this set has the same identifier, so this protocol cannot be saved with both. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules, once for each of the two rules that share one internal identifier. Opening and saving either rule gives it a fresh one.',
  },
});

/**
 * What a rule set that cannot be about this target says, in whole sentences.
 *
 * One per target rather than a sentence built around the name of one: the
 * entity class is an internal token, and "This rule is about a ego" is what
 * interpolating it produces.
 */
const TARGET_NOT_OFFERED_MESSAGES = defineMessages({
  interview: {
    id: 'protocolBuilder.ruleDescription.targetNotOfferedInterview',
    defaultMessage:
      'This rule is about the interview, but the rules in this rule set cannot ask about the interview. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the rule compares a dynamic attribute of the interview and this kind of rule set is not allowed to: a filter of nodes and edges, for which the value would be the same every time.',
  },
  ego: {
    id: 'protocolBuilder.ruleDescription.targetNotOfferedEgo',
    defaultMessage:
      'This rule is about the ego, but the rules in this rule set cannot ask about the ego. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the rule asks about the interview participant themselves (the ego) and this kind of rule set is not allowed to.',
  },
  node: {
    id: 'protocolBuilder.ruleDescription.targetNotOfferedNode',
    defaultMessage:
      'This rule is about a node, but the rules in this rule set cannot ask about nodes. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the rule asks about a node — a member of the interview network — and this kind of rule set is not allowed to.',
  },
  edge: {
    id: 'protocolBuilder.ruleDescription.targetNotOfferedEdge',
    defaultMessage:
      'This rule is about an edge, but the rules in this rule set cannot ask about edges. Edit or delete the rule.',
    description:
      'Shown as an error under a list of rules when the rule asks about an edge — a relationship between two network members — and this kind of rule set is not allowed to.',
  },
}) satisfies Record<RuleTargetType, MessageDescriptor>;

/**
 * Why a rule cannot compare a function that reads more, or less, than the
 * functions that the rules in its set can compare.
 */
const FUNCTION_NOT_ALLOWED_MESSAGES = defineMessages({
  interview: {
    id: 'protocolBuilder.ruleDescription.functionReadsStage',
    defaultMessage:
      'This rule compares the result of a function that reads a node or an edge. Skip logic can compare only the result of a function that reads the ego or the interview. Edit or delete the rule.',
    description:
      'Shown as an error under the list of skip logic rules. A function is a calculation that Network Canvas provides, such as Number of edges. Skip logic decides whether a stage is shown, before any one node or edge is on screen, so it can only compare a function whose values come from the ego (the person being interviewed) or from the interview.',
  },
  entity: {
    id: 'protocolBuilder.ruleDescription.functionReadsNoEntity',
    defaultMessage:
      'A filter can compare only the result of a function that reads the node or the edge that is filtered, and not both. This rule compares another function. Edit or delete the rule.',
    description:
      'Shown as an error under the list of rules that filter the nodes and edges of a stage. A function is a calculation that Network Canvas provides, such as Number of nodes. The function has to read a value of the node that is filtered or of the edge that is filtered, and not of both, because any other result would be the same for every node and edge or could not be worked out.',
  },
  any: {
    id: 'protocolBuilder.ruleDescription.functionReadsOther',
    defaultMessage:
      'This rule compares the result of a function that reads a value which is not available in this panel. Edit or delete the rule.',
    description:
      'Shown as an error under the list of rules that filter a side panel. A function is a calculation that Network Canvas provides, such as Number of edges. In a side panel it can read only the listed node, the ego (the person being interviewed) and the interview, so a function that reads an edge, for example, cannot be used.',
  },
}) satisfies Record<FunctionLimit, MessageDescriptor>;

/**
 * Why a rule cannot compare a contextual attribute. The list of rules and the
 * rule editor say the same, so each names both of the things that can be done.
 */
export const CONTEXTUAL_REFUSAL_MESSAGES = defineMessages({
  aboutNode: {
    id: 'protocolBuilder.ruleDescription.contextualAboutNode',
    defaultMessage:
      'This rule compares a value of one node, but skip logic is checked before any node is shown. Choose another attribute, or delete the rule.',
    description:
      'Shown as an error for a rule of skip logic that compares a contextual attribute of a node, such as Node number. Skip logic decides whether a stage is shown. A stage is one step of an interview.',
  },
  sameForAll: {
    id: 'protocolBuilder.ruleDescription.contextualSameForAll',
    defaultMessage:
      'This rule compares a value of the interview, which is the same for every node and edge, so it cannot filter them. Choose another attribute, or delete the rule.',
    description:
      'Shown as an error for a rule that filters the nodes and edges of a stage, when it compares a contextual attribute of the interview, such as Today’s date.',
  },
  typeIsKnown: {
    id: 'protocolBuilder.ruleDescription.contextualTypeIsKnown',
    defaultMessage:
      'These rules cannot compare the node type, because it is already known. Choose another attribute, or delete the rule.',
    description:
      'Shown as an error for a rule that compares the contextual attribute Node type in a filter, where each rule about a node already names a node type, or in a definition of one node type, where every node has that type.',
  },
  notInDataFile: {
    id: 'protocolBuilder.ruleDescription.contextualNotInDataFile',
    defaultMessage:
      'This rule compares a value that the data file does not contain. Choose another attribute, or delete the rule.',
    description:
      'Shown as an error for a rule that filters a side panel that lists the rows of a data file, when it compares a contextual attribute (a value that Network Canvas supplies, such as Node number).',
  },
  notRecorded: {
    id: 'protocolBuilder.ruleDescription.contextualNotRecorded',
    defaultMessage:
      'This rule compares a value that is not saved with the interview, so an export could not work it out. Choose another attribute, or delete the rule.',
    description:
      'Shown as an error for a rule in the Label of a node type or in a dynamic attribute, when it compares the contextual attribute Interview language, which can change during the interview. An export is the file that contains the data of finished interviews. It works out the values of Labels and dynamic attributes again.',
  },
  sortOnly: {
    id: 'protocolBuilder.ruleDescription.contextualSortOnly',
    defaultMessage:
      'This rule compares a value that only a sort rule can use. Choose another attribute, or delete the rule.',
    description:
      'Shown as an error for a rule that compares the contextual attribute Existing order, which only the rules that sort a list can use.',
  },
  notInContext: {
    id: 'protocolBuilder.ruleDescription.contextualNotInContext',
    defaultMessage:
      'This rule compares a value of a node that these rules are not checked against. Choose another attribute, or delete the rule.',
    description:
      'Shown as an error for a rule that compares a contextual attribute of a node, such as Node type, where the text or the filter that the rule belongs to does not refer to that node.',
  },
}) satisfies Record<ContextualRuleRefusal, MessageDescriptor>;

/**
 * Why a date operand is reported, as a fact about the rule and nothing more.
 *
 * None of these says the rule can never match, because for some of them that
 * is not true: `not` and `does not contain` are satisfied by every answer that
 * fails the comparison, so a date no attribute can record makes such a rule
 * match every participant rather than none of them. The fact — this is the
 * date, and this is what the attribute records — is what sends the researcher
 * to the right rule either way, and it is how the option messages beside these
 * already read.
 */
const unusableDateMessage = (
  problem: OperandDateProblem,
  intl: IntlShape,
): string => {
  switch (problem.kind) {
    case 'wrongResolution':
      return intl.formatMessage(problemMessages.unusableDateWrongResolution, {
        value: problem.value,
        resolution: intl.formatMessage(
          dateResolutionMessages[problem.resolution],
        ),
      });
    case 'impossibleDate':
      return intl.formatMessage(problemMessages.unusableDateImpossible, {
        value: problem.value,
      });
    case 'outOfRange':
      return intl.formatMessage(problemMessages.unusableDateOutOfRange, {
        value: problem.value,
      });
    default:
      return assertNoSuchDateProblem(problem);
  }
};

/** The same, for a number outside the answers the attribute can record. */
const unusableNumberMessage = (
  problem: OperandNumberProblem,
  intl: IntlShape,
): string => {
  switch (problem.kind) {
    case 'unreachableOptionCount':
      return intl.formatMessage(problemMessages.unusableNumberOptionCount, {
        // The number the RULE names is echoed back as the researcher entered
        // it, never regrouped: it identifies which rule to open.
        value: String(problem.value),
        optionCount: problem.optionCount,
      });
    case 'unreachableScale':
      return intl.formatMessage(problemMessages.unusableNumberScale, {
        value: String(problem.value),
        min: String(problem.min),
        max: String(problem.max),
      });
    default:
      return assertNoSuchNumberProblem(problem);
  }
};
