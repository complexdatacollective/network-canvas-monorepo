import { isEqual } from 'es-toolkit/compat';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import type { IntlShape, MessageDescriptor } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';
import RadioGroupField from '@codaco/fresco-ui/form/fields/RadioGroup';
import RichSelectGroupField from '@codaco/fresco-ui/form/fields/RichSelectGroup';
import NativeSelectField from '@codaco/fresco-ui/form/fields/Select/Native';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import { useFormValue } from '@codaco/fresco-ui/form/hooks/useFormValue';
import type { FieldValue } from '@codaco/fresco-ui/form/store/types';
import { NativeLink } from '@codaco/fresco-ui/NativeLink';
import Section from '@codaco/fresco-ui/Section';
import {
  type Codebook,
  createProtocolObjectId,
  dynamicValueNameFor,
  EdgeCountComparisons,
  edgeCountNeedsValue,
  FUNCTION_RESULT_TYPES,
  type Functions,
} from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';

import {
  attributeGroupMessages,
  entityGroupMessages,
} from '../fields/attributeGroups.ts';
import type { FunctionRuleSource } from '../fields/dynamicText/editorEnvironment.ts';
import { readsEditedReason } from '../fields/dynamicText/entityGroups.ts';
import EntityTypePickerField from '../fields/EntityTypePickerField.tsx';
import FunctionRuleField from '../fields/FunctionRuleField.tsx';
import {
  functionParametersValidation,
  functionRuleUses,
  type FunctionRuleValue,
  functionRuleValueOf,
  storedFunctionRuleValue,
} from '../fields/functionRuleValue.ts';
import {
  emptyRuleValue,
  RULE_VALUE_FIELD,
  RuleOperandField,
  WholeNumberValueField,
} from '../fields/RuleValueField.tsx';
import VariablePickerField from '../fields/VariablePickerField.tsx';
import type { VariablePickerGroup } from '../fields/VariablePickerList.tsx';
import DialogForm, {
  type DialogFormErrors,
  type DialogFormProps,
} from '../form/DialogForm.tsx';
import { rowId } from '../form/rowDialog.tsx';
import { protocolAuthoringLinks } from '../interfaces/documentation.ts';
import { useLocalizedText } from '../localization/ProtocolLocalization.tsx';
import { quotedNameListValue } from '../naming/quotedNameList.ts';
import { useHasProtocolBuilderHost } from '../state/context.ts';
import { useLatest } from '../state/useLatest.ts';
import { withUnmappedAttributesUnavailable } from './dataFileRuleAttributes.ts';
import { formAnswerGroups, useFormAnswerScope } from './formAnswerScope.ts';
import type {
  RuleAttributeType,
  RuleOperatorOption,
  RuleOperatorSubject,
} from './operators.ts';
import {
  incompleteRulePart,
  isEdgeCountComparison,
  isEdgeCountRuleDraft,
  type RuleDraft,
  type RulePart,
} from './rule.ts';
import {
  assertNoSuchDateProblem,
  assertNoSuchNumberProblem,
  isDynamicRuleVariable,
  isRuleTargetType,
  type OperandDateProblem,
  operandDateProblems,
  type OperandNumberProblem,
  operandNumberProblems,
  type OperandOptionProblem,
  operandOptionProblems,
  type RuleChoiceOption,
  DEFAULT_DATE_PARAMETERS,
  type RuleDateParameters,
  type RuleEntityTarget,
  type RuleTargetType,
  type RuleVariableOption,
  ruleOperatorOptions,
  ruleOperatorSubject,
  ruleAttributeType,
  ruleVariable,
  ruleEntityTypeOptions,
  ruleVariableChoices,
  ruleVariableDateParameters,
  ruleLayoutOptions,
  ruleVariableOptions,
  ruleVariables,
} from './ruleCodebook.ts';
import {
  functionRuleReadingOf,
  useDataFileRowAttributes,
  useFunctionRules,
  useHasGivenRuleCodebook,
  useOffersEdgeCountRules,
  useRuleCodebook,
  useRuleStages,
} from './ruleCodebookSource.ts';
import {
  describeRule,
  edgeCountComparisonText,
  edgeCountMessages,
  type FunctionLimit,
  functionOperatorText,
  type FunctionRuleReading,
  type RuleProblemCode,
} from './ruleDescription.ts';
import {
  dateResolutionMessages,
  ruleEditorRequiredMessage,
} from './ruleMessages.ts';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.ruleEditor.title',
    defaultMessage: 'Construct a Rule',
    description:
      'Title of the dialog a researcher builds one rule in. A rule decides which parts of an interview network a stage works on, or whether a stage is shown at all.',
  },
  submit: {
    id: 'protocolBuilder.ruleEditor.submit',
    defaultMessage: 'Finish and Close',
    description:
      'Action that commits the rule being built and closes the rule editor dialog.',
  },
  description: {
    id: 'protocolBuilder.ruleEditor.description',
    defaultMessage:
      'Rules are used to filter the data in your study. You can use them to show or hide nodes and edges based on their attributes. For help with constructing rules, see our documentation articles on <skipLogic>skip logic</skipLogic> and <networkFiltering>network filtering</networkFiltering>.',
    description:
      'Opening paragraph of the rule editor. Nodes are the members of an interview network and edges the relationships between them. The two tags wrap the link text for documentation articles: skip logic decides whether a stage is shown to a participant, network filtering narrows what a stage works on.',
  },
  ruleTargetSection: {
    id: 'protocolBuilder.ruleEditor.ruleTargetSection',
    defaultMessage: 'Rule target',
    description:
      'Heading of the first section of the rule editor, where the researcher says what the rule is about.',
  },
  entityLabel: {
    id: 'protocolBuilder.ruleEditor.entityLabel',
    defaultMessage: 'Entity',
    description:
      'Label of the control where a researcher chooses what a rule is about: a node, an edge, the ego, the interview or the result of a function. Entity is the general word for a thing in the interview network.',
  },
  entityHint: {
    id: 'protocolBuilder.ruleEditor.entityHint',
    defaultMessage: 'Select what your rule is about.',
    description:
      'Guidance under the control where a researcher chooses what a rule is about: a node, an edge, the ego, the interview or the result of a function.',
  },
  nodeTypeLabel: {
    id: 'protocolBuilder.ruleEditor.nodeTypeLabel',
    defaultMessage: 'Node type',
    description:
      'Label of the control where a researcher chooses which kind of node — which kind of network member — a rule is about.',
  },
  edgeTypeLabel: {
    id: 'protocolBuilder.ruleEditor.edgeTypeLabel',
    defaultMessage: 'Edge type',
    description:
      'Label of the control where a researcher chooses which kind of edge — which kind of relationship between network members — a rule is about.',
  },
  nodeTypeHint: {
    id: 'protocolBuilder.ruleEditor.nodeTypeHint',
    defaultMessage:
      'Choose a node type to base your rule on. Remember you can add multiple rules if you need to cover different types.',
    description:
      'Guidance under the control where a researcher chooses which kind of node a rule is about. One rule covers one type, so several types need several rules.',
  },
  edgeTypeHint: {
    id: 'protocolBuilder.ruleEditor.edgeTypeHint',
    defaultMessage:
      'Choose an edge type to base your rule on. Remember you can add multiple rules if you need to cover different types.',
    description:
      'Guidance under the control where a researcher chooses which kind of edge a rule is about. One rule covers one type, so several types need several rules.',
  },
  ruleBasisSection: {
    id: 'protocolBuilder.ruleEditor.ruleBasisSection',
    defaultMessage: 'Rule basis',
    description:
      'Heading of the section where a researcher says whether the rule asks about the presence of a node or edge type or about one of its attributes.',
  },
  ruleKindLabel: {
    id: 'protocolBuilder.ruleEditor.ruleKindLabel',
    defaultMessage: 'Rule type',
    description:
      'Label of the control where a researcher says whether the rule asks about the presence of a node or edge type or about one of its attributes.',
  },
  ruleKindHint: {
    id: 'protocolBuilder.ruleEditor.ruleKindHint',
    defaultMessage:
      'Select whether this rule will be based on the entity type or an attribute.',
    description:
      'Guidance under the control where a researcher says whether the rule asks about the presence of a node or edge type or about one of its attributes.',
  },
  ruleKindAttribute: {
    id: 'protocolBuilder.ruleEditor.ruleKindAttribute',
    defaultMessage: 'Attribute',
    description:
      'One of two choices for what a rule is based on: one of the entity’s attributes — the variables a study records about it.',
  },
  ruleKindPresence: {
    id: 'protocolBuilder.ruleEditor.ruleKindPresence',
    defaultMessage: 'Presence',
    description:
      'One of two choices for what a rule is based on: whether anything of this type is in the interview network at all.',
  },
  ruleKindCount: {
    id: 'protocolBuilder.ruleEditor.ruleKindCount',
    defaultMessage: 'Number of edges',
    description:
      'One of the choices for what a rule about edges (relationships between network members) is based on: how many edges join the node to others.',
  },
  ruleKindCountHint: {
    id: 'protocolBuilder.ruleEditor.ruleKindCountHint',
    defaultMessage:
      'Based on how many edges join the node to other nodes, or on whether it has more or fewer of them than the other nodes of its type.',
    description:
      'Explains the "Number of edges" choice for a rule about edges — relationships between network members.',
  },
  targetFunction: {
    id: 'protocolBuilder.ruleEditor.targetFunction',
    defaultMessage: 'Function - compare the result of a function.',
    description:
      'Choice offered when a researcher starts a rule: the rule will compare the result of a function, a calculation that Network Canvas provides. It names no function, because the functions that are offered depend on where the rule is used.',
  },
  functionSection: {
    id: 'protocolBuilder.ruleEditor.functionSection',
    defaultMessage: 'Function',
    description:
      'Heading of the part of the rule editor where a researcher chooses the function whose result the rule compares, and how it is compared.',
  },
  functionSectionHint: {
    id: 'protocolBuilder.ruleEditor.functionSectionHint',
    defaultMessage:
      'Choose a function and its parameters, then how its result is compared.',
    description:
      'Guidance under the heading of the part of the rule editor where a researcher chooses the function whose result the rule compares.',
  },
  functionLabel: {
    id: 'protocolBuilder.ruleEditor.functionLabel',
    defaultMessage: 'Function',
    description:
      'Label of the control in the rule editor where a researcher chooses the function whose result the rule compares.',
  },
  functionOperatorHint: {
    id: 'protocolBuilder.ruleEditor.functionOperatorHint',
    defaultMessage:
      'Choose how the result of the function is compared. A function has no answer when it finds nothing.',
    description:
      'Guidance under the comparison control, for a rule that compares the result of a function, a calculation that Network Canvas provides. It names no function, because the functions that are offered depend on where the rule is used.',
  },
  refuseMissingFunction: {
    id: 'protocolBuilder.ruleEditor.refuseMissingFunction',
    defaultMessage:
      'The parameters of this function are no longer in the protocol. Choose the function again.',
    description:
      'Refusal shown on the function control of the rule editor when the parameters of the function that the rule compares have been deleted.',
  },
  refuseFunctionNotOffered: {
    id: 'protocolBuilder.ruleEditor.refuseFunctionNotOffered',
    defaultMessage:
      'The rules in this rule set cannot compare the result of a function. Choose another option under “Entity”, or delete this rule.',
    description:
      'Refusal shown on the target control of the rule editor when the rule compares the result of a function in a set of rules that cannot compare one: the filter of a side panel that lists the people in a data file.',
  },
  edgeCountSection: {
    id: 'protocolBuilder.ruleEditor.edgeCountSection',
    defaultMessage: 'Number of edges',
    description:
      'Heading of the part of the rule editor where a researcher says how a count of edges (relationships) is compared.',
  },
  edgeCountLabel: {
    id: 'protocolBuilder.ruleEditor.edgeCountLabel',
    defaultMessage: 'Comparison',
    description:
      'Label of the control where a researcher chooses how the number of edges joining a node to others is compared: exactly, more than, the most, and so on.',
  },
  edgeCountHint: {
    id: 'protocolBuilder.ruleEditor.edgeCountHint',
    defaultMessage:
      '“Is the highest” and “Is the lowest” compare the node’s number of edges with those of the other nodes of its type. Nodes that tie for the highest, or for the lowest, all match. No node matches when every node of that type has the same number of edges.',
    description:
      'Guidance under the control where a researcher chooses how a count of edges is compared.',
  },
  edgeCountValueLabel: {
    id: 'protocolBuilder.ruleEditor.edgeCountValueLabel',
    defaultMessage: 'Number of edges',
    description:
      'Label of the control where a researcher types the number a count of edges is compared with.',
  },
  ruleKindNodeAttributeHint: {
    id: 'protocolBuilder.ruleEditor.ruleKindNodeAttributeHint',
    defaultMessage: "Rule based on the value of this node type's attributes.",
    description:
      'Explains the "Attribute" choice for a rule about a node — a member of the interview network.',
  },
  ruleKindEdgeAttributeHint: {
    id: 'protocolBuilder.ruleEditor.ruleKindEdgeAttributeHint',
    defaultMessage: "Rule based on the value of this edge type's attributes.",
    description:
      'Explains the "Attribute" choice for a rule about an edge — a relationship between two network members.',
  },
  ruleKindNodePresenceHint: {
    id: 'protocolBuilder.ruleEditor.ruleKindNodePresenceHint',
    defaultMessage:
      'Based on the presence or absence of this node type in the interview network.',
    description:
      'Explains the "Presence" choice for a rule about a node — a member of the interview network.',
  },
  ruleKindEdgePresenceHint: {
    id: 'protocolBuilder.ruleEditor.ruleKindEdgePresenceHint',
    defaultMessage:
      'Based on the presence or absence of this edge type in the interview network.',
    description:
      'Explains the "Presence" choice for a rule about an edge — a relationship between two network members.',
  },
  presenceConditionSection: {
    id: 'protocolBuilder.ruleEditor.presenceConditionSection',
    defaultMessage: 'Presence condition',
    description:
      'Heading of the section where a researcher says whether the rule matches when an entity type is present or when it is absent.',
  },
  ruleStructureSection: {
    id: 'protocolBuilder.ruleEditor.ruleStructureSection',
    defaultMessage: 'Rule structure',
    description:
      'Heading of the section where a researcher chooses the attribute, the comparison and the value a rule is made of.',
  },
  ruleStructureHint: {
    id: 'protocolBuilder.ruleEditor.ruleStructureHint',
    defaultMessage:
      'Choose an attribute, operator, and comparison value to define this rule.',
    description:
      'Guidance under the heading of the section where a researcher chooses the attribute, the comparison and the value a rule is made of.',
  },
  egoAttributeLabel: {
    id: 'protocolBuilder.ruleEditor.egoAttributeLabel',
    defaultMessage: 'Ego attribute',
    description:
      'Label of the control where a researcher chooses which attribute of the ego (the person being interviewed) a rule asks about.',
  },
  egoAttributeHint: {
    id: 'protocolBuilder.ruleEditor.egoAttributeHint',
    defaultMessage: 'Select the ego attribute that this rule will be based on.',
    description:
      'Guidance under the control where a researcher chooses which attribute of the ego — the interview participant themselves — a rule asks about.',
  },
  egoAttributeEmpty: {
    id: 'protocolBuilder.ruleEditor.egoAttributeEmpty',
    defaultMessage:
      'This protocol has no ego attributes that a rule can compare.',
    description:
      'Shown in place of the attribute list when the protocol records nothing about the ego — the interview participant themselves — that a rule could compare.',
  },
  interviewAttributeLabel: {
    id: 'protocolBuilder.ruleEditor.interviewAttributeLabel',
    defaultMessage: 'Dynamic attribute',
    description:
      'Label of the control where a researcher chooses which dynamic attribute of the interview a rule compares. A dynamic attribute is a value that the codebook defines, and that is worked out during the interview from other values.',
  },
  interviewAttributeHint: {
    id: 'protocolBuilder.ruleEditor.interviewAttributeHint',
    defaultMessage:
      'Select the dynamic attribute of the interview that this rule will be based on.',
    description:
      'Guidance under the control where a researcher chooses which dynamic attribute of the interview a rule compares.',
  },
  interviewAttributeEmpty: {
    id: 'protocolBuilder.ruleEditor.interviewAttributeEmpty',
    defaultMessage:
      'The interview has no dynamic attributes that a rule can compare.',
    description:
      'Shown in place of the list of dynamic attributes when the codebook no longer has any for the interview.',
  },
  nodeAttributeLabel: {
    id: 'protocolBuilder.ruleEditor.nodeAttributeLabel',
    defaultMessage: 'Node attribute',
    description:
      'Label of the control where a researcher chooses which attribute of a node — a member of the interview network — a rule asks about.',
  },
  edgeAttributeLabel: {
    id: 'protocolBuilder.ruleEditor.edgeAttributeLabel',
    defaultMessage: 'Edge attribute',
    description:
      'Label of the control where a researcher chooses which attribute of an edge — a relationship between network members — a rule asks about.',
  },
  attributeHint: {
    id: 'protocolBuilder.ruleEditor.attributeHint',
    defaultMessage: 'Select an attribute to base this rule on.',
    description:
      'Guidance under the control where a researcher chooses which attribute of a node or edge a rule asks about.',
  },
  nodeAttributeEmpty: {
    id: 'protocolBuilder.ruleEditor.nodeAttributeEmpty',
    defaultMessage: 'This node type has no attributes a rule can compare.',
    description:
      'Shown in place of the attribute list when the chosen node type records nothing a rule could compare.',
  },
  edgeAttributeEmpty: {
    id: 'protocolBuilder.ruleEditor.edgeAttributeEmpty',
    defaultMessage: 'This edge type has no attributes a rule can compare.',
    description:
      'Shown in place of the attribute list when the chosen edge type records nothing a rule could compare.',
  },
  operatorLabel: {
    id: 'protocolBuilder.ruleEditor.operatorLabel',
    defaultMessage: 'Operator',
    description:
      'Label of the control where a researcher chooses the comparison a rule makes — is exactly, is greater than, and so on.',
  },
  operatorPlaceholder: {
    id: 'protocolBuilder.ruleEditor.operatorPlaceholder',
    defaultMessage: 'Select an operator…',
    description:
      'Placeholder shown in the empty control where a researcher chooses the comparison a rule makes.',
  },
  egoOperatorHint: {
    id: 'protocolBuilder.ruleEditor.egoOperatorHint',
    defaultMessage:
      'Select the operator that will be used to compare the ego attribute to the value.',
    description:
      'Guidance under the comparison control, for a rule about the ego — the interview participant themselves.',
  },
  attributeOperatorHint: {
    id: 'protocolBuilder.ruleEditor.attributeOperatorHint',
    defaultMessage:
      'Select the operator that will be used to compare the attribute to the value.',
    description:
      'Guidance under the comparison control, for a rule about one of a node or edge type’s attributes.',
  },
  encryptedOperatorHint: {
    id: 'protocolBuilder.ruleEditor.encryptedOperatorHint',
    defaultMessage:
      'This attribute is encrypted. Rules are checked without the participant’s passphrase, so a rule can only check whether it is answered.',
    description:
      'Guidance under the comparison control, for a rule about an encrypted attribute in skip logic or a filter. An encrypted attribute’s answers can only be read with the passphrase the participant chose, so the control only offers "exists" (it was answered) and "does not exist" (it was not).',
  },
  encryptedDynamicOperatorHint: {
    id: 'protocolBuilder.ruleEditor.encryptedDynamicOperatorHint',
    defaultMessage:
      'This dynamic attribute reads an encrypted attribute. Rules are checked without the participant’s passphrase, so a rule can only check whether the dynamic attribute has an answer.',
    description:
      'Guidance under the comparison control, for a rule about a dynamic attribute whose value comes from an encrypted attribute. A dynamic attribute is a value that is worked out during the interview from other values. The answers to an encrypted attribute can be read only with the passphrase that the participant chose, so the control offers only the comparisons that check whether there is an answer.',
  },
  entityTypeOperatorHint: {
    id: 'protocolBuilder.ruleEditor.entityTypeOperatorHint',
    defaultMessage:
      'Select the operator that will be used to compare the entity type to the value.',
    description:
      'Guidance under the comparison control, for a rule about whether anything of a node or edge type is in the interview network at all.',
  },
  egoRegExpHint: {
    id: 'protocolBuilder.ruleEditor.egoRegExpHint',
    defaultMessage:
      'Enter the value to compare against. You can use a regular expression to match multiple values.',
    description:
      'Guidance under the value control, for a rule about the ego — the interview participant themselves — whose comparison matches text against a regular expression.',
  },
  attributeRegExpHint: {
    id: 'protocolBuilder.ruleEditor.attributeRegExpHint',
    defaultMessage: 'Enter a regular expression to compare against.',
    description:
      'Guidance under the value control, for a rule about a node or edge attribute whose comparison matches text against a regular expression.',
  },
  staleUnusableOptions: {
    id: 'protocolBuilder.ruleEditor.staleUnusableOptions',
    defaultMessage:
      'This rule compares against {list}, which cannot be one of this attribute’s options. Choose from the options it offers.',
    description:
      'Refusal shown on the value control when the rule holds values of a kind no authored option could ever be. list is the offending values, joined for the reader’s language — each is a noun phrase such as "a Boolean value".',
  },
  staleMissingOptions: {
    id: 'protocolBuilder.ruleEditor.staleMissingOptions',
    defaultMessage:
      'This rule compares against {list}, which this attribute no longer offers. Choose from the options it does.',
    description:
      'Refusal shown on the value control when the rule names options this attribute has since stopped offering. list is the offending values, joined for the reader’s language; text values are shown in quotation marks.',
  },
  staleDateWrongResolution: {
    id: 'protocolBuilder.ruleEditor.staleDateWrongResolution',
    defaultMessage:
      'This attribute is now answered with {resolution}, which “{value}” is not. Choose a date it can record.',
    description:
      'Refusal shown on the value control when the attribute records dates at a different precision from the rule’s date. resolution is a noun phrase such as "a year"; value is the stored date, unchanged.',
  },
  staleDateImpossible: {
    id: 'protocolBuilder.ruleEditor.staleDateImpossible',
    defaultMessage:
      '“{value}” is not a date on the calendar. Choose a real date.',
    description:
      'Refusal shown on the value control when the rule’s stored date is the right shape but not a real date, e.g. 31 February. value is the stored date, unchanged.',
  },
  staleDateOutOfRange: {
    id: 'protocolBuilder.ruleEditor.staleDateOutOfRange',
    defaultMessage:
      '“{value}” is outside the dates this attribute can record. Choose a date inside them.',
    description:
      'Refusal shown on the value control when the rule’s stored date falls outside the range the attribute’s own date picker offers. value is the stored date, unchanged.',
  },
  unreachableOptionCount: {
    id: 'protocolBuilder.ruleEditor.unreachableOptionCount',
    defaultMessage:
      'This attribute offers {optionCount, plural, one {# option} other {# options}}, so between 0 and {optionCount, number} of them can be selected. Choose a number in that range.',
    description:
      'Refusal shown on the value control when a rule counts how many options a multiple-choice attribute was answered with and names a count the option list puts out of reach. optionCount is how many options the attribute offers.',
  },
  unreachableScale: {
    id: 'protocolBuilder.ruleEditor.unreachableScale',
    defaultMessage:
      'This attribute is answered on a scale from {min} to {max}. Choose a number in that range.',
    description:
      'Refusal shown on the value control when the attribute records a reading on a fixed scale and the rule names a number off it. min and max are the ends of the scale.',
  },
  refuseTargetEgo: {
    id: 'protocolBuilder.ruleEditor.refuseTargetEgo',
    defaultMessage:
      'The rules in this rule set cannot ask about the ego. Choose another option under “Entity”.',
    description:
      'Refusal shown on the target control when the rule is about the ego — the interview participant themselves — and this kind of rule set is not allowed to ask about them.',
  },
  refuseTargetInterview: {
    id: 'protocolBuilder.ruleEditor.refuseTargetInterview',
    defaultMessage:
      'The rules in this rule set cannot ask about the interview. Choose another option under “Entity”.',
    description:
      'Refusal shown on the target control when the rule compares a dynamic attribute of the interview and this kind of rule set is not allowed to: a filter of nodes and edges, for which the value would be the same every time.',
  },
  refuseTargetNode: {
    id: 'protocolBuilder.ruleEditor.refuseTargetNode',
    defaultMessage:
      'The rules in this rule set cannot ask about a node. Choose another option under “Entity”.',
    description:
      'Refusal shown on the target control when the rule is about a node — a member of the interview network — and this kind of rule set is not allowed to ask about one.',
  },
  refuseTargetEdge: {
    id: 'protocolBuilder.ruleEditor.refuseTargetEdge',
    defaultMessage:
      'The rules in this rule set cannot ask about an edge. Choose another option under “Entity”.',
    description:
      'Refusal shown on the target control when the rule is about an edge — a relationship between network members — and this kind of rule set is not allowed to ask about one.',
  },
  refuseRegExp: {
    id: 'protocolBuilder.ruleEditor.refuseRegExp',
    defaultMessage:
      'This is not a valid regular expression. Correct it, or choose a different operator.',
    description:
      'Refusal shown on the value control when the pattern the rule compares against will not compile as a regular expression.',
  },
  refuseIncomplete: {
    id: 'protocolBuilder.ruleEditor.refuseIncomplete',
    defaultMessage:
      'This rule cannot be saved until this question is answered.',
    description:
      'Refusal shown on whichever control in the rule editor is still unanswered when the researcher tries to finish the rule.',
  },
  refuseMissingId: {
    id: 'protocolBuilder.ruleEditor.refuseMissingId',
    defaultMessage:
      'This rule has no identifier. Answer this question again to give it one.',
    description:
      'Refusal shown on the first control of the rule editor when the rule carries no internal identifier. Nothing on screen asks for one, so answering the question again is what supplies it.',
  },
  refuseMissingEntityType: {
    id: 'protocolBuilder.ruleEditor.refuseMissingEntityType',
    defaultMessage:
      'This rule is pointed at "{typeId}", which is no longer in the codebook. Choose another type.',
    description:
      'Refusal shown on the type control when the node or edge type the rule names has been deleted. typeId is that type’s own identifier, shown unchanged so the researcher can match it against the rule. The codebook is the protocol’s definition of the types and attributes a study records.',
  },
  refuseMissingEntityTypeUnnamed: {
    id: 'protocolBuilder.ruleEditor.refuseMissingEntityTypeUnnamed',
    defaultMessage:
      'This rule is pointed at a type that is no longer in the codebook. Choose another one.',
    description:
      'Refusal shown on the type control when the node or edge type the rule names has been deleted and the rule records no identifier to name.',
  },
  refuseMissingAttribute: {
    id: 'protocolBuilder.ruleEditor.refuseMissingAttribute',
    defaultMessage:
      'This rule is about "{attributeId}", which is no longer in the codebook. Choose another attribute.',
    description:
      'Refusal shown on the attribute control when the attribute the rule asks about has been deleted. attributeId is that attribute’s own identifier, shown unchanged so the researcher can match it against the rule.',
  },
  refuseMissingAttributeUnnamed: {
    id: 'protocolBuilder.ruleEditor.refuseMissingAttributeUnnamed',
    defaultMessage:
      'This rule is about an attribute that is no longer in the codebook. Choose another one.',
    description:
      'Refusal shown on the attribute control when the attribute the rule asks about has been deleted and the rule records no identifier to name.',
  },
  refuseEncryptedAttribute: {
    id: 'protocolBuilder.ruleEditor.refuseEncryptedAttribute',
    defaultMessage:
      'A rule can only check whether an encrypted attribute is answered. Choose another operator or another attribute.',
    description:
      'Refusal shown on the comparison control when the rule compares the answers to an encrypted attribute, in a rule set whose rules are checked without the participant’s passphrase and so cannot read encrypted answers. The operators still allowed are "exists" and "does not exist".',
  },
  refuseEncryptedDynamicAttribute: {
    id: 'protocolBuilder.ruleEditor.refuseEncryptedDynamicAttribute',
    defaultMessage:
      'This dynamic attribute reads an encrypted attribute, so a rule can only check whether it has an answer. Choose another operator or another attribute.',
    description:
      'Refusal shown on the comparison control when the rule compares a dynamic attribute whose value comes from an encrypted attribute. Rules are checked without the participant’s passphrase and so cannot read encrypted answers.',
  },
  refuseFunctionReadsStage: {
    id: 'protocolBuilder.ruleEditor.refuseFunctionReadsStage',
    defaultMessage:
      'This function reads a node or an edge. Skip logic can compare only the result of a function that reads the ego or the interview. Choose another function or other parameters.',
    description:
      'Refusal shown on the function control of the rule editor, for a rule of skip logic. Skip logic decides whether a stage is shown, before any one node or edge is on screen.',
  },
  refuseFunctionReadsNoEntity: {
    id: 'protocolBuilder.ruleEditor.refuseFunctionReadsNoEntity',
    defaultMessage:
      'A filter can compare only the result of a function that reads the node or the edge that is filtered, and not both. Choose another function or other parameters.',
    description:
      'Refusal shown on the function control of the rule editor, for a rule that filters the nodes and edges of a stage, when the result of the function would be the same for every node and edge, or could not be worked out.',
  },
  refuseFunctionReadsOther: {
    id: 'protocolBuilder.ruleEditor.refuseFunctionReadsOther',
    defaultMessage:
      'This function reads a value that is not available in this panel. Choose another function or other parameters.',
    description:
      'Refusal shown on the function control of the rule editor, for a rule that filters a side panel, when the function reads something other than the listed node, the ego (the person being interviewed) or the interview.',
  },
  refuseMissingEgo: {
    id: 'protocolBuilder.ruleEditor.refuseMissingEgo',
    defaultMessage:
      'This protocol no longer defines any ego attributes, so this rule cannot be about the ego. Choose another option under “Entity”.',
    description:
      'Refusal shown on the target control when the rule is about the ego — the interview participant themselves — and the protocol records nothing about them any more.',
  },
  refuseInvalidOperator: {
    id: 'protocolBuilder.ruleEditor.refuseInvalidOperator',
    defaultMessage:
      'This operator is not valid for this attribute’s type. Choose another one.',
    description:
      'Refusal shown on the comparison control when the protocol does not allow that comparison against this kind of attribute, usually because someone changed the attribute after the rule was written.',
  },
  refuseInvalidPresenceOperator: {
    id: 'protocolBuilder.ruleEditor.refuseInvalidPresenceOperator',
    defaultMessage:
      'This operator cannot ask whether an entity type is present. Choose another one.',
    description:
      'Refusal shown on the comparison control of a rule about whether anything of a node or edge type is in the interview network at all, when the chosen comparison cannot answer that question.',
  },
  refuseInvalidOperand: {
    id: 'protocolBuilder.ruleEditor.refuseInvalidOperand',
    defaultMessage:
      'This is not the kind of value this attribute is answered with. Enter one it can be compared against.',
    description:
      'Refusal shown on the value control when the stored comparison value is of a kind the attribute is never answered with, so the interview could never match it.',
  },
});

