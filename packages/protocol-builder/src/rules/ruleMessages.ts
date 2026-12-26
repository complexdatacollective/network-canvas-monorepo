import { defineMessage, defineMessages } from '@codaco/app-i18n/messages';
import type { IntlShape, MessageDescriptor } from '@codaco/app-i18n/messages';
import type { DateFormat } from '@codaco/protocol-validation';

import type { RuleTargetType } from './ruleCodebook.ts';

/**
 * The rule copy that more than one module renders.
 *
 * A message id may be declared in exactly one file — `extractMessages` throws
 * on a second declaration — so copy two modules both say lives here rather
 * than in either of them. Both sets below are genuinely shared:
 *
 * - the date-resolution names are the words the row (`ruleDescription.ts`) and
 *   the editor (`RuleEditorDialog.tsx`) both use for what a date attribute
 *   records;
 * - the rule-sentence subjects are the same phrase read twice, once as plain
 *   text for a host printing a protocol out (`ruleDescription.ts`) and once as
 *   markup in the editable list (`RulePreview.tsx`). One phrase, so a
 *   translator moves the entity and the attribute around the connecting word
 *   once and both readings follow.
 *
 * Filed under the `ruleDescription` area, which owns the vocabulary a rule is
 * read back in.
 */

/** How a date attribute records an answer, in the researcher's own words. */
export const dateResolutionMessages = defineMessages({
  full: {
    id: 'protocolBuilder.ruleDescription.dateResolutionFull',
    defaultMessage: 'a full date',
    description:
      'Noun phrase naming the precision a date attribute records answers at: a day, a month and a year together. Interpolated into a sentence about a rule that compares against a date, so it reads as the object of "answered with".',
  },
  month: {
    id: 'protocolBuilder.ruleDescription.dateResolutionMonth',
    defaultMessage: 'a month and a year',
    description:
      'Noun phrase naming the precision a date attribute records answers at: a month and a year, with no day. Interpolated into a sentence about a rule that compares against a date, so it reads as the object of "answered with".',
  },
  year: {
    id: 'protocolBuilder.ruleDescription.dateResolutionYear',
    defaultMessage: 'a year',
    description:
      'Noun phrase naming the precision a date attribute records answers at: a year alone. Interpolated into a sentence about a rule that compares against a date, so it reads as the object of "answered with".',
  },
}) satisfies Record<DateFormat, MessageDescriptor>;

/**
 * The subject of a rule sentence — what the rule is about, and which of its
 * attributes it asks about.
 *
 * Whole phrases with both parts named, never a connecting word concatenated
 * onto a label: "Person where Age" and "Participant has EgoName" put the entity, the
 * connector and the attribute in an order English happens to use, and a
 * translator has to be free to move all three.
 *
 * `entity` is the researcher's own name for a node type, an edge type, or the
 * ego — the focal participant of the interview. `attribute` is their own name
 * for one of that entity's variables. Neither is translated: both come out of
 * the protocol's codebook.
 */
