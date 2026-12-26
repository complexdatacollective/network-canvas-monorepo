import { defineMessages } from '@codaco/app-i18n/messages';
import type { IntlShape } from '@codaco/app-i18n/messages';
import {
  type Codebook,
  CONTEXTUAL_ATTRIBUTE_KEYS,
  type ContextualAttribute,
  contextualAttributeDefinition,
  contextualRuleRefusal,
  dynamicValueNameFor,
  getLocaleMetadata,
  nodeContextualAttributeNamed,
  parseDynamicValueName,
} from '@codaco/protocol-validation';

import { contextualAttributeLabel } from '../fields/contextualAttributeNames.ts';
import {
  contextualAttributeOption,
  contextualRefusalReason,
} from '../fields/contextualAttributes.ts';
import type { FunctionRuleSource } from '../fields/dynamicText/editorEnvironment.ts';
import NodeTypeName from '../fields/NodeTypeName.tsx';
import type { RuleOperandOption } from '../fields/RuleValueField.tsx';
import type { RuleDraft } from './rule.ts';
import { codebookLabel, type RuleVariableOption } from './ruleCodebook.ts';
import {
  contextualAttributeNamed,
  type contextualRefusalOf,
  type FunctionRuleReading,
} from './ruleDescription.ts';

const messages = defineMessages({
  chooseAnyNode: {
    id: 'protocolBuilder.contextualRules.chooseAnyNode',
    defaultMessage:
      'A rule about this attribute applies to the nodes of every type. Choose “All node types” under “Entity” to compare it.',
    description:
      'Shown under the contextual attribute Node number, which cannot be chosen, in the list of attributes of one node type in the rule editor. “All node types” is a choice of the control called “Entity” in the same dialog.',
  },
});

/**
 * What the rule editor's Entity control calls a rule about a contextual
 * attribute of a node, where that is a choice of its own: the rule names no node
 * type, so it applies to nodes of every type.
 */
export const ANY_NODE_TARGET = 'anyNode';

/** The contextual attributes that the rule editor lists, by what is chosen. */
type ContextualRuleOptions = Readonly<{
  /** Those of the interview. */
  interview: readonly RuleVariableOption[];
  /** Those listed among the attributes of a node type. */
  nodeType: readonly RuleVariableOption[];
  /** Those of a node of any type (`ANY_NODE_TARGET`). */
  anyNode: readonly RuleVariableOption[];
}>;

/** The contextual attributes of the node that a filter filters, by name. */
const filteredNodeNames = CONTEXTUAL_ATTRIBUTE_KEYS.flatMap((attribute) => {
  const { nameWord } = contextualAttributeDefinition(attribute);
  const named =
    nameWord === undefined ? undefined : nodeContextualAttributeNamed(nameWord);
  return named === undefined
    ? []
    : [
        dynamicValueNameFor({
          kind: 'contextualAttribute',
          attribute: named,
          role: 'node',
        }),
      ];
});

/**
 * The contextual attributes that a rule here can compare, and those that it
 * cannot, with why: the tables of the protocol schema decide
 * (`contextualRefusalOf`). One of something that the rules are not about is not
 * listed.
 *
 * The rules of a condition are about one node, so its contextual attributes are
 * among its other attributes where its one type is known (`aboutOneType`).
 * Otherwise a rule about one names no type, and is a choice of its own.
 */