const RULE_EDITOR_FORM_ID = 'construct-a-rule';

const TARGET_FIELD = 'type';
const ENTITY_TYPE_FIELD = 'options.type';
const ATTRIBUTE_FIELD = 'options.attribute';
const OPERATOR_FIELD = 'options.operator';

/**
 * Whether an alter rule matches on the entity's presence or on one of its
 * attributes.
 *
 * A registered field rather than component state, so it takes part in the same
 * cascade, dirty-tracking and required-validation as everything else in the
 * dialog. It describes the SHAPE of the rule rather than any of its values, so
 * it is dropped when the rule is assembled (see `ruleDraftFromValues`).
 */
const RULE_KIND_FIELD = 'ruleKind';

/**
 * A rule that compares the result of one of the owner's uses of a function:
 * the target that the Entity control offers for it, and the field that
 * holds the use's id.
 */
const FUNCTION_TARGET = 'function';
const FUNCTION_FIELD = 'options.function';
const VARIABLE_RULE = 'ALTER/VARIABLE';
const TYPE_RULE = 'ALTER/TYPE';

/**
 * The rule's fields in the order each one constrains the next. A change to any
 * of them invalidates every choice below it, so those are cleared — an
 * operator carried over from a text attribute cannot be applied to a
 * categorical one, and a value carried over from either is meaningless.
 */