const ruleSubjectMessages = defineMessages({
  alterAttribute: {
    id: 'protocolBuilder.ruleDescription.subjectAlterAttribute',
    defaultMessage: '{entity} where {attribute}',
    description:
      'Subject of a sentence reading a rule back to a researcher, for a rule about a node or an edge, or about the interview itself, rather than about the ego (the interview participant). entity is the codebook name of the node or edge type, or the word for the interview, as in “Interview where”; attribute is the codebook name of the variable the rule asks about. A comparison follows.',
  },
  egoAttribute: {
    id: 'protocolBuilder.ruleDescription.subjectEgoAttribute',
    defaultMessage: '{entity} has {attribute}',
    description:
      'Subject of a sentence reading a rule back to a researcher, for a rule about the ego — the interview participant themselves. entity is the word for the ego; attribute is the codebook name of the ego variable the rule asks about. A comparison follows.',
  },
  alterAttributeUnknownEntity: {
    id: 'protocolBuilder.ruleDescription.subjectAlterAttributeUnknownEntity',
    defaultMessage: 'where {attribute}',
    description:
      'The same subject as subjectAlterAttribute, for a broken rule that never said what it is about, so there is no entity to name. attribute is the codebook name of the variable the rule asks about. A comparison follows.',
  },
  egoAttributeUnknownEntity: {
    id: 'protocolBuilder.ruleDescription.subjectEgoAttributeUnknownEntity',
    defaultMessage: 'has {attribute}',
    description:
      'The same subject as subjectEgoAttribute, for a broken rule that never said what it is about, so there is no entity to name. attribute is the codebook name of the ego variable the rule asks about. A comparison follows.',
  },
  alterPlacedInLayout: {
    id: 'protocolBuilder.ruleDescription.subjectAlterPlacedInLayout',
    defaultMessage: '{entity} placed in the {attribute} layout',
    description:
      'The whole of a sentence reading a rule back to a researcher, for a rule that matches the nodes of a type that the participant has placed on a canvas that uses a layout. A layout is a named set of node positions. entity is the codebook name of the node type; attribute is the codebook name of the layout. Nothing follows.',
  },
  alterNotPlacedInLayout: {
    id: 'protocolBuilder.ruleDescription.subjectAlterNotPlacedInLayout',
    defaultMessage: '{entity} not placed in the {attribute} layout',
    description:
      'The whole of a sentence reading a rule back to a researcher, for a rule that matches the nodes of a type that the participant has not placed on a canvas that uses a layout. A layout is a named set of node positions. entity is the codebook name of the node type; attribute is the codebook name of the layout. Nothing follows.',
  },
});

/**
 * Whether a rule asks only whether a node has been placed in a layout: a node
 * rule whose attribute is a layout of the codebook, compared by whether it has
 * an answer. Its answer is the node's position, so the subject says the whole
 * rule ("Person placed in the Home layout") and no comparison follows.
 */
export const isLayoutPlacementRule = (
  rule: Readonly<{
    isEgo: boolean;
    hasEntity: boolean;
    attributeType: string | undefined;
    operatorId: string | undefined;
  }>,
): boolean =>
  !rule.isEgo &&
  rule.hasEntity &&
  rule.attributeType === 'layout' &&
  (rule.operatorId === 'EXISTS' || rule.operatorId === 'NOT_EXISTS');

/**
 * The subject of a rule sentence that names an attribute, chosen once for the
 * plain sentence (`ruleDescription.ts`) and the markup (`RulePreview.tsx`).
 */
export const ruleSubjectMessage = (
  rule: Readonly<{
    isEgo: boolean;
    hasEntity: boolean;
    attributeType: string | undefined;
    operatorId: string | undefined;
  }>,
): MessageDescriptor => {
  if (isLayoutPlacementRule(rule)) {
    return rule.operatorId === 'EXISTS'
      ? ruleSubjectMessages.alterPlacedInLayout
      : ruleSubjectMessages.alterNotPlacedInLayout;
  }
  if (!rule.hasEntity) {
    return rule.isEgo
      ? ruleSubjectMessages.egoAttributeUnknownEntity
      : ruleSubjectMessages.alterAttributeUnknownEntity;
  }
  return rule.isEgo
    ? ruleSubjectMessages.egoAttribute
    : ruleSubjectMessages.alterAttribute;
};