export const contextualRuleOptions = (
  source: FunctionRuleSource | undefined,
  reading: FunctionRuleReading | undefined,
  {
    listsDataFile,
    aboutOneType,
    intl,
  }: Readonly<{
    listsDataFile: boolean;
    aboutOneType: boolean;
    intl: IntlShape;
  }>,
): ContextualRuleOptions => {
  const optionOf = (
    name: string,
    refusal: ReturnType<typeof contextualRefusalOf>,
  ): RuleVariableOption[] => {
    const parsed = contextualAttributeNamed(name);
    if (parsed === undefined) return [];
    const reason =
      refusal === undefined || refusal === 'notInContext'
        ? undefined
        : contextualRefusalReason(
            intl,
            refusal,
            source !== undefined && source.site === undefined
              ? 'definitions'
              : 'rules',
          );
    if (refusal !== undefined && reason === undefined) return [];
    return [
      {
        ...contextualAttributeOption(intl, parsed.attribute, name, reason),
        type: contextualAttributeDefinition(parsed.attribute).type,
        label: contextualAttributeLabel(intl, parsed),
        contextual: true,
      },
    ];
  };
  if (listsDataFile || source === undefined) {
    return {
      interview: [],
      nodeType: listsDataFile
        ? filteredNodeNames.flatMap((name) => {
            const parsed = contextualAttributeNamed(name);
            return parsed === undefined
              ? []
              : optionOf(
                  name,
                  contextualRuleRefusal('panelDataFile', parsed.attribute),
                );
          })
        : [],
      anyNode: [],
    };
  }
  const listed = source.choices.filter(
    ({ kind }) => kind === 'contextualAttribute',
  );
  const optionsAbout = (about: 'node' | 'interview') =>
    listed
      .filter(({ role }) => (role === undefined) === (about === 'interview'))
      .flatMap(({ name }) =>
        optionOf(name, reading?.contextualRefusal?.(name)),
      );
  const node = optionsAbout('node');
  const interview = optionsAbout('interview');
  if (aboutOneType) return { interview, nodeType: node, anyNode: [] };
  const usable = node.filter(
    ({ unavailableReason }) => unavailableReason === undefined,
  );
  return {
    interview,
    nodeType: node.map((option) => ({
      ...option,
      unavailableReason:
        option.unavailableReason ?? intl.formatMessage(messages.chooseAnyNode),
    })),
    // One that cannot be compared is listed where there is one that can.
    anyNode: usable.length === 0 ? [] : node,
  };
};

/**
 * The values that a rule can compare a contextual attribute with, where it has a
 * fixed set of them: the node types that the node can have, each drawn as one, or
 * the languages of the protocol. A value that the rule has already and that is
 * not one of them is listed too, so that it can be read and taken out.
 */
export const contextualRuleChoices = (
  name: string,
  stored: unknown,
  codebook: Readonly<Codebook>,
  reading: FunctionRuleReading | undefined,
): readonly RuleOperandOption[] | undefined => {
  const attribute = contextualAttributeNamed(name)?.attribute;
  const known =
    attribute === 'nodeType'
      ? (reading?.nodeTypesOf?.(name) ?? Object.keys(codebook.node ?? {}))
      : attribute === 'interviewLanguage'
        ? (reading?.languages ?? [])
        : undefined;
  if (known === undefined) return undefined;
  const others = (Array.isArray(stored) ? stored : [stored]).filter(
    (value): value is string =>
      typeof value === 'string' &&
      value !== '' &&
      !known.some((each) => each === value),
  );
  return [...known, ...others].map((value) => {
    if (attribute === 'nodeType') {
      return {
        value,
        label: codebookLabel(codebook.node?.[value]?.name, value),
        content: <NodeTypeName codebook={codebook} typeId={value} />,
      };
    }
    // One that is not a language of the protocol is shown by its tag.
    if (others.includes(value)) return { value, label: value };
    const { label, direction } = getLocaleMetadata(value);
    return { value, label: { text: label, lang: value, dir: direction } };
  });
};

/**
 * The contextual attribute that a rule of the editor compares, by what is chosen
 * under Entity: a rule about the ego or an edge has none.
 */
export const contextualAttributeChosen = (
  target: unknown,
  attribute: unknown,
): ContextualAttribute | undefined =>
  target === 'node' || target === 'interview' || target === ANY_NODE_TARGET
    ? contextualAttributeNamed(attribute)?.attribute
    : undefined;

/**
 * A stored rule as the controls of the editor ask for it: a rule about a
 * contextual attribute is about the interview, about the one node type that the
 * rules are about (`oneType`), or about a node of any type.
 */
export const editorSeedOf = (
  rule: RuleDraft,
  oneType: string | undefined,
): RuleDraft => {
  if (rule.type !== 'contextual') return rule;
  const name = rule.options?.attribute;
  const parsed =
    typeof name === 'string' ? parseDynamicValueName(name) : undefined;
  if (parsed?.kind === 'contextualAttribute' && !('role' in parsed)) {
    return { ...rule, type: 'interview' };
  }
  return oneType === undefined
    ? { ...rule, type: ANY_NODE_TARGET }
    : { ...rule, type: 'node', options: { ...rule.options, type: oneType } };
};

/**
 * What the controls of the editor say as the rule that is stored: one about a
 * contextual attribute says all of it in the attribute's name.
 */
export const storedRuleOf = (rule: RuleDraft): RuleDraft => {
  const { type, options = {} } = rule;
  const compares = contextualAttributeChosen(type, options.attribute);
  if (compares === undefined && type !== ANY_NODE_TARGET) return rule;
  const { type: _nodeType, ...rest } = options;
  return { ...rule, type: 'contextual', options: rest };
};