const COUNT_RULE = 'EDGE/COUNT';
const COUNT_FIELD = 'options.count';

/**
 * In the type control of a rule that counts edges, the choice of every edge
 * rather than one type's. Never stored: a rule that counts every edge names
 * no type. Not a name an edge type's id can take.
 */
const ANY_EDGE_TYPE = '$any';

const RULE_CASCADE = [
  TARGET_FIELD,
  ENTITY_TYPE_FIELD,
  RULE_KIND_FIELD,
  FUNCTION_FIELD,
  ATTRIBUTE_FIELD,
  OPERATOR_FIELD,
] as const;

/** Written out per entity kind: an entity class is a token, never copy. */
const ruleKindOptions = (
  target: RuleEntityTarget,
  intl: IntlShape,
  { counts, onlyCounts }: Readonly<{ counts: boolean; onlyCounts: boolean }>,
): readonly Readonly<{
  label: string;
  description: string;
  value: string;
}>[] => [
  ...(counts && target === 'edge'
    ? [
        {
          label: intl.formatMessage(messages.ruleKindCount),
          description: intl.formatMessage(messages.ruleKindCountHint),
          value: COUNT_RULE,
        },
      ]
    : []),
  // Every edge has no one type's attributes, and is "present" exactly when
  // its count is more than none.
  ...(onlyCounts ? [] : entityRuleKindOptions(target, intl)),
];

const entityRuleKindOptions = (
  target: RuleEntityTarget,
  intl: IntlShape,
): readonly Readonly<{
  label: string;
  description: string;
  value: string;
}>[] => [
  {
    label: intl.formatMessage(messages.ruleKindAttribute),
    description: intl.formatMessage(
      target === 'node'
        ? messages.ruleKindNodeAttributeHint
        : messages.ruleKindEdgeAttributeHint,
    ),
    value: VARIABLE_RULE,
  },
  {
    label: intl.formatMessage(messages.ruleKindPresence),
    description: intl.formatMessage(
      target === 'node'
        ? messages.ruleKindNodePresenceHint
        : messages.ruleKindEdgePresenceHint,
    ),
    value: TYPE_RULE,
  },
];