const targetMessages = defineMessages({
  node: {
    id: 'protocolBuilder.ruleSet.targetNode',
    defaultMessage: 'Node - match a node type or one of its attributes.',
    description:
      'Choice offered when a researcher starts a rule: the rule will be about a node — a member of the interview network — either that a node of some type exists at all, or that one of its attributes has a particular value.',
  },
  edge: {
    id: 'protocolBuilder.ruleSet.targetEdge',
    defaultMessage: 'Edge - match an edge type or one of its attributes.',
    description:
      'Choice offered when a researcher starts a rule: the rule will be about an edge — a relationship between two network members — either that an edge of some type exists at all, or that one of its attributes has a particular value.',
  },
  ownNode: {
    id: 'protocolBuilder.ruleSet.conditionTargetNode',
    defaultMessage: 'Node - compare one of the attributes of the node.',
    description:
      'Choice offered when a researcher starts a rule for a case of conditional text, of a conditional section or of a dynamic attribute: the rule compares an attribute of the node (network member) that the text refers to.',
  },
  edgeOfNode: {
    id: 'protocolBuilder.ruleSet.conditionTargetNodeEdges',
    defaultMessage:
      'Edge - match an edge that the node has, or one of its attributes.',
    description:
      'Choice offered when a researcher starts a rule for a case of conditional text, of a conditional section or of a dynamic attribute: the rule is about the edges (relationships) that join the node that the text refers to with other nodes, either that it has an edge of some type at all, or that an attribute of such an edge has a particular value.',
  },
  ownEdge: {
    id: 'protocolBuilder.ruleSet.conditionTargetOwnEdge',
    defaultMessage: 'Edge - compare one of the attributes of the edge.',
    description:
      'Choice offered when a researcher starts a rule for a case of text that refers to one edge (a relationship between two network members): the rule compares an attribute of that edge.',
  },
  ego: {
    id: 'protocolBuilder.ruleSet.targetEgo',
    defaultMessage: 'Ego - compare one of the attributes of the ego.',
    description:
      'Choice offered when a researcher starts a rule: the rule compares an attribute recorded for the ego, which is the term of social network analysis for the person being interviewed.',
  },
  interview: {
    id: 'protocolBuilder.ruleSet.targetInterview',
    defaultMessage:
      'Interview - compare one of the attributes of the interview.',
    description:
      'Choice offered when a researcher starts a rule: the rule compares an attribute of the interview itself, which belongs to no node, edge or participant. It is a dynamic attribute, which the codebook defines and which is worked out during the interview, or a contextual attribute, which is a value that Network Canvas supplies, such as Today’s date.',
  },
});

/** One choice of what a rule is about, as the rule editor offers it. */
export type RuleTypeOption = Readonly<{
  label: string;
  value: RuleTargetType;
  /** Shown so a stored target is visible, but not offered as a choice. */
  disabled?: boolean;
}>;

/**
 * What the rule editor offers a rule to be about, for `targets`. The words for
 * a node and an edge say what the rules are checked against: the network, for
 * skip logic and filters, or one node or one edge, for the rules of a case.
 */
export const ruleTypeOptions = (
  targets: readonly RuleTargetType[],
  checkedAgainst: 'network' | 'node' | 'edge',
  intl: IntlShape,
): readonly RuleTypeOption[] => {
  const labels = {
    ...targetMessages,
    ...(checkedAgainst !== 'network' && {
      node: targetMessages.ownNode,
      edge:
        checkedAgainst === 'edge'
          ? targetMessages.ownEdge
          : targetMessages.edgeOfNode,
    }),
  };
  return targets.map((value) => ({
    value,
    label: intl.formatMessage(labels[value]),
  }));
};

/**
 * What an unanswered control inside the rule editor says.
 *
 * Fresco's built-in required copy addresses a participant mid-interview. A
 * protocol is authored by a researcher, so the rule is stated instead. Shared
 * because the dialog and the operand control it renders are one form, and the
 * same unanswered question has to read the same way wherever it sits.
 */
export const ruleEditorRequiredMessage = defineMessage({
  id: 'protocolBuilder.ruleEditor.required',
  defaultMessage: 'This field is required.',
  description:
    'Shown under any unanswered control in the rule editor when the researcher tries to finish the rule. Addresses the researcher authoring the protocol, not a participant answering it.',
});