/** One choice of rule target, as offered by the editor's Entity control. */
export type RuleTypeOption = Readonly<{
  label: string;
  value: RuleTargetType;
  /** Shown so a stored target is visible, but not offered as a choice. */
  disabled?: boolean;
}>;

/**
 * What each target is CALLED, for the one option the host does not supply.
 *
 * The host writes the sentences that describe what a target matches, because
 * only it knows which rule sets it offers. A target a rule already holds that
 * the host does not offer has no such sentence, so it is named — the entity
 * class is a token, and these are the words for it — rather than left out.
 *
 * One whole label per target rather than a name with a note appended: where
 * the note sits relative to the name is a decision for whoever writes the
 * language, and "a ego" is what interpolating the token produces.
 */
const RULE_TARGET_NOT_OFFERED_LABELS = defineMessages({
  node: {
    id: 'protocolBuilder.ruleEditor.targetNotOfferedNodeLabel',
    defaultMessage: 'Node (not offered in this rule set)',
    description:
      'The choice shown, and disabled, when a stored rule is about a node — a member of the interview network — and this rule set does not build node rules. Shown so the researcher can read what their rule targets.',
  },
  edge: {
    id: 'protocolBuilder.ruleEditor.targetNotOfferedEdgeLabel',
    defaultMessage: 'Edge (not offered in this rule set)',
    description:
      'The choice shown, and disabled, when a stored rule is about an edge — a relationship between two network members — and this rule set does not build edge rules.',
  },
  ego: {
    id: 'protocolBuilder.ruleEditor.targetNotOfferedEgoLabel',
    defaultMessage: 'Ego (not offered in this rule set)',
    description:
      'The choice shown, and disabled, when a stored rule is about the ego — the interview participant themselves — and this rule set cannot contain rules about the ego.',
  },
  interview: {
    id: 'protocolBuilder.ruleEditor.targetNotOfferedInterviewLabel',
    defaultMessage: 'Interview (not offered in this rule set)',
    description:
      'The choice shown, and disabled, when a stored rule compares a dynamic attribute of the interview and this rule set cannot contain rules about the interview.',
  },
}) satisfies Record<RuleTargetType, MessageDescriptor>;

/**
 * The targets on offer, plus the one this rule already has.
 *
 * A rule set offers only the targets that its rules can be about, and an import
 * or a change of a side panel's source can leave a rule about something else in
 * it — so a stored rule can hold a target that is not on the list. Left out, the radio group showed
 * nothing chosen over a rule that is pointed somewhere, and saved it back that
 * way. Shown and disabled, the researcher can read what the rule targets and
 * still has to choose again to change it.
 */
const ruleTargetOptions = (
  offered: readonly RuleTypeOption[],
  seeded: string,
  intl: IntlShape,
): readonly RuleTypeOption[] => {
  if (!isRuleTargetType(seeded)) return offered;
  if (offered.some((option) => option.value === seeded)) return offered;
  return [
    ...offered,
    {
      value: seeded,
      label: intl.formatMessage(RULE_TARGET_NOT_OFFERED_LABELS[seeded]),
      disabled: true,
    },
  ];
};

const asString = (value: FieldValue | undefined): string | undefined =>
  typeof value === 'string' && value.length > 0 ? value : undefined;

const seedRuleKind = (rule: RuleDraft): string | undefined => {
  const options = rule.options;
  if (options === undefined) return undefined;
  if (isEdgeCountRuleDraft(rule)) return COUNT_RULE;
  if (typeof options.type !== 'string' || options.type === '') return undefined;
  return typeof options.attribute === 'string' ? VARIABLE_RULE : TYPE_RULE;
};

const seedTarget = (rule: RuleDraft): string | undefined =>
  rule.type === '' ? undefined : rule.type;

const seedString = (rule: RuleDraft, key: string): string | undefined => {
  const value = rule.options?.[key];
  return typeof value === 'string' ? value : undefined;
};

/**
 * The `options` half of the rule, as the form reported it.
 *
 * A key whose value is `undefined` is not an answer. Dropping it is what keeps
 * a presence rule free of the `attribute` key that the completeness check and
 * the protocol schema use to tell the two rule shapes apart.
 */
const ruleOptionsFromValues = (
  value: FieldValue | undefined,
): Record<string, unknown> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }
  const { type, attribute, operator, function: chosen, ...rest } = value;
  const functionId = functionRuleValueOf(chosen)?.id;
  return {
    ...rest,
    ...(typeof type === 'string' ? { type } : {}),
    ...(typeof attribute === 'string' ? { attribute } : {}),
    ...(typeof operator === 'string' ? { operator } : {}),
    ...(functionId !== undefined && { function: functionId }),
  };
};

/**
 * The rule the form describes, without an identity.
 *
 * `getFormValues` reports only the fields that are currently RENDERED, which
 * is what makes the editor's branches load-bearing: a presence rule has no
 * `attribute` key at all, and an operator that needs no operand contributes no
 * `value`. `ruleKind` describes the shape rather than the rule, so it is not
 * carried across.
 *
 * The function that a rule compares is stored by its id: its parameters, which
 * the form contains too, belong to the owner's functions.
 *
 * The id belongs to the rule being edited rather than to the values on screen,
 * so it is joined on at the one place a rule leaves the editor — a check that
 * only reads the draft has no business minting one.
 */
const ruleDraftFromValues = (values: Record<string, FieldValue>): RuleDraft => {
  const type =
    typeof values[TARGET_FIELD] === 'string' ? values[TARGET_FIELD] : '';
  const { count, ...options } = ruleOptionsFromValues(values.options);
  if (type !== 'edge' || values[RULE_KIND_FIELD] !== COUNT_RULE) {
    return { type, options };
  }
  // A rule that counts edges holds what it counts, how the count is
  // compared and, for a comparison with a number, the number.
  return {
    type,
    options: {
      ...(typeof options.type === 'string' &&
        options.type !== ANY_EDGE_TYPE && { type: options.type }),
      count,
      ...(isEdgeCountComparison(count) &&
        edgeCountNeedsValue(count) &&
        typeof options.value === 'number' && { value: options.value }),
    },
  };
};

/** One of a draft's option ids, or `undefined` when it is not answered. */
const draftString = (
  rule: RuleDraft,
  key: 'type' | 'attribute' | 'operator',
): string | undefined => {
  const value = rule.options?.[key];
  return typeof value === 'string' && value !== '' ? value : undefined;
};

/**
 * The option values this draft names that its attribute does not offer.
 *
 * Asked of the whole draft rather than of the operand alone, because which
 * options exist is a question about the ATTRIBUTE the draft points at — read
 * live from the codebook, so an option a collaborator deletes while the dialog
 * is open is refused by the next save rather than by the next reload.
 */
const staleRuleOptions = (
  codebook: Readonly<Codebook>,
  rule: RuleDraft,
): OperandOptionProblem[] => {
  const target = isRuleTargetType(rule.type) ? rule.type : undefined;
  if (target === undefined) return [];
  const variables = ruleVariables(codebook, target, draftString(rule, 'type'));
  return operandOptionProblems(
    variables,
    draftString(rule, 'attribute'),
    draftString(rule, 'operator') ?? '',
    rule.options?.value,
  );
};

/**
 * The dates this draft compares against that its attribute can no longer
 * record. Asked of the whole draft for the same reason as the options above:
 * which dates exist is a question about the ATTRIBUTE, read live.
 */
const staleRuleDates = (
  codebook: Readonly<Codebook>,
  rule: RuleDraft,
): OperandDateProblem[] => {
  const target = isRuleTargetType(rule.type) ? rule.type : undefined;
  if (target === undefined) return [];
  const variables = ruleVariables(codebook, target, draftString(rule, 'type'));
  return operandDateProblems(
    variables,
    draftString(rule, 'attribute'),
    draftString(rule, 'operator') ?? '',
    rule.options?.value,
  );
};

/**
 * The numbers this draft compares against that its attribute can never reach.
 * Asked of the whole draft for the same reason as the options and dates above.
 */
const staleRuleNumbers = (
  codebook: Readonly<Codebook>,
  rule: RuleDraft,
): OperandNumberProblem[] => {
  const target = isRuleTargetType(rule.type) ? rule.type : undefined;
  if (target === undefined) return [];
  const variables = ruleVariables(codebook, target, draftString(rule, 'type'));
  return operandNumberProblems(
    variables,
    draftString(rule, 'attribute'),
    draftString(rule, 'operator') ?? '',
    rule.options?.value,
  );
};

/**
 * Why the operand is refused, in whichever of the two voices applies.
 *
 * A value that is not the SHAPE of an option — a boolean the v8 migration left
 * beside the string option it became — never was one of this attribute's
 * choices, so telling the researcher it is "no longer offered" would send them
 * looking through the option list for something that was never in it.
 *
 * The offending values are carried as a LIST rather than joined here: how
 * several of them read together is `Intl.ListFormat`'s answer, and it differs
 * by language.
 *
 * Each unusable value's noun phrase goes in as a message REFERENCE, not as a
 * phrase this function formatted. The list is interpolated into a sentence
 * that `FieldErrors` resolves when it renders, so a phrase chosen here would
 * be frozen in whatever language this ran in and read as English inside an
 * otherwise Spanish refusal. Same reason the date resolution below is carried
 * as a reference.
 */
const staleOptionsMessage = (
  problems: readonly OperandOptionProblem[],
): string => {
  const unusable = problems.flatMap((problem) =>
    problem.kind === 'unusableValue'
      ? [{ messageError: createMessageError(problem.describedAs) }]
      : [],
  );
  if (unusable.length > 0) {
    return createMessageError(messages.staleUnusableOptions, {
      list: { list: unusable },
    });
  }
  // A missing operand is quoted when it is text, in the quotation marks of the
  // language that the refusal is shown in, so the reason `"1"` was refused
  // against the option whose value is `1` is legible.
  const missing = problems.flatMap((problem) =>
    problem.kind === 'unknownOption' ? [problem.value] : [],
  );
  return createMessageError(messages.staleMissingOptions, {
    list: quotedNameListValue(missing),
  });
};

/**
 * Why a date operand is refused, in the voice of the control holding it.
 *
 * One sentence per problem, because the three send the researcher to different
 * places: the attribute records a different KIND of date now, the date is
 * outside the range it records at all, or the date is not one the calendar
 * has.
 *
 * None of them says the rule can never match, because beside a negating
 * operator that is untrue: `not` is satisfied by every answer that fails the
 * comparison, so a date the attribute cannot record makes such a rule match
 * every participant rather than none. Each states the fact and what to choose
 * instead, which is right whichever operator is above it.
 */
const staleDatesMessage = (problems: readonly OperandDateProblem[]): string => {
  const [problem] = problems;
  if (problem === undefined) return INVALID_OPERAND_MESSAGE;
  switch (problem.kind) {
    case 'wrongResolution':
      return createMessageError(messages.staleDateWrongResolution, {
        value: problem.value,
        // The noun phrase for the precision is a message of its own, carried
        // as a reference so it is chosen in the reader's language too.
        resolution: {
          messageError: createMessageError(
            dateResolutionMessages[problem.resolution],
          ),
        },
      });
    case 'impossibleDate':
      return createMessageError(messages.staleDateImpossible, {
        value: problem.value,
      });
    case 'outOfRange':
      return createMessageError(messages.staleDateOutOfRange, {
        value: problem.value,
      });
    default:
      return assertNoSuchDateProblem(problem);
  }
};

/**
 * Why a number operand is refused, in the voice of the control holding it.
 *
 * The two ranges are named rather than the fault: how many options there are
 * to select, and the scale a scalar attribute is read on, are what the
 * researcher has to choose inside.
 */
const unreachableNumbersMessage = (
  problems: readonly OperandNumberProblem[],
): string => {
  const [problem] = problems;
  if (problem === undefined) return INVALID_OPERAND_MESSAGE;
  switch (problem.kind) {
    case 'unreachableOptionCount':
      return createMessageError(messages.unreachableOptionCount, {
        optionCount: problem.optionCount,
      });
    case 'unreachableScale':
      return createMessageError(messages.unreachableScale, {
        min: String(problem.min),
        max: String(problem.max),
      });
    default:
      return assertNoSuchNumberProblem(problem);
  }
};

/**
 * What a rule set that cannot be about this target says, in whole sentences.
 *
 * One per target rather than a sentence built around the name of one: the
 * entity class is an internal token, and interpolating it produces "a ego".
 */
const TARGET_NOT_OFFERED_MESSAGES: Readonly<Record<RuleTargetType, string>> =
  Object.freeze({
    ego: createMessageError(messages.refuseTargetEgo),
    node: createMessageError(messages.refuseTargetNode),
    edge: createMessageError(messages.refuseTargetEdge),
    interview: createMessageError(messages.refuseTargetInterview),
  });

/** Why a function cannot be compared, by what the functions here may read. */
const FUNCTION_NOT_ALLOWED_MESSAGES: Readonly<Record<FunctionLimit, string>> =
  Object.freeze({
    interview: createMessageError(messages.refuseFunctionReadsStage),
    entity: createMessageError(messages.refuseFunctionReadsNoEntity),
    any: createMessageError(messages.refuseFunctionReadsOther),
  });

/** The control the researcher has to visit to supply each part of a rule. */
const RULE_PART_FIELDS: Readonly<Record<RulePart, string>> = Object.freeze({
  target: TARGET_FIELD,
  entityType: ENTITY_TYPE_FIELD,
  function: FUNCTION_FIELD,
  attribute: ATTRIBUTE_FIELD,
  operator: OPERATOR_FIELD,
  value: RULE_VALUE_FIELD,
});

/** Where one thing wrong with a rule is reported, and in what words. */
type RuleProblemPlacement = Readonly<{ field: string; message: string }>;

/**
 * What the DIALOG does with each thing that can be wrong with a rule.
 *
 * The row, the rule-set field and this dialog all read a draft through the
 * same `describeRule`, so a rule the list would mark as broken cannot be
 * finished from the editor that is holding it. Three hand-written checks used
 * to stand here instead, and a stale entity type was in none of them: the
 * dialog showed the dead reference, accepted "Finish and Close", and the row
 * it closed onto marked the rule broken a moment later.
 *
 * A total mapping over `RULE_PROBLEM_CODES` rather than a list of the codes
 * this dialog happens to know, for the same reason `RULE_PROBLEM_SUMMARIES` in
 * `ruleSet.ts` is one: a problem added to the description arrives here as a
 * typecheck failure rather than as a save nothing refuses.
 *
 * Only the placement is decided here, never whether a problem counts. The
 * words differ from the row's for one reason: the row addresses a researcher
 * looking at a list ("Edit or delete the rule"), and this addresses one
 * already standing in front of the control that holds it.
 */
const RULE_PROBLEM_PLACEMENTS: Readonly<
  Record<
    RuleProblemCode,
    (
      rule: RuleDraft,
      codebook: Readonly<Codebook>,
      functions: FunctionRuleReading | undefined,
    ) => RuleProblemPlacement
  >
> = Object.freeze({
  // Nothing on screen can say what this rule is about, so the question to
  // answer is the first one.
  unknownTarget: () => ({
    field: TARGET_FIELD,
    message: INCOMPLETE_RULE_MESSAGE,
  }),
  // A target this rule set is not allowed to be about. The radio group already
  // shows it as an option that cannot be chosen; this is what stops the rule
  // being finished while it is still selected.
  targetNotOffered: (rule) => {
    if (rule.type === FUNCTION_TARGET) {
      return { field: TARGET_FIELD, message: FUNCTION_NOT_OFFERED_MESSAGE };
    }
    return {
      field: TARGET_FIELD,
      message: isRuleTargetType(rule.type)
        ? TARGET_NOT_OFFERED_MESSAGES[rule.type]
        : INCOMPLETE_RULE_MESSAGE,
    };
  },
  // The parameters of the function that the rule compares were deleted: the
  // function is chosen again.
  missingFunction: () => ({
    field: FUNCTION_FIELD,
    message: MISSING_FUNCTION_MESSAGE,
  }),
  // The function, or one that its parameters read, reads something that is not
  // in reach of the rules here.
  functionNotAllowed: (rule, _codebook, functions) => {
    const id = rule.options?.function;
    const limit =
      typeof id === 'string' ? functions?.refusedBy?.(id) : undefined;
    return {
      field: FUNCTION_FIELD,
      message:
        limit === undefined
          ? INCOMPLETE_RULE_MESSAGE
          : FUNCTION_NOT_ALLOWED_MESSAGES[limit],
    };
  },
  missingEntityType: (rule) =>
    rule.type === 'ego'
      ? { field: TARGET_FIELD, message: MISSING_EGO_MESSAGE }
      : {
          field: ENTITY_TYPE_FIELD,
          message: missingEntityTypeMessage(draftString(rule, 'type')),
        },
  missingAttribute: (rule) => ({
    field: ATTRIBUTE_FIELD,
    message: missingAttributeMessage(draftString(rule, 'attribute')),
  }),
  // The attribute is a fine one to ask about; what it cannot be is compared.
  encryptedAttribute: (rule, codebook) => ({
    field: OPERATOR_FIELD,
    message:
      isRuleTargetType(rule.type) &&
      isDynamicRuleVariable(
        ruleVariable(
          ruleVariables(codebook, rule.type, draftString(rule, 'type')),
          draftString(rule, 'attribute'),
        ),
      )
        ? ENCRYPTED_DYNAMIC_ATTRIBUTE_MESSAGE
        : ENCRYPTED_ATTRIBUTE_MESSAGE,
  }),
  // The presence of the `attribute` KEY is what tells the two rule shapes
  // apart, here as everywhere else, and it decides which question the operator
  // was answering.
  invalidOperator: (rule) => ({
    field: OPERATOR_FIELD,
    message: Object.hasOwn(rule.options ?? {}, 'attribute')
      ? INVALID_OPERATOR_MESSAGE
      : INVALID_PRESENCE_OPERATOR_MESSAGE,
  }),
  invalidOperand: () => ({
    field: RULE_VALUE_FIELD,
    message: INVALID_OPERAND_MESSAGE,
  }),
  // A pattern operand the interview could not compile. It used to be checked
  // here and nowhere else, which meant a stored rule holding one was refused
  // only if the researcher happened to reopen that exact rule and submit it.
  invalidPattern: () => ({
    field: RULE_VALUE_FIELD,
    message: INVALID_REG_EXP_MESSAGE,
  }),
  // Both option problems name the VALUES they are about, which is the one
  // thing the row's summary cannot do from a list. Whether an operand is still
  // one of its attribute's options is the editor's question to ask at all: the
  // protocol schema checks the shape of a value and stops there on purpose,
  // because protocols already in the field name options a collaborator has
  // since renamed, and refusing to LOAD one would lock the researcher out of
  // the editor that could fix it (ruling on issue #1548).
  missingOption: (rule, codebook) => ({
    field: RULE_VALUE_FIELD,
    message: staleOptionsMessage(staleRuleOptions(codebook, rule)),
  }),
  unusableOption: (rule, codebook) => ({
    field: RULE_VALUE_FIELD,
    message: staleOptionsMessage(staleRuleOptions(codebook, rule)),
  }),
  // The same question asked of a date: which dates an attribute can record is
  // a property of ITS picker, so the refusal names the date and says what the
  // attribute records now.
  unusableDate: (rule, codebook) => ({
    field: RULE_VALUE_FIELD,
    message: staleDatesMessage(staleRuleDates(codebook, rule)),
  }),
  // And of a number: how many options there are to select, and the scale a
  // scalar attribute is read on, are both the attribute's, so the refusal
  // names the range the researcher has to choose inside.
  unusableNumber: (rule, codebook) => ({
    field: RULE_VALUE_FIELD,
    message: unreachableNumbersMessage(staleRuleNumbers(codebook, rule)),
  }),
  // Reported by the control that holds the gap rather than as a sentence about
  // the rule that names no control at all.
  incomplete: (rule) => ({
    field: RULE_PART_FIELDS[incompleteRulePart(rule) ?? 'target'],
    message: INCOMPLETE_RULE_MESSAGE,
  }),
  // No control on screen holds a rule's id, so the refusal lands on the first
  // question the rule answers. Unreachable from this dialog by construction —
  // it mints an id before it validates, so the draft it judges is the rule it
  // would save — and stated anyway, because the placement table is what stops
  // a problem being added to the description with nowhere to appear.
  missingId: () => ({ field: TARGET_FIELD, message: MISSING_ID_MESSAGE }),
  // Unreachable here for the same reason and by the same mechanism: this
  // dialog is told when the rule it opened shares its id with another, and
  // mints a fresh one before it validates — so the draft it judges is a rule
  // no other rule's id collides with. Stated anyway, because the table is
  // total.
  duplicateId: () => ({ field: TARGET_FIELD, message: MISSING_ID_MESSAGE }),
});

/**
 * Everything the editor can tell about a draft without leaving it, as the
 * refusal it becomes.
 *
 * Pure, and separate from the component, because it is the whole of what
 * "Finish and Close" decides: the dialog only hands it the values the fields
 * currently hold, the codebook as it now stands, and the targets the rule set
 * it belongs to may be about.
 *
 * Everything it decides comes from `describeRule`, which is the whole point:
 * the row, the rule-set field and this dialog read one description, so a rule
 * the list marks as broken cannot be finished from the editor holding it. A
 * pattern that will not compile used to be checked here and nowhere else, so
 * a stored rule carrying one was refused only if the researcher happened to
 * reopen that exact rule.
 */
export const ruleDraftRefusal = (
  rule: RuleDraft,
  codebook: Readonly<Codebook>,
  allowedTargets: readonly RuleTargetType[],
  {
    allowEncryptedAttributes = false,
    functions,
  }: Readonly<{
    allowEncryptedAttributes?: boolean;
    /** The owner's uses of functions, where function rules are offered. */
    functions?: FunctionRuleReading;
  }> = {},
): DialogFormErrors | undefined => {
  // One refusal, however many problems the rule has: the dialog focuses the
  // first control it names, and the researcher fixes them one at a time.
  const [problem] = describeRule({
    rule,
    codebook,
    targets: allowedTargets,
    allowEncryptedAttributes,
    ...(functions !== undefined && { functions }),
  }).problems;
  if (problem === undefined) return undefined;

  const { field, message } = RULE_PROBLEM_PLACEMENTS[problem.code](
    rule,
    codebook,
    functions,
  );
  return { fieldErrors: { [field]: message } };
};

/**
 * Clears every choice below the one that changed.
 *
 * Runs as an observer rather than in an onChange handler because the form
 * store owns `value`/`onChange` for every connected field.
 */
const useRuleCascade = (
  values: Record<(typeof RULE_CASCADE)[number], FieldValue | undefined>,
  emptyValue: FieldValue,
) => {
  const setFieldValue = useFormStore((state) => state.setFieldValue);
  const previous = useRef(values);

  useEffect(() => {
    const before = previous.current;
    previous.current = values;

    // A field leaving `undefined` is not a change to cascade from: it is
    // either the field registering with the value the rule was seeded with —
    // which happens for every field at once, and would otherwise wipe the rule
    // being opened — or a first choice, which has nothing below it to
    // invalidate yet.
    const changed = RULE_CASCADE.findIndex(
      (name) =>
        before[name] !== undefined && !isEqual(before[name], values[name]),
    );
    if (changed === -1) return;

    for (const name of RULE_CASCADE.slice(changed + 1)) {
      setFieldValue(name, undefined);
    }
    setFieldValue(RULE_VALUE_FIELD, emptyValue);
  }, [emptyValue, setFieldValue, values]);
};

/**
 * A rule's attribute list. Dynamic attributes have a group of their own, after
 * the other attributes; a list with none has no groups. In a conditional section of a
 * form, the answers on the form come first (`FormAnswerScopeProvider`).
 */
const useAttributeList = (
  variableOptions: readonly RuleVariableOption[],
):
  | Readonly<{ options: readonly RuleVariableOption[] }>
  | Readonly<{ groups: VariablePickerGroup[] }> => {
  const intl = useAppIntl();
  const scope = useFormAnswerScope();
  if (scope !== undefined) {
    return { groups: formAnswerGroups(variableOptions, scope, intl) };
  }
  const dynamic = variableOptions.filter((option) => option.dynamic === true);
  if (dynamic.length === 0) return { options: variableOptions };
  return {
    groups: [
      {
        id: 'attributes',
        label: intl.formatMessage(entityGroupMessages.attributes),
        options: variableOptions.filter((option) => option.dynamic !== true),
      },
      {
        id: 'dynamic-attributes',
        label: intl.formatMessage(attributeGroupMessages.dynamic),
        options: dynamic,
      },
    ].filter((group) => group.options.length > 0),
  };
};

/**
 * `options` with each dynamic attribute that the rules may not read, as
 * `refuses` says, marked as not available, with the reason.
 */
const withRefusedUnavailable = (
  options: readonly RuleVariableOption[],
  target: RuleTargetType | undefined,
  refuses: FunctionRuleSource['refuses'],
  intl: IntlShape,
): readonly RuleVariableOption[] =>
  target === undefined || refuses === undefined
    ? options
    : options.map((option) =>
        option.dynamic === true &&
        refuses(
          dynamicValueNameFor(
            target === 'interview'
              ? { kind: 'interviewDynamicAttribute', id: option.value }
              : { kind: 'dynamicAttribute', role: target, id: option.value },
          ),
        )
          ? { ...option, unavailableReason: readsEditedReason(intl) }
          : option,
      );

/** What the comparison of an attribute is asked as, under its control. */
const operatorHintOf = (
  { attributeId, operatorSubject, variableOptions }: BranchProps,
  plain: MessageDescriptor,
): MessageDescriptor => {
  if (operatorSubject !== 'encrypted') return plain;
  return variableOptions.some(
    ({ value, dynamic }) => value === attributeId && dynamic === true,
  )
    ? messages.encryptedDynamicOperatorHint
    : messages.encryptedOperatorHint;
};

type BranchProps = Readonly<{
  seed: RuleDraft;
  attributeId: string | undefined;
  operator: string | undefined;
  variableOptions: readonly RuleVariableOption[];
  operatorOptions: readonly RuleOperatorOption[];
  operatorSubject: RuleOperatorSubject;
  variableType: RuleAttributeType | undefined;
  variableChoices: readonly RuleChoiceOption[] | undefined;
  dateParameters: RuleDateParameters;
}>;

/** The words for choosing an attribute of the ego, and of the interview. */
const OWNER_WORDS = {
  ego: {
    label: messages.egoAttributeLabel,
    hint: messages.egoAttributeHint,
    empty: messages.egoAttributeEmpty,
    operatorHint: messages.egoOperatorHint,
    regExpHint: messages.egoRegExpHint,
  },
  interview: {
    label: messages.interviewAttributeLabel,
    hint: messages.interviewAttributeHint,
    empty: messages.interviewAttributeEmpty,
    operatorHint: messages.attributeOperatorHint,
    regExpHint: messages.attributeRegExpHint,
  },
} as const;

/**
 * The rule's questions about the ego or the interview, of which there is one:
 * which attribute, how it is compared, and with what.
 */
function OwnerRuleFields({
  owner,
  ...branch
}: BranchProps & Readonly<{ owner: keyof typeof OWNER_WORDS }>) {
  const {
    seed,
    attributeId,
    operator,
    variableOptions,
    operatorOptions,
    variableType,
    variableChoices,
    dateParameters,
  } = branch;
  const words = OWNER_WORDS[owner];
  const intl = useAppIntl();
  const attributeList = useAttributeList(variableOptions);
  return (
    <Section
      title={intl.formatMessage(messages.ruleStructureSection)}
      description={intl.formatMessage(messages.ruleStructureHint)}
    >
      <Field
        name={ATTRIBUTE_FIELD}
        label={intl.formatMessage(words.label)}
        hint={intl.formatMessage(words.hint)}
        component={VariablePickerField}
        {...attributeList}
        emptyMessage={intl.formatMessage(words.empty)}
        initialValue={seedString(seed, 'attribute')}
        required={intl.formatMessage(ruleEditorRequiredMessage)}
      />
      {attributeId !== undefined && (
        <Field
          name={OPERATOR_FIELD}
          label={intl.formatMessage(messages.operatorLabel)}
          hint={intl.formatMessage(operatorHintOf(branch, words.operatorHint))}
          component={NativeSelectField}
          placeholder={intl.formatMessage(messages.operatorPlaceholder)}
          options={[...operatorOptions]}
          initialValue={seedString(seed, 'operator')}
          required={intl.formatMessage(ruleEditorRequiredMessage)}
        />
      )}
      <RuleOperandField
        variableType={variableType}
        operator={operator}
        options={variableChoices}
        dateParameters={dateParameters}
        initialValue={seed.options?.value}
        regExpHint={intl.formatMessage(words.regExpHint)}
      />
    </Section>
  );
}

type EntityBranchProps = BranchProps &
  Readonly<{
    target: RuleEntityTarget;
    entityTypeId: string | undefined;
    ruleKind: string | undefined;
    /** Whether the rule may count edges (see `EdgeCountRulesProvider`). */
    offersCounts: boolean;
    /** How the count is compared, once chosen. */
    count: string | undefined;
  }>;

function EntityRuleFields({
  target,
  entityTypeId,
  ruleKind,
  offersCounts,
  count,
  ...branch
}: EntityBranchProps) {
  const {
    seed,
    attributeId,
    operator,
    variableOptions,
    operatorOptions,
    variableType,
    variableChoices,
    dateParameters,
  } = branch;
  // `rule.type` is the entity CLASS, so it is an internal token and never
  // display copy. Interpolating it produced "node Type" and "Choose an node
  // type…". Each heading and sentence is written out whole rather than
  // assembled from the token, because the indefinite article differs between
  // the two and a sentence built from fragments cannot be localised.
  const isNode = target === 'node';
  const intl = useAppIntl();
  const attributeList = useAttributeList(variableOptions);

  return (
    <>
      <Section
        title={intl.formatMessage(messages.ruleBasisSection)}
        disabled={entityTypeId === undefined}
      >
        <Field
          name={RULE_KIND_FIELD}
          label={intl.formatMessage(messages.ruleKindLabel)}
          hint={intl.formatMessage(messages.ruleKindHint)}
          component={RichSelectGroupField}
          options={[
            ...ruleKindOptions(target, intl, {
              counts: offersCounts,
              onlyCounts: entityTypeId === ANY_EDGE_TYPE,
            }),
          ]}
          initialValue={seedRuleKind(seed)}
          required={intl.formatMessage(ruleEditorRequiredMessage)}
        />
      </Section>

      {ruleKind === COUNT_RULE && entityTypeId !== undefined && (
        <Section title={intl.formatMessage(messages.edgeCountSection)}>
          <Field
            name={COUNT_FIELD}
            label={intl.formatMessage(messages.edgeCountLabel)}
            hint={intl.formatMessage(messages.edgeCountHint)}
            component={NativeSelectField}
            placeholder={intl.formatMessage(messages.operatorPlaceholder)}
            options={EdgeCountComparisons.map((comparison) => ({
              value: comparison,
              label: edgeCountComparisonText(comparison, intl),
            }))}
            initialValue={
              isEdgeCountComparison(seed.options?.count)
                ? seed.options.count
                : undefined
            }
            required={intl.formatMessage(ruleEditorRequiredMessage)}
          />
          {isEdgeCountComparison(count) && edgeCountNeedsValue(count) && (
            <Field
              name={RULE_VALUE_FIELD}
              label={intl.formatMessage(messages.edgeCountValueLabel)}
              component={WholeNumberValueField}
              min={0}
              initialValue={
                typeof seed.options?.value === 'number'
                  ? seed.options.value
                  : undefined
              }
              required={intl.formatMessage(ruleEditorRequiredMessage)}
            />
          )}
        </Section>
      )}

      {ruleKind === TYPE_RULE && entityTypeId !== undefined && (
        <Section title={intl.formatMessage(messages.presenceConditionSection)}>
          <Field
            name={OPERATOR_FIELD}
            label={intl.formatMessage(messages.operatorLabel)}
            hint={intl.formatMessage(messages.entityTypeOperatorHint)}
            component={RadioGroupField}
            options={[...operatorOptions]}
            initialValue={seedString(seed, 'operator')}
            required={intl.formatMessage(ruleEditorRequiredMessage)}
          />
        </Section>
      )}

      {ruleKind === VARIABLE_RULE && entityTypeId !== undefined && (
        <Section
          title={intl.formatMessage(messages.ruleStructureSection)}
          description={intl.formatMessage(messages.ruleStructureHint)}
        >
          <Field
            name={ATTRIBUTE_FIELD}
            label={intl.formatMessage(
              isNode
                ? messages.nodeAttributeLabel
                : messages.edgeAttributeLabel,
            )}
            hint={intl.formatMessage(messages.attributeHint)}
            component={VariablePickerField}
            {...attributeList}
            emptyMessage={intl.formatMessage(
              isNode
                ? messages.nodeAttributeEmpty
                : messages.edgeAttributeEmpty,
            )}
            initialValue={seedString(seed, 'attribute')}
            required={intl.formatMessage(ruleEditorRequiredMessage)}
          />
          {attributeId !== undefined && (
            <Field
              name={OPERATOR_FIELD}
              label={intl.formatMessage(messages.operatorLabel)}
              hint={intl.formatMessage(
                operatorHintOf(branch, messages.attributeOperatorHint),
              )}
              component={NativeSelectField}
              placeholder={intl.formatMessage(messages.operatorPlaceholder)}
              options={[...operatorOptions]}
              initialValue={seedString(seed, 'operator')}
              required={intl.formatMessage(ruleEditorRequiredMessage)}
            />
          )}
          <RuleOperandField
            variableType={variableType}
            operator={operator}
            options={variableChoices}
            dateParameters={dateParameters}
            initialValue={seed.options?.value}
            regExpHint={intl.formatMessage(messages.attributeRegExpHint)}
          />
        </Section>
      )}
    </>
  );
}

/** `functions` with the uses of a rule's function as they are written now. */
const withFunctionInForm = (
  functions: Functions,
  value: FunctionRuleValue | undefined,
): Functions => ({
  ...functions,
  ...(value !== undefined && functionRuleUses(value)),
});

/**
 * The rule's questions when it compares the result of a function: which
 * function, with its parameters, then the comparison, by the type of the
 * function's result, then what it compares with.
 */
function FunctionRuleFields({
  seed,
  source,
  chosen,
  operator,
}: Readonly<{
  seed: RuleDraft;
  source: FunctionRuleSource;
  /** The function in the form, with its parameters. */
  chosen: FunctionRuleValue | undefined;
  operator: string | undefined;
}>) {
  const intl = useAppIntl();
  const seeded = seedString(seed, 'function');
  const [initialFunction] = useState(() =>
    seeded === undefined
      ? undefined
      : storedFunctionRuleValue(seeded, source.functions),
  );
  // Known as soon as a function is chosen, before its parameters are.
  const use = chosen?.uses[chosen.id];
  const resultType =
    use === undefined ? undefined : FUNCTION_RESULT_TYPES[use.function];
  // A result that may come from an encrypted attribute can only be checked
  // for an answer: rules are checked without the participant's passphrase.
  const readsEncrypted =
    chosen !== undefined &&
    functionRuleReadingOf({
      ...source,
      functions: withFunctionInForm(source.functions, chosen),
    }).readsEncrypted?.(chosen.id) === true;
  const operatorOptions = useMemo(
    () =>
      resultType === undefined
        ? []
        : ruleOperatorOptions(
            readsEncrypted ? 'encrypted' : resultType,
            operator,
            intl,
          ).map((option) => ({
            ...option,
            label: functionOperatorText(option.value, intl),
          })),
    [intl, operator, resultType, readsEncrypted],
  );
  return (
    <Section
      title={intl.formatMessage(messages.functionSection)}
      description={intl.formatMessage(messages.functionSectionHint)}
    >
      <Field
        name={FUNCTION_FIELD}
        label={intl.formatMessage(messages.functionLabel)}
        component={FunctionRuleField}
        source={source}
        initialValue={initialFunction}
        required={intl.formatMessage(ruleEditorRequiredMessage)}
        custom={functionParametersValidation}
      />
      {resultType !== undefined && (
        <Field
          name={OPERATOR_FIELD}
          label={intl.formatMessage(messages.operatorLabel)}
          hint={intl.formatMessage(messages.functionOperatorHint)}
          component={NativeSelectField}
          placeholder={intl.formatMessage(messages.operatorPlaceholder)}
          options={operatorOptions}
          initialValue={seedString(seed, 'operator')}
          required={intl.formatMessage(ruleEditorRequiredMessage)}
        />
      )}
      {resultType !== undefined && (
        <RuleOperandField
          variableType={resultType}
          operator={operator}
          options={undefined}
          dateParameters={DEFAULT_DATE_PARAMETERS}
          initialValue={seed.options?.value}
          regExpHint={intl.formatMessage(messages.attributeRegExpHint)}
        />
      )}
    </Section>
  );
}

function RuleEditorFields({
  seed,
  ruleTypes,
  allowEncryptedAttributes,
  description,
}: Readonly<{
  seed: RuleDraft;
  ruleTypes: readonly RuleTypeOption[];
  allowEncryptedAttributes: boolean;
  description: ReactNode;
}>) {
  const codebook = useRuleCodebook();
  const stages = useRuleStages();
  // A codebook given for these rules holds the only types they may be
  // about, so the type is chosen from it and not from the protocol's.
  const givenCodebook = useHasGivenRuleCodebook();
  const hasProtocolHost = useHasProtocolBuilderHost() && !givenCodebook;
  const offersCounts = useOffersEdgeCountRules();
  const functionRules = useFunctionRules();
  const refuses = functionRules?.refuses;
  const dataFileRows = useDataFileRowAttributes();
  const intl = useAppIntl();
  const localize = useLocalizedText();
  const values = useFormValue(RULE_CASCADE);
  const count = asString(useFormValue([COUNT_FIELD])[COUNT_FIELD]);
  const target = isRuleTargetType(values[TARGET_FIELD])
    ? values[TARGET_FIELD]
    : undefined;
  const entityTypeId = asString(values[ENTITY_TYPE_FIELD]);
  const ruleKind = asString(values[RULE_KIND_FIELD]);
  const attributeId = asString(values[ATTRIBUTE_FIELD]);
  const operator = asString(values[OPERATOR_FIELD]);

  // Recomputed from the codebook on every snapshot, so a variable a
  // collaborator adds, renames or deletes while this dialog is open changes
  // what the controls below offer without the dialog being reopened.
  const derived = useMemo(() => {
    const variables =
      target === undefined ? {} : ruleVariables(codebook, target, entityTypeId);
    const variableType = ruleAttributeType(
      codebook,
      target,
      entityTypeId,
      attributeId,
    );
    return {
      // An attribute that the rows of a data file do not carry is listed as
      // not available, with the reason, where the rules read those rows.
      variableOptions: withUnmappedAttributesUnavailable(
        [
          ...withRefusedUnavailable(
            ruleVariableOptions(variables, intl),
            target,
            refuses,
            intl,
          ),
          ...(target === 'node'
            ? ruleLayoutOptions(
                codebook,
                stages,
                entityTypeId,
                attributeId,
                intl,
              )
            : []),
        ],
        dataFileRows,
        target,
        entityTypeId,
        intl,
      ),
      operatorSubject:
        variableType === 'layout'
          ? variableType
          : ruleOperatorSubject(variables, attributeId, {
              allowEncryptedAttributes,
            }),
      variableType,
      variableChoices: ruleVariableChoices(
        variables,
        attributeId,
        (label) => localize(label).text,
      ),
      dateParameters: ruleVariableDateParameters(variables, attributeId),
    };
  }, [
    allowEncryptedAttributes,
    attributeId,
    codebook,
    dataFileRows,
    entityTypeId,
    intl,
    localize,
    refuses,
    stages,
    target,
  ]);

  const entityTypeChoices = useMemo(
    () =>
      target === 'node' || target === 'edge'
        ? [
            ...(target === 'edge' && offersCounts
              ? [
                  {
                    value: ANY_EDGE_TYPE,
                    label: intl.formatMessage(edgeCountMessages.anyEdge),
                  },
                ]
              : []),
            // Only each type's name is offered here, so no shape image
            // is needed to draw one.
            ...ruleEntityTypeOptions(codebook, target, {}).map(
              ({ value, label }) => ({ value, label }),
            ),
          ]
        : [],
    [codebook, intl, offersCounts, target],
  );

  // The operator the rule HOLDS is part of the list, because a stored operator
  // the editor no longer offers has to be visible rather than left showing the
  // select's placeholder. Read from the field rather than from the seed, so it
  // goes when the cascade clears it.
  const operatorOptions = useMemo(
    () => ruleOperatorOptions(derived.operatorSubject, operator, intl),
    [derived.operatorSubject, intl, operator],
  );

  // The operator is part of the answer: a categorical attribute empties to an
  // empty selection when its options are compared and to no number at all when
  // they are counted, so a cascade that only knew the type parked a list in a
  // numeric control.
  const emptyValue = useMemo(
    () => emptyRuleValue(derived.variableType, operator),
    [derived.variableType, operator],
  );

  // Changing a parameter of the function keeps the comparison below it: only
  // another function clears it.
  const chosenFunction = functionRuleValueOf(values[FUNCTION_FIELD]);
  useRuleCascade(
    { ...values, [FUNCTION_FIELD]: chosenFunction?.id },
    emptyValue,
  );

  // The interview has only dynamic attributes, so a rule can be about it only
  // where the codebook has one. A stored rule about it is always shown.
  const offeredTypes = ruleTypes.filter(
    ({ value }) =>
      value !== 'interview' ||
      seed.type === 'interview' ||
      ruleVariableOptions(ruleVariables(codebook, 'interview', undefined))
        .length > 0,
  );

  const branchProps = {
    seed,
    attributeId,
    operator,
    variableOptions: derived.variableOptions,
    operatorOptions,
    operatorSubject: derived.operatorSubject,
    variableType: derived.variableType,
    variableChoices: derived.variableChoices,
    dateParameters: derived.dateParameters,
  };

  return (
    <>
      {/*
        Inside the form rather than passed to the dialog as its `description`,
        which would flatten these documentation links into an announcement the
        researcher cannot follow. As body copy they are ordinary links.
      */}
      <Section
        title={intl.formatMessage(messages.ruleTargetSection)}
        description={description}
      >
        <Field
          name={TARGET_FIELD}
          label={intl.formatMessage(messages.entityLabel)}
          hint={intl.formatMessage(messages.entityHint)}
          component={RadioGroupField}
          options={[
            ...ruleTargetOptions(offeredTypes, seedTarget(seed) ?? '', intl),
            // A rule that compares a function's result, where the owner's
            // functions can be read; a stored one stays readable elsewhere,
            // and is refused there.
            ...(functionRules !== undefined || seed.type === FUNCTION_TARGET
              ? [
                  {
                    value: FUNCTION_TARGET,
                    label: intl.formatMessage(messages.targetFunction),
                    ...(functionRules === undefined && { disabled: true }),
                  },
                ]
              : []),
          ]}
          initialValue={seedTarget(seed)}
          required={intl.formatMessage(ruleEditorRequiredMessage)}
        />
        {(target === 'node' || target === 'edge') && !hasProtocolHost && (
          // Outside a `ProtocolBuilder` (a node type's label condition, in
          // the codebook) there is no protocol read model for the type
          // picker to list, rename or create types through, so the types of
          // the codebook the rule set was given are a plain choice. Where
          // there is only one to choose, a new rule starts on it.
          <Field
            key={target}
            name={ENTITY_TYPE_FIELD}
            label={intl.formatMessage(
              target === 'node'
                ? messages.nodeTypeLabel
                : messages.edgeTypeLabel,
            )}
            hint={intl.formatMessage(
              target === 'node' ? messages.nodeTypeHint : messages.edgeTypeHint,
            )}
            component={NativeSelectField}
            options={entityTypeChoices}
            initialValue={
              seedString(seed, 'type') ??
              (target === seed.type && isEdgeCountRuleDraft(seed)
                ? ANY_EDGE_TYPE
                : entityTypeChoices.length === 1
                  ? entityTypeChoices[0]?.value
                  : undefined)
            }
            required={intl.formatMessage(ruleEditorRequiredMessage)}
          />
        )}
        {(target === 'node' || target === 'edge') && hasProtocolHost && (
          <Field
            name={ENTITY_TYPE_FIELD}
            label={intl.formatMessage(
              target === 'node'
                ? messages.nodeTypeLabel
                : messages.edgeTypeLabel,
            )}
            hint={intl.formatMessage(
              target === 'node' ? messages.nodeTypeHint : messages.edgeTypeHint,
            )}
            component={EntityTypePickerField}
            entityType={target}
            // A rule is about what the protocol already collects, so there is
            // nothing here to invent a type for — and this picker sits inside
            // a dialog inside a dialog, where a third one would be a stack
            // nobody can see out of. Architect refuses the same picker the
            // same affordance, in the same editor
            // (`Query/Rules/RuleEditor.tsx:788`, `allowCreation={false}`).
            allowCodebookEditing={false}
            initialValue={seedString(seed, 'type')}
            required={intl.formatMessage(ruleEditorRequiredMessage)}
          />
        )}
      </Section>

      {(target === 'ego' || target === 'interview') && (
        <OwnerRuleFields {...branchProps} owner={target} />
      )}
      {values[TARGET_FIELD] === FUNCTION_TARGET &&
        functionRules !== undefined && (
          <FunctionRuleFields
            seed={seed}
            source={functionRules}
            chosen={chosenFunction}
            operator={operator}
          />
        )}
      {(target === 'node' || target === 'edge') && (
        <EntityRuleFields
          {...branchProps}
          target={target}
          entityTypeId={entityTypeId}
          ruleKind={ruleKind}
          offersCounts={offersCounts}
          count={count}
        />
      )}
    </>
  );
}

/** The function that a rule compares, in the values of the rule's form. */
const functionInForm = (
  values: Readonly<Record<string, FieldValue>>,
): FunctionRuleValue | undefined => {
  const { options } = values;
  return isRecord(options) ? functionRuleValueOf(options.function) : undefined;
};

export type RuleEditorDialogProps = Readonly<{
  open: boolean;
  /** The rule as this editing session opened on it. */
  seed: RuleDraft;
  ruleTypes: readonly RuleTypeOption[];
  /**
   * What a rule in the set this was opened from may be ABOUT.
   *
   * Narrower than the schema's rule shapes and wider than `ruleTypes`: a set
   * that does not offer to BUILD edge rules is still one the schema lets an
   * edge rule sit in, while an ego rule inside a stage's node/edge filter is
   * one it refuses. Only the second is a refusal, so the two lists are
   * separate.
   */
  allowedTargets: readonly RuleTargetType[];
  /**
   * Whether this rule may compare an encrypted attribute's answers. Off unless
   * the set it was opened from says so; see `ruleSetAllowsEncryptedAttributes`.
   */
  allowEncryptedAttributes?: boolean;
  /**
   * Takes the finished rule, or REFUSES it.
   *
   * A caller that cannot accept the rule right now — a list that has stopped
   * being editable while this dialog was open — answers with the errors to
   * show instead, exactly as `DialogForm` documents for a save the host cannot
   * take. The dialog then stays open with the draft intact, and the session is
   * not recorded as saved.
   */
  /**
   * Whether another rule in the set this was opened from is already filed
   * under this rule's id.
   *
   * Only the set can answer it, and it decides one thing: whether the id this
   * session commits is the one it opened with. Passed rather than derived
   * because this dialog is handed one rule, never the set around it.
   */
  idIsShared?: boolean;
  onSave: (rule: RuleDraft) => void | DialogFormErrors;
  onCancel: () => void;
  finalFocus?: DialogFormProps['finalFocus'];
  /** Matches an existing list row to this dialog for its shared morph. */
  layoutId?: DialogFormProps['layoutId'];
}>;

/**
 * The rule editor: one `DialogForm` whose fields are the parts of a rule.
 *
 * Nothing about the dialog itself is written here. `DialogForm` owns the
 * separate form store, the confirmation before a dirty draft is discarded, the
 * guard against a second submit while one is in flight, and the shared-element
 * morph out of the row this was opened from — so this file is only the
 * questions a rule is made of, and what it means for one to be unanswered.
 *
 * Every control is connected to that store, so a rule the researcher has not
 * finished cannot be saved and the control that is missing says so itself —
 * before this, the fields ran their own validation, which could only ever be
 * shown for a field that had already been edited, so `required` was invisible
 * on precisely the untouched fields it exists for, and the refusal arrived as
 * a modal that named none of them.
 *
 * The codebook reaches every control through the package's protocol read
 * model, never as a prop and never through a host selector.
 */
export default function RuleEditorDialog({
  open,
  seed,
  ruleTypes,
  allowedTargets,
  allowEncryptedAttributes = false,
  idIsShared = false,
  onSave,
  onCancel,
  finalFocus,
  layoutId,
}: RuleEditorDialogProps) {
  /**
   * Whether this editing session ended by saving.
   *
   * `DialogForm` reports one close, however it was reached, while the list
   * this opens from has two answers for it: a saved rule has already been
   * handed over and the list closes the editor by taking the row out of
   * editing, whereas a dismissal has to discard that row. Cancelling after a
   * save would throw away the rule that had just been committed. A session is
   * one mount — the list keys each one — so this records the session's outcome
   * rather than a running state.
   */
  const saved = useRef(false);

  const intl = useAppIntl();

  // The codebook as it now stands, read through a getter so the check below
  // stays live without giving the validator a new identity on every revision
  // that reaches it. Same reason `useRuleSetValidation` does it: a codebook
  // edit committed elsewhere has to reach a dialog that is already open.
  const currentCodebook = useRuleCodebook();

  /**
   * Everything the editor can tell about a draft without leaving it, run after
   * every field has validated itself. Every answer names a control, because
   * each is about one: a rule the researcher cannot save is never a general
   * fault with the draft, it is a specific thing that is missing or wrong.
   *
   * The draft is read through the same `describeRule` the rule's own row reads
   * it through, so the two cannot disagree about whether a rule is broken —
   * which is what let a rule pointed at a deleted entity type be saved from
   * here and marked broken by the row a moment later.
   */
  const functionRules = useFunctionRules();
  const judgeAgainst = useLatest({
    codebook: currentCodebook,
    targets: allowedTargets,
    allowEncryptedAttributes,
    functionRules,
  });

  /**
   * The id this session's rule will be filed under, decided once so the draft
   * the dialog validates is the rule it would save.
   *
   * A new rule arrives with the id the list gave it, and a stored rule keeps
   * its own. A rule with no id, or with one another rule in the same set is
   * already filed under, is given a new one: `findDuplicateProtocolObjectIds`
   * refuses a protocol holding one id twice, and nothing on screen asks for an
   * id, so there would be no control to answer. That happens only because the
   * researcher opened this rule and saved it.
   */
  const ruleId = useRef<string | undefined>(undefined);
  ruleId.current ??=
    (idIsShared ? undefined : rowId(seed)) ?? createProtocolObjectId();

  const validate = useCallback(
    (values: Record<string, FieldValue>): DialogFormErrors | undefined => {
      const current = judgeAgainst();
      return ruleDraftRefusal(
        { id: ruleId.current, ...ruleDraftFromValues(values) },
        current.codebook,
        current.targets,
        {
          allowEncryptedAttributes: current.allowEncryptedAttributes,
          ...(current.functionRules !== undefined && {
            functions: functionRuleReadingOf({
              ...current.functionRules,
              functions: withFunctionInForm(
                current.functionRules.functions,
                functionInForm(values),
              ),
            }),
          }),
        },
      );
    },
    [judgeAgainst],
  );

  const handleSubmit = useCallback(
    (values: Record<string, FieldValue>): DialogFormErrors | undefined => {
      const rule: RuleDraft = {
        id: ruleId.current,
        ...ruleDraftFromValues(values),
      };
      const refused = onSave(rule);
      // Recorded only once the rule has actually been taken. Marking a refused
      // save as this session's outcome would leave the editor with no way out:
      // `handleClose` swallows every dismissal that follows one.
      if (refused !== undefined) return refused;
      // The function that the rule compares, and its parameters, reach the
      // owner with the rule, never before it: a rule that is cancelled
      // changes nothing of the owner's functions.
      const chosen =
        rule.type === FUNCTION_TARGET ? functionInForm(values) : undefined;
      const uses = chosen === undefined ? undefined : functionRuleUses(chosen);
      if (
        uses !== undefined &&
        Object.entries(uses).some(
          ([id, use]) => !isEqual(functionRules?.functions[id], use),
        )
      ) {
        functionRules?.add?.(uses);
      }
      saved.current = true;
      return undefined;
    },
    [functionRules, onSave],
  );

  const handleClose = useCallback(() => {
    if (saved.current) return;
    onCancel();
  }, [onCancel]);

  return (
    <DialogForm
      open={open}
      onClose={handleClose}
      title={intl.formatMessage(messages.title)}
      formId={RULE_EDITOR_FORM_ID}
      validate={validate}
      onSubmit={handleSubmit}
      submitLabel={intl.formatMessage(messages.submit)}
      size="editor"
      finalFocus={finalFocus}
      layoutId={layoutId}
    >
      <RuleEditorFields
        seed={seed}
        ruleTypes={ruleTypes}
        allowEncryptedAttributes={allowEncryptedAttributes}
        description={intl.formatMessage(messages.description, descriptionTags)}
      />
    </DialogForm>
  );
}

/**
 * The links inside the dialog's description.
 *
 * Tags inside the sentence rather than markup around fragments of it, so a
 * translator moves the whole clause and the link text with it. Defined once at
 * module level: a tag function written inline is a component defined during
 * render, and would remount its link on every render.
 */
const descriptionTags = {
  skipLogic: (chunks: ReactNode) => (
    <NativeLink
      key="skipLogic"
      href={protocolAuthoringLinks.skipLogic}
      target="_blank"
      rel="noopener noreferrer"
    >
      {chunks}
    </NativeLink>
  ),
  networkFiltering: (chunks: ReactNode) => (
    <NativeLink
      key="networkFiltering"
      href={protocolAuthoringLinks.networkFiltering}
      target="_blank"
      rel="noopener noreferrer"
    >
      {chunks}
    </NativeLink>
  ),
};

/**
 * The refusals this dialog shows, encoded rather than formatted.
 *
 * They cross `DialogForm`'s string-only `fieldErrors` contract on their way to
 * the control that holds the fault, and `FieldErrors` decodes them where they
 * are rendered — which also puts a standing refusal into the reader's new
 * language when they change it, without the researcher having to submit again.
 */
const INVALID_REG_EXP_MESSAGE = createMessageError(messages.refuseRegExp);
const INCOMPLETE_RULE_MESSAGE = createMessageError(messages.refuseIncomplete);
const MISSING_ID_MESSAGE = createMessageError(messages.refuseMissingId);
const MISSING_FUNCTION_MESSAGE = createMessageError(
  messages.refuseMissingFunction,
);
const FUNCTION_NOT_OFFERED_MESSAGE = createMessageError(
  messages.refuseFunctionNotOffered,
);

/**
 * A reference the codebook has lost, named rather than described.
 *
 * "a type that is no longer in the codebook" leaves the researcher comparing
 * the rule against the codebook to work out which one; the id is what the
 * control beside this is showing, so it is what the sentence says.
 */
const missingEntityTypeMessage = (typeId: string | undefined): string =>
  typeId === undefined
    ? createMessageError(messages.refuseMissingEntityTypeUnnamed)
    : createMessageError(messages.refuseMissingEntityType, { typeId });

const missingAttributeMessage = (attributeId: string | undefined): string =>
  attributeId === undefined
    ? createMessageError(messages.refuseMissingAttributeUnnamed)
    : createMessageError(messages.refuseMissingAttribute, { attributeId });

const ENCRYPTED_ATTRIBUTE_MESSAGE = createMessageError(
  messages.refuseEncryptedAttribute,
);
const ENCRYPTED_DYNAMIC_ATTRIBUTE_MESSAGE = createMessageError(
  messages.refuseEncryptedDynamicAttribute,
);
const MISSING_EGO_MESSAGE = createMessageError(messages.refuseMissingEgo);
const INVALID_OPERATOR_MESSAGE = createMessageError(
  messages.refuseInvalidOperator,
);
const INVALID_PRESENCE_OPERATOR_MESSAGE = createMessageError(
  messages.refuseInvalidPresenceOperator,
);
// Says what the value IS rather than what the rule will do, for the reason
// `staleDatesMessage` gives: beside a negating operator a value that can never
// be compared makes the rule match every participant, not none of them.
const INVALID_OPERAND_MESSAGE = createMessageError(
  messages.refuseInvalidOperand,
);
