import {
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from 'react';

import {
  createMessageError,
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import Field from '@codaco/fresco-ui/form/Field/Field';
import BooleanField from '@codaco/fresco-ui/form/fields/Boolean';
import RadioGroupField from '@codaco/fresco-ui/form/fields/RadioGroup';
import { useFormValue } from '@codaco/fresco-ui/form/hooks/useFormValue';
import { FormStoreContext } from '@codaco/fresco-ui/form/store/formStoreProvider';
import Section from '@codaco/fresco-ui/Section';
import { NODE_TYPE_SORT_KEY } from '@codaco/protocol-validation';
import {
  edgeTypeAllowsAnyPair,
  type FocalRole,
  isDirectedEdgeType,
  oneToManyRepeatsPairs,
} from '@codaco/protocol-validation/edge-type-rules';

import type { EdgeRulesCodebook } from '../../../codebook/edgeTypeDraft.ts';
import {
  NodeTypeChip,
  NodeTypeListPickerField,
} from '../../../fields/EntityTypePickerField.tsx';
import {
  PromptTextField,
  PromptTextPreview,
} from '../../../fields/PromptTextField.tsx';
import type {
  RowEditorProps,
  RowPreviewProps,
  RowSaveOutcome,
  RowValues,
} from '../../../form/rowDialog.tsx';
import SortRulesSection from '../../../sections/prompts/SortRulesSection.tsx';
import PromptsSection from '../../../sections/PromptsSection.tsx';
import { fitSortRulesToNodeTypes } from '../../../sections/subject-picker/subjectReset.ts';
import { useProtocolContext } from '../../../state/protocolContext.ts';
import { censusMessages } from '../../dyad-census/sections/censusMessages.ts';
import {
  useCodebookNodeTypes,
  useNewPromptNodeTypes,
} from '../../dyad-census/sections/censusNodeTypes.ts';
import EdgeTypeSection, {
  CREATE_EDGE_FIELD,
  missingEdgeTypeIssue,
} from '../../dyad-census/sections/EdgeTypeSection.tsx';
import { binMessages } from '../../ordinal-bin/sections/binMessages.ts';
import {
  cascadeOneToManySelection,
  fitOneToManySelection,
  type OneToManyConnection,
  oneToManyCandidates,
  type OneToManySelection,
  type OneToManySide,
  oneToManyTypesWithoutPartner,
  oneToManyUnavailability,
} from './oneToManyConnection.ts';
import {
  connectionDirection,
  type ConnectionDirection,
  OneToManyConnectionLine,
  OneToManyDiagram,
} from './OneToManyDiagram.tsx';
import { removeAfterConsiderationMessages } from './removeAfterConsiderationMessages.ts';
import {
  type EntityTypeNames,
  useEntityTypeNames,
} from './useEntityTypeNames.ts';

/**
 * What only a One-to-Many Dyad Census says. The words it shares with the rest
 * of the census family are in `censusMessages`.
 */
const messages = defineMessages({
  placeholder: {
    id: 'protocolBuilder.censusPrompts.oneToManyPlaceholder',
    defaultMessage: 'Enter text for the prompt here...',
    description:
      'Placeholder shown in the empty box where a researcher writes a One-to-Many Dyad Census prompt. The trailing dots are an ellipsis written as three full stops.',
  },
  connectionTitle: {
    id: 'protocolBuilder.censusPrompts.oneToManyConnectionTitle',
    defaultMessage: 'Edges created by this prompt',
    description:
      'Heading of the group in the One-to-Many Dyad Census prompt dialog where the researcher chooses the edge type that the prompt creates and the node types at each end of the edges.',
  },
  connectionDescription: {
    id: 'protocolBuilder.censusPrompts.oneToManyConnectionDescription',
    defaultMessage:
      'Choose the edge type that this prompt creates, and the types of the nodes that it connects.',
    description:
      'Description of the group in the One-to-Many Dyad Census prompt dialog where the researcher chooses the edge type that the prompt creates and the node types at each end of the edges.',
  },
  roleLabel: {
    id: 'protocolBuilder.censusPrompts.oneToManyRoleLabel',
    defaultMessage: 'Is the focal node the source or the target?',
    description:
      'Label of the two-answer control in the One-to-Many Dyad Census prompt dialog, shown only when the chosen edge type is directed. The focal node is the node that is shown to the participant, one at a time. The two answers are “The Source” and “The Target”.',
  },
  roleHint: {
    id: 'protocolBuilder.censusPrompts.oneToManyRoleHint',
    defaultMessage:
      'The “{edgeType}” edge type is directed, which means it has a source and a target. The focal node is the node that is shown, and the listed nodes are the nodes that the participant selects from.',
    description:
      'Guidance under the control that decides whether the focal node is the source or the target of a directed edge, in the One-to-Many Dyad Census prompt dialog. edgeType is the name of the chosen edge type, shown between curly quotation marks.',
  },
  roleSource: {
    id: 'protocolBuilder.censusPrompts.oneToManyRoleSource',
    defaultMessage: 'The Source',
    description:
      'Answer to “Is the focal node the source or the target?” in the One-to-Many Dyad Census prompt dialog, shown in bold above its explanation. With this answer, each edge goes from the focal node to a node that the participant selects.',
  },
  roleSourceDescription: {
    id: 'protocolBuilder.censusPrompts.oneToManyRoleSourceDescription',
    defaultMessage:
      'Edges are created <em>from</em> the focal node <em>to</em> the nodes highlighted in the list.',
    description:
      'Explanation shown under the answer “The Source” in the One-to-Many Dyad Census prompt dialog. The em tags mark the two words that give the direction of the edges, and are shown in italics. Keep each tag around the word that carries that meaning. The nodes highlighted in the list are the nodes that the participant has selected.',
  },
  roleTarget: {
    id: 'protocolBuilder.censusPrompts.oneToManyRoleTarget',
    defaultMessage: 'The Target',
    description:
      'Answer to “Is the focal node the source or the target?” in the One-to-Many Dyad Census prompt dialog, shown in bold above its explanation. With this answer, each edge goes from a node that the participant selects to the focal node.',
  },
  roleTargetDescription: {
    id: 'protocolBuilder.censusPrompts.oneToManyRoleTargetDescription',
    defaultMessage:
      'Edges are created <em>to</em> the focal node <em>from</em> the nodes highlighted in the list.',
    description:
      'Explanation shown under the answer “The Target” in the One-to-Many Dyad Census prompt dialog. The em tags mark the two words that give the direction of the edges, and are shown in italics. Keep each tag around the word that carries that meaning. The nodes highlighted in the list are the nodes that the participant has selected.',
  },
  roleTypes: {
    id: 'protocolBuilder.censusPrompts.oneToManyRoleTypes',
    defaultMessage:
      'Focal node types: {focalTypes}. Listed node types: {listedTypes}.',
    description:
      'Shown under each answer to “Is the focal node the source or the target?” in the One-to-Many Dyad Census prompt dialog. It names the node types that can be focal and the node types that can be listed with that answer. focalTypes and listedTypes are lists of node type names.',
  },
  focalTypesLabel: {
    id: 'protocolBuilder.censusPrompts.oneToManyFocalTypesLabel',
    defaultMessage:
      '{count, plural, one {Focal node type} other {Focal node types}}',
    description:
      'Label of the focal end of the diagram in the One-to-Many Dyad Census prompt dialog. When the codebook has several node types, it labels a list of node types that the researcher ticks. count is the number of node types in the codebook.',
  },
  focalTypesHint: {
    id: 'protocolBuilder.censusPrompts.oneToManyFocalTypesHint',
    defaultMessage:
      '{count, plural, one {Nodes of this type are shown one at a time.} other {Nodes of these types are shown one at a time.}}',
    description:
      'Guidance under the label of the focal end of the diagram in the One-to-Many Dyad Census prompt dialog. count is the number of node types in the codebook.',
  },
  listedTypesLabel: {
    id: 'protocolBuilder.censusPrompts.oneToManyListedTypesLabel',
    defaultMessage:
      '{count, plural, one {Listed node type} other {Listed node types}}',
    description:
      'Label of the listed end of the diagram in the One-to-Many Dyad Census prompt dialog. When the codebook has several node types, it labels a list of node types that the researcher ticks. count is the number of node types in the codebook.',
  },
  listedTypesHint: {
    id: 'protocolBuilder.censusPrompts.oneToManyListedTypesHint',
    defaultMessage:
      '{count, plural, one {The participant selects nodes of this type from a list.} other {The participant selects nodes of these types from a list.}}',
    description:
      'Guidance under the label of the listed end of the diagram in the One-to-Many Dyad Census prompt dialog. count is the number of node types in the codebook.',
  },
  focalTypesRequired: {
    id: 'protocolBuilder.censusPrompts.oneToManyFocalTypesRequired',
    defaultMessage: 'Choose at least one focal node type.',
    description:
      'Error under the list of focal node types in the One-to-Many Dyad Census prompt dialog when none is ticked.',
  },
  listedTypesRequired: {
    id: 'protocolBuilder.censusPrompts.oneToManyListedTypesRequired',
    defaultMessage: 'Choose at least one listed node type.',
    description:
      'Error under the list of listed node types in the One-to-Many Dyad Census prompt dialog when none is ticked.',
  },
  cannotGoFrom: {
    id: 'protocolBuilder.censusPrompts.oneToManyCannotGoFrom',
    defaultMessage:
      'The “{edgeType}” edge type does not allow connections that start at this node type.',
    description:
      'Shown in the popup over a node type that cannot be ticked in the One-to-Many Dyad Census prompt dialog, because the allowed connections of the directed edge type never start at it. edgeType is the name of the edge type.',
  },
  cannotGoTo: {
    id: 'protocolBuilder.censusPrompts.oneToManyCannotGoTo',
    defaultMessage:
      'The “{edgeType}” edge type does not allow connections that end at this node type.',
    description:
      'Shown in the popup over a node type that cannot be ticked in the One-to-Many Dyad Census prompt dialog, because the allowed connections of the directed edge type never end at it. edgeType is the name of the edge type.',
  },
  cannotConnect: {
    id: 'protocolBuilder.censusPrompts.oneToManyCannotConnect',
    defaultMessage:
      'The “{edgeType}” edge type does not allow connections to or from this node type.',
    description:
      'Shown in the popup over a node type that cannot be ticked in the One-to-Many Dyad Census prompt dialog, because the allowed connections of the undirected edge type never include it. edgeType is the name of the edge type.',
  },
  noChosenListedPartner: {
    id: 'protocolBuilder.censusPrompts.oneToManyNoChosenListedPartner',
    defaultMessage:
      'The “{edgeType}” edge type does not allow connections between this node type and any of the selected listed node types.',
    description:
      'Shown in the popup over a focal node type that cannot be ticked in the One-to-Many Dyad Census prompt dialog, because the edge type cannot connect it to any of the listed node types that are ticked. edgeType is the name of the edge type.',
  },
  noChosenFocalPartner: {
    id: 'protocolBuilder.censusPrompts.oneToManyNoChosenFocalPartner',
    defaultMessage:
      'The “{edgeType}” edge type does not allow connections between this node type and any of the selected focal node types.',
    description:
      'Shown in the popup over a listed node type that cannot be ticked in the One-to-Many Dyad Census prompt dialog, because the edge type cannot connect it to any of the focal node types that are ticked. edgeType is the name of the edge type.',
  },
  summaryFromFocal: {
    id: 'protocolBuilder.censusPrompts.oneToManySummaryFromFocal',
    defaultMessage:
      '{focalCount, plural, one {Each node of type {focalTypes} is shown in turn.} other {Each node of the types {focalTypes} is shown in turn.}} {listedCount, plural, one {The participant selects nodes of type {listedTypes} from a list.} other {The participant selects nodes of the types {listedTypes} from a list.}} Each selection creates an edge of type {edgeType} from the node that is shown to the selected node.',
    description:
      'Summary shown above the prompt text in the One-to-Many Dyad Census prompt dialog when the edge type is directed and the focal node is its source. focalTypes and listedTypes are lists of node type names; focalCount and listedCount are how many names each list has. edgeType is the name of the edge type.',
  },
  summaryToFocal: {
    id: 'protocolBuilder.censusPrompts.oneToManySummaryToFocal',
    defaultMessage:
      '{focalCount, plural, one {Each node of type {focalTypes} is shown in turn.} other {Each node of the types {focalTypes} is shown in turn.}} {listedCount, plural, one {The participant selects nodes of type {listedTypes} from a list.} other {The participant selects nodes of the types {listedTypes} from a list.}} Each selection creates an edge of type {edgeType} from the selected node to the node that is shown.',
    description:
      'Summary shown above the prompt text in the One-to-Many Dyad Census prompt dialog when the edge type is directed and the focal node is its target. focalTypes and listedTypes are lists of node type names; focalCount and listedCount are how many names each list has. edgeType is the name of the edge type.',
  },
  summaryUndirected: {
    id: 'protocolBuilder.censusPrompts.oneToManySummaryUndirected',
    defaultMessage:
      '{focalCount, plural, one {Each node of type {focalTypes} is shown in turn.} other {Each node of the types {focalTypes} is shown in turn.}} {listedCount, plural, one {The participant selects nodes of type {listedTypes} from a list.} other {The participant selects nodes of the types {listedTypes} from a list.}} Each selection creates an edge of type {edgeType} between the node that is shown and the selected node.',
    description:
      'Summary shown above the prompt text in the One-to-Many Dyad Census prompt dialog when the edge type is undirected. focalTypes and listedTypes are lists of node type names; focalCount and listedCount are how many names each list has. edgeType is the name of the edge type.',
  },
  edgesFromFocal: {
    id: 'protocolBuilder.censusPrompts.oneToManyEdgesFromFocal',
    defaultMessage:
      'Edges of type {edgeType} go from the focal node to the listed nodes.{focalCount, plural, =0 {} one { The focal node is of type {focalTypes}.} other { The focal node is of one of the types {focalTypes}.}}{listedCount, plural, =0 {} one { The listed nodes are of type {listedTypes}.} other { The listed nodes are of the types {listedTypes}.}}',
    description:
      'Read by a screen reader in place of the diagram of a One-to-Many Dyad Census prompt, when the focal node is the source of a directed edge type. focalTypes and listedTypes are lists of the names of the node types at each end, and focalCount and listedCount are how many names each list has. A sentence about an end that has no node types is left out, so keep the space at the start of each sentence inside its plural branch, or leave it out for a language that does not put spaces between sentences. edgeType is the name of the edge type.',
  },
  edgesToFocal: {
    id: 'protocolBuilder.censusPrompts.oneToManyEdgesToFocal',
    defaultMessage:
      'Edges of type {edgeType} go from the listed nodes to the focal node.{listedCount, plural, =0 {} one { The listed nodes are of type {listedTypes}.} other { The listed nodes are of the types {listedTypes}.}}{focalCount, plural, =0 {} one { The focal node is of type {focalTypes}.} other { The focal node is of one of the types {focalTypes}.}}',
    description:
      'Read by a screen reader in place of the diagram of a One-to-Many Dyad Census prompt, when the focal node is the target of a directed edge type. focalTypes and listedTypes are lists of the names of the node types at each end, and focalCount and listedCount are how many names each list has. A sentence about an end that has no node types is left out, so keep the space at the start of each sentence inside its plural branch, or leave it out for a language that does not put spaces between sentences. edgeType is the name of the edge type.',
  },
  edgesUndirected: {
    id: 'protocolBuilder.censusPrompts.oneToManyEdgesUndirected',
    defaultMessage:
      'Edges of type {edgeType} connect the focal node with the listed nodes.{focalCount, plural, =0 {} one { The focal node is of type {focalTypes}.} other { The focal node is of one of the types {focalTypes}.}}{listedCount, plural, =0 {} one { The listed nodes are of type {listedTypes}.} other { The listed nodes are of the types {listedTypes}.}}',
    description:
      'Read by a screen reader in place of the diagram of a One-to-Many Dyad Census prompt, when the edge type is undirected. focalTypes and listedTypes are lists of the names of the node types at each end, and focalCount and listedCount are how many names each list has. A sentence about an end that has no node types is left out, so keep the space at the start of each sentence inside its plural branch, or leave it out for a language that does not put spaces between sentences. edgeType is the name of the edge type.',
  },
  edgeTypeUnusable: {
    id: 'protocolBuilder.censusPrompts.oneToManyEdgeTypeUnusable',
    defaultMessage:
      'The edge type {edgeType} cannot connect a node of any of the focal node types to a node of any of the listed node types. Choose another edge type, change the node types of this prompt, or change the allowed connections of {edgeType}.',
    description:
      'Error under the edge type picker in the One-to-Many Dyad Census prompt dialog when the chosen edge type cannot connect any of the ticked focal node types to any of the ticked listed node types, so the participant would select nothing. edgeType is the name of the edge type. Allowed connections is the name of a section in the edge type editor, and must match its translation.',
  },
  edgeTypeConnectsNoTypes: {
    id: 'protocolBuilder.censusPrompts.oneToManyEdgeTypeConnectsNoTypes',
    defaultMessage:
      'The edge type {edgeType} cannot connect any two node types in the codebook. Choose another edge type, or change the allowed connections of {edgeType}.',
    description:
      'Error under the edge type picker in the One-to-Many Dyad Census prompt dialog when the allowed connections of the chosen edge type include no pair of the node types in the codebook. edgeType is the name of the edge type. Allowed connections is the name of a section in the edge type editor, and must match its translation.',
  },
  focalTypesWithoutPartner: {
    id: 'protocolBuilder.censusPrompts.oneToManyFocalTypesWithoutPartner',
    defaultMessage:
      '{count, plural, one {The “{edgeType}” edge type does not allow connections between the focal node type {nodeTypes} and any of the listed node types. Remove it, or choose another listed node type.} other {The “{edgeType}” edge type does not allow connections between the focal node types {nodeTypes} and any of the listed node types. Remove them, or choose other listed node types.}}',
    description:
      'Error under the focal node types in the One-to-Many Dyad Census prompt dialog when a ticked type cannot be connected to any ticked listed type. nodeTypes is the name of one node type, or a list of names; count is how many there are. edgeType is the name of the edge type.',
  },
  listedTypesWithoutPartner: {
    id: 'protocolBuilder.censusPrompts.oneToManyListedTypesWithoutPartner',
    defaultMessage:
      '{count, plural, one {The “{edgeType}” edge type does not allow connections between the listed node type {nodeTypes} and any of the focal node types. Remove it, or choose another focal node type.} other {The “{edgeType}” edge type does not allow connections between the listed node types {nodeTypes} and any of the focal node types. Remove them, or choose other focal node types.}}',
    description:
      'Error under the listed node types in the One-to-Many Dyad Census prompt dialog when a ticked type cannot be connected to any ticked focal type. nodeTypes is the name of one node type, or a list of names; count is how many there are. edgeType is the name of the edge type.',
  },
  focalOrderTitle: {
    id: 'protocolBuilder.censusPrompts.oneToManyFocalOrderTitle',
    defaultMessage: 'Order of focal nodes',
    description:
      'Heading of the optional group in the One-to-Many Dyad Census prompt dialog that contains the rules for the order in which the focal nodes are shown.',
  },
  focalOrderDescription: {
    id: 'protocolBuilder.censusPrompts.oneToManyFocalOrderDescription',
    defaultMessage: 'Set the order in which the focal nodes are shown.',
    description:
      'Description of the optional group that contains the rules for the order in which the focal nodes of a One-to-Many Dyad Census prompt are shown.',
  },
  focalOrderLabel: {
    id: 'protocolBuilder.censusPrompts.oneToManyFocalOrderLabel',
    defaultMessage: 'Sort rules for focal nodes',
    description:
      'Label of the list of sort rules that order the focal nodes of a One-to-Many Dyad Census prompt.',
  },
  focalOrderHint: {
    id: 'protocolBuilder.censusPrompts.oneToManyFocalOrderHint',
    defaultMessage:
      'Add one or more rules to set the order in which the focal nodes are shown. The asterisk property sorts nodes by the order in which they were created.',
    description:
      'Guidance under the list of sort rules that order the focal nodes of a One-to-Many Dyad Census prompt. The asterisk is the wildcard option offered in the rule’s own property picker.',
  },
  listOrderTitle: {
    id: 'protocolBuilder.censusPrompts.oneToManyListOrderTitle',
    defaultMessage: 'Order of the list',
    description:
      'Heading of the optional group in the One-to-Many Dyad Census prompt dialog that contains the rules for the order of the nodes in the list that the participant selects from.',
  },
  listOrderDescription: {
    id: 'protocolBuilder.censusPrompts.oneToManyListOrderDescription',
    defaultMessage:
      'Set the order of the nodes in the list that the participant selects from.',
    description:
      'Description of the optional group that contains the rules for the order of the listed nodes of a One-to-Many Dyad Census prompt.',
  },
  listOrderLabel: {
    id: 'protocolBuilder.censusPrompts.oneToManyListOrderLabel',
    defaultMessage: 'Sort rules for the list',
    description:
      'Label of the list of sort rules that order the listed nodes of a One-to-Many Dyad Census prompt.',
  },
  listOrderHint: {
    id: 'protocolBuilder.censusPrompts.oneToManyListOrderHint',
    defaultMessage:
      'Add one or more rules to set the order of the nodes in the list. The asterisk property sorts nodes by the order in which they were created.',
    description:
      'Guidance under the list of sort rules that order the listed nodes of a One-to-Many Dyad Census prompt. The asterisk is the wildcard option offered in the rule’s own property picker.',
  },
  addSortRule: {
    id: 'protocolBuilder.censusPrompts.oneToManyAddSortRule',
    defaultMessage: 'Add a sort rule',
    description:
      'Button that adds one sort rule to a list of sort rules in the One-to-Many Dyad Census prompt dialog.',
  },
});

const renderEmphasis = (chunks: ReactNode) => <em>{chunks}</em>;

const FOCAL_ROLE_FIELD = 'focalRole';
const FOCAL_TYPES_FIELD = 'focalTypes';
const LISTED_TYPES_FIELD = 'listedTypes';
const REMOVAL_FIELD = 'removeAfterConsideration';
const FOCAL_ORDER_FIELD = 'bucketSortOrder';
const LIST_ORDER_FIELD = 'binSortOrder';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const stringsOf = (value: unknown): string[] | undefined =>
  Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : undefined;

const edgeTypeOf = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((type, index) => b[index] === type);

const without = (types: readonly string[], removed: readonly string[]) =>
  types.filter((type) => !removed.includes(type));

/** The node types that sort rules are about, or that they order by. */
const typesNamedBy = (rules: unknown): string[] =>
  Array.isArray(rules)
    ? rules.flatMap((rule: unknown) => {
        if (!isRecord(rule)) return [];
        if (rule.property === NODE_TYPE_SORT_KEY) {
          return stringsOf(rule.order) ?? [];
        }
        return typeof rule.type === 'string' ? [rule.type] : [];
      })
    : [];

/**
 * The sort rules saved at `key`, fitted to the node types that they sort:
 * the rules about other types go, and a rule that sorts by node type keeps
 * only `types`, or goes when it would order one type. A list left empty goes.
 */
const sortRulesFittedTo = (
  key: string,
  rules: unknown,
  types: readonly string[],
): Record<string, unknown> => {
  if (rules === undefined) return {};
  const fitted = fitSortRulesToNodeTypes(
    rules,
    without(typesNamedBy(rules), types),
    types,
  );
  const kept = fitted ?? rules;
  return Array.isArray(kept) && kept.length === 0 ? {} : { [key]: kept };
};

/** The role that a prompt saves, which only a directed edge type can make the target. */
const effectiveRole = (
  codebook: EdgeRulesCodebook,
  edgeType: string,
  focalRole: unknown,
): FocalRole =>
  focalRole === 'target' && isDirectedEdgeType(codebook, edgeType)
    ? 'target'
    : 'source';

/**
 * The prompt's focal and listed node types. A codebook with one node type
 * leaves no choice to make, so both are that type.
 */
const selectionOf = (
  codebookTypes: readonly string[],
  focal: unknown,
  listed: unknown,
): OneToManySelection =>
  codebookTypes.length === 1
    ? { focal: codebookTypes, listed: codebookTypes }
    : { focal: stringsOf(focal) ?? [], listed: stringsOf(listed) ?? [] };

const DIAGRAM_MESSAGES: Record<ConnectionDirection, MessageDescriptor> = {
  fromFocal: messages.edgesFromFocal,
  toFocal: messages.edgesToFocal,
  undirected: messages.edgesUndirected,
};

/**
 * The sentence that screen readers read in place of a drawing of a prompt's
 * edge, given the names of the node types at each end.
 */
function useConnectionDescription() {
  const intl = useAppIntl();
  return useCallback(
    (
      direction: ConnectionDirection,
      edgeType: string,
      focalNames: readonly string[],
      listedNames: readonly string[],
    ) =>
      intl.formatMessage(DIAGRAM_MESSAGES[direction], {
        edgeType,
        focalCount: focalNames.length,
        focalTypes: intl.formatList(focalNames),
        listedCount: listedNames.length,
        listedTypes: intl.formatList(listedNames),
      }),
    [intl],
  );
}

const SUMMARY_MESSAGES: Record<ConnectionDirection, MessageDescriptor> = {
  fromFocal: messages.summaryFromFocal,
  toFocal: messages.summaryToFocal,
  undirected: messages.summaryUndirected,
};

/** The two node types' fields of the diagram, and why a type cannot be ticked. */
function useUnavailableReason(
  connection: OneToManyConnection,
  side: OneToManySide,
  selection: OneToManySelection,
  edgeTypeName: string,
  directed: boolean,
) {
  const intl = useAppIntl();
  return useCallback(
    (type: string) => {
      const why = oneToManyUnavailability(connection, side, type, selection);
      if (why === undefined) return undefined;
      const values = { edgeType: edgeTypeName };
      if (why === 'partner') {
        return intl.formatMessage(
          side === 'focal'
            ? messages.noChosenListedPartner
            : messages.noChosenFocalPartner,
          values,
        );
      }
      if (!directed) return intl.formatMessage(messages.cannotConnect, values);
      const isSource =
        (connection.focalRole === 'source') === (side === 'focal');
      return intl.formatMessage(
        isSource ? messages.cannotGoFrom : messages.cannotGoTo,
        values,
      );
    },
    [connection, directed, edgeTypeName, intl, selection, side],
  );
}

/** One end of the diagram when the codebook has one node type, which cannot change. */
function StaticEnd({
  label,
  hint,
  type,
}: Readonly<{ label: string; hint: string; type: string }>) {
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="font-semibold">{label}</p>
      <p className="text-sm text-current/70">{hint}</p>
      <NodeTypeChip typeId={type} />
    </div>
  );
}

const FOCAL_REQUIRED = createMessageError(messages.focalTypesRequired);
const LISTED_REQUIRED = createMessageError(messages.listedTypesRequired);

/**
 * The node types at the two ends of the prompt's edges, drawn as the edge
 * itself. When the codebook has several node types, each end is a list of
 * them, and a type that the edge type cannot connect there is shown but
 * cannot be ticked, with the reason under it.
 */
function OneToManyEnds({
  connection,
  selection,
  item,
  names,
}: Readonly<{
  connection: OneToManyConnection;
  selection: OneToManySelection;
  item: RowValues;
  names: EntityTypeNames;
}>) {
  const intl = useAppIntl();
  const {
    codebook,
    edgeType,
    nodeTypes: codebookTypes,
    focalRole,
  } = connection;
  const describeConnection = useConnectionDescription();
  const directed = isDirectedEdgeType(codebook, edgeType);
  const direction = connectionDirection(directed, focalRole);
  const edgeTypeName = names.edgeType(edgeType);
  const count = codebookTypes.length;
  const focalReason = useUnavailableReason(
    connection,
    'focal',
    selection,
    edgeTypeName,
    directed,
  );
  const listedReason = useUnavailableReason(
    connection,
    'listed',
    selection,
    edgeTypeName,
    directed,
  );
  const description = describeConnection(
    direction,
    edgeTypeName,
    selection.focal.map(names.nodeType),
    selection.listed.map(names.nodeType),
  );
  const focalLabel = intl.formatMessage(messages.focalTypesLabel, { count });
  const focalHint = intl.formatMessage(messages.focalTypesHint, { count });
  const listedLabel = intl.formatMessage(messages.listedTypesLabel, { count });
  const listedHint = intl.formatMessage(messages.listedTypesHint, { count });

  // The fields are given the fitted selection when they appear, so that a
  // new prompt that starts with the previous prompt's types keeps only those
  // that work with its edge type.
  const initial = fitOneToManySelection(
    connection,
    selectionOf(
      codebookTypes,
      item[FOCAL_TYPES_FIELD],
      item[LISTED_TYPES_FIELD],
    ),
  );

  const [onlyType] = codebookTypes;
  if (count === 1 && onlyType !== undefined) {
    return (
      <OneToManyDiagram
        edgeName={edgeTypeName}
        direction={direction}
        description={description}
        alignEnds="end"
        focal={
          <StaticEnd label={focalLabel} hint={focalHint} type={onlyType} />
        }
        listed={
          <StaticEnd label={listedLabel} hint={listedHint} type={onlyType} />
        }
      />
    );
  }

  return (
    <OneToManyDiagram
      edgeName={edgeTypeName}
      direction={direction}
      description={description}
      focal={
        <Field<typeof NodeTypeListPickerField>
          name={FOCAL_TYPES_FIELD}
          label={focalLabel}
          hint={focalHint}
          component={NodeTypeListPickerField}
          unavailableReason={focalReason}
          initialValue={[...initial.focal]}
          required={FOCAL_REQUIRED}
        />
      }
      listed={
        <Field<typeof NodeTypeListPickerField>
          name={LISTED_TYPES_FIELD}
          label={listedLabel}
          hint={listedHint}
          component={NodeTypeListPickerField}
          unavailableReason={listedReason}
          initialValue={[...initial.listed]}
          required={LISTED_REQUIRED}
        />
      }
    />
  );
}

/** A list of node type ids as one string, which a memo can compare. */
const typesKey = (value: unknown) => (stringsOf(value) ?? []).join('\n');
const typesOfKey = (key: string) => (key === '' ? [] : key.split('\n'));

/**
 * Keeps the focal and listed node types working together as the researcher
 * edits. A new edge type or role keeps the types that still work, and adds
 * none. Unticking a type drops each type at the other
 * end that has nothing left to connect to. The sort rules about a type that
 * leaves an end go with it, but opening a prompt changes none of its rules:
 * saving it fits them to its types (see `collapseRow`).
 */
function useKeepSelectionWorking(
  connection: OneToManyConnection | undefined,
  selection: OneToManySelection,
) {
  const storeApi = useContext(FormStoreContext);
  const previous = useRef<
    | Readonly<{
        edgeType: string;
        role: FocalRole;
        selection: OneToManySelection;
      }>
    | undefined
  >(undefined);

  useEffect(() => {
    if (storeApi === undefined || connection === undefined) return;
    if (connection.nodeTypes.length < 2) return;
    const state = storeApi.getState();
    if (state.getFieldState(FOCAL_TYPES_FIELD) === undefined) return;
    if (state.getFieldState(LISTED_TYPES_FIELD) === undefined) return;

    const before = previous.current;
    const { edgeType, focalRole } = connection;
    const next =
      before === undefined ||
      before.edgeType !== edgeType ||
      before.role !== focalRole
        ? fitOneToManySelection(connection, selection)
        : !sameList(before.selection.focal, selection.focal)
          ? cascadeOneToManySelection(connection, 'focal', selection)
          : !sameList(before.selection.listed, selection.listed)
            ? cascadeOneToManySelection(connection, 'listed', selection)
            : selection;
    previous.current = { edgeType, role: focalRole, selection: next };

    if (!sameList(next.focal, selection.focal)) {
      state.setFieldValue(FOCAL_TYPES_FIELD, [...next.focal]);
    }
    if (!sameList(next.listed, selection.listed)) {
      state.setFieldValue(LISTED_TYPES_FIELD, [...next.listed]);
    }
    if (before === undefined) return;
    const fitOrder = (
      field: string,
      was: readonly string[],
      now: readonly string[],
    ) => {
      const removed = without(was, now);
      if (removed.length === 0) return;
      if (state.getFieldState(field) === undefined) return;
      const fitted = fitSortRulesToNodeTypes(
        state.getValue(field),
        removed,
        now,
      );
      if (fitted !== undefined) state.setFieldValue(field, fitted);
    };
    fitOrder(FOCAL_ORDER_FIELD, before.selection.focal, next.focal);
    fitOrder(LIST_ORDER_FIELD, before.selection.listed, next.listed);
  }, [connection, selection, storeApi]);
}

/**
 * One One-to-Many Dyad Census question, in the order that a researcher
 * decides it: the edge type that a selection creates, which end of a
 * directed edge the focal node is at, the node types at each end, then the
 * question itself, whether a pair that comes up twice is asked about twice,
 * and the two orders in which the nodes are shown.
 */
function OneToManyDyadCensusPromptEditor({ item }: RowEditorProps) {
  const intl = useAppIntl();
  const { codebook } = useProtocolContext();
  const codebookTypes = useCodebookNodeTypes();
  const names = useEntityTypeNames();
  const values = useFormValue([
    CREATE_EDGE_FIELD,
    FOCAL_ROLE_FIELD,
    FOCAL_TYPES_FIELD,
    LISTED_TYPES_FIELD,
  ]);
  // Until the fields register, the form has no values, so the first render
  // reads the prompt being edited.
  const edgeType = edgeTypeOf(values.createEdge ?? item[CREATE_EDGE_FIELD]);
  const directed =
    edgeType !== undefined && isDirectedEdgeType(codebook, edgeType);
  const focalRole: FocalRole =
    edgeType === undefined
      ? 'source'
      : effectiveRole(
          codebook,
          edgeType,
          values.focalRole ?? item[FOCAL_ROLE_FIELD],
        );
  const usable =
    edgeType !== undefined &&
    codebookTypes.length > 0 &&
    edgeTypeAllowsAnyPair(codebook, edgeType, codebookTypes);

  const connection = useMemo(
    () =>
      usable
        ? { codebook, edgeType, nodeTypes: codebookTypes, focalRole }
        : undefined,
    [codebook, edgeType, focalRole, codebookTypes, usable],
  );
  // Keyed by content, so that the effect that keeps the selection working
  // runs only when a type changes.
  const focalKey = typesKey(values.focalTypes ?? item[FOCAL_TYPES_FIELD]);
  const listedKey = typesKey(values.listedTypes ?? item[LISTED_TYPES_FIELD]);
  const selection = useMemo(
    () =>
      selectionOf(codebookTypes, typesOfKey(focalKey), typesOfKey(listedKey)),
    [focalKey, listedKey, codebookTypes],
  );
  useKeepSelectionWorking(connection, selection);

  const roleOptions = useMemo(() => {
    if (connection === undefined || !directed) return [];
    const option = (role: FocalRole) => {
      const candidates = oneToManyCandidates({
        ...connection,
        focalRole: role,
      });
      const types = intl.formatMessage(messages.roleTypes, {
        focalTypes: intl.formatList(candidates.focal.map(names.nodeType)),
        listedTypes: intl.formatList(candidates.listed.map(names.nodeType)),
      });
      const descriptionMessage =
        role === 'source'
          ? messages.roleSourceDescription
          : messages.roleTargetDescription;
      const plainDescription = intl.formatMessage(descriptionMessage, {
        em: (chunks: string[]) => chunks.join(''),
      });
      // The explanation and types are the option's description, so that its
      // name stays the answer itself. They are shown under it for sighted
      // researchers.
      return {
        value: role,
        label: (
          <span className="flex flex-col gap-1">
            <strong>
              {intl.formatMessage(
                role === 'source' ? messages.roleSource : messages.roleTarget,
              )}
            </strong>
            <span aria-hidden="true" className="text-sm">
              {intl.formatMessage(descriptionMessage, { em: renderEmphasis })}
            </span>
            <span aria-hidden="true" className="text-sm text-current/70">
              {types}
            </span>
          </span>
        ),
        description: `${plainDescription} ${types}`,
      };
    };
    return [option('source'), option('target')];
  }, [connection, directed, intl, names]);

  const removalOptions = useMemo(
    () => [
      {
        value: true,
        label: intl.formatMessage(removeAfterConsiderationMessages.removeLabel),
      },
      {
        value: false,
        label: intl.formatMessage(removeAfterConsiderationMessages.keepLabel),
      },
    ],
    [intl],
  );

  const complete =
    connection !== undefined &&
    edgeType !== undefined &&
    selection.focal.length > 0 &&
    selection.listed.length > 0;
  const repeatsPairs =
    complete &&
    oneToManyRepeatsPairs(
      codebook,
      edgeType,
      selection.focal,
      selection.listed,
    );

  const summary = complete ? (
    <Alert variant="info" className="mb-6">
      <AlertDescription>
        {intl.formatMessage(
          SUMMARY_MESSAGES[connectionDirection(directed, focalRole)],
          {
            edgeType: names.edgeType(edgeType),
            focalCount: selection.focal.length,
            focalTypes: intl.formatList(selection.focal.map(names.nodeType)),
            listedCount: selection.listed.length,
            listedTypes: intl.formatList(selection.listed.map(names.nodeType)),
          },
        )}
      </AlertDescription>
    </Alert>
  ) : undefined;

  const sortTypes = (types: readonly string[]) =>
    types.length > 0 ? types : codebookTypes;

  return (
    <>
      <PromptTextField
        item={item}
        guidance={summary}
        placeholder={intl.formatMessage(messages.placeholder)}
        title={intl.formatMessage(censusMessages.promptTextTitle)}
        description={intl.formatMessage(censusMessages.promptTextDescription)}
      >
        {repeatsPairs && (
          <Field<typeof BooleanField>
            name={REMOVAL_FIELD}
            label={intl.formatMessage(
              removeAfterConsiderationMessages.fieldLabel,
            )}
            hint={intl.formatMessage(removeAfterConsiderationMessages.hint)}
            component={BooleanField}
            noReset
            options={removalOptions}
            initialValue={item[REMOVAL_FIELD] === true}
          />
        )}
      </PromptTextField>
      <Section
        title={intl.formatMessage(messages.connectionTitle)}
        description={intl.formatMessage(messages.connectionDescription)}
      >
        <EdgeTypeSection
          label={intl.formatMessage(censusMessages.edgeLabel)}
          requiredMessage={intl.formatMessage(
            censusMessages.affirmativeRequired,
          )}
        />
        {connection !== undefined && directed && edgeType !== undefined && (
          <Field<typeof RadioGroupField>
            name={FOCAL_ROLE_FIELD}
            label={intl.formatMessage(messages.roleLabel)}
            hint={intl.formatMessage(messages.roleHint, {
              edgeType: names.edgeType(edgeType),
            })}
            component={RadioGroupField}
            options={roleOptions}
            initialValue={
              item[FOCAL_ROLE_FIELD] === 'target' ? 'target' : 'source'
            }
          />
        )}
        {connection !== undefined && (
          <OneToManyEnds
            connection={connection}
            selection={selection}
            item={item}
            names={names}
          />
        )}
      </Section>
      <SortRulesSection
        name={FOCAL_ORDER_FIELD}
        title={intl.formatMessage(messages.focalOrderTitle)}
        description={intl.formatMessage(messages.focalOrderDescription)}
        label={intl.formatMessage(messages.focalOrderLabel)}
        hint={intl.formatMessage(messages.focalOrderHint)}
        addButtonLabel={intl.formatMessage(messages.addSortRule)}
        emptyStateMessage={intl.formatMessage(
          binMessages.bucketOrderEmptyState,
        )}
        nodeTypes={sortTypes(selection.focal)}
        typed
        disabled={connection === undefined}
        committedRules={item[FOCAL_ORDER_FIELD]}
      />
      <SortRulesSection
        name={LIST_ORDER_FIELD}
        title={intl.formatMessage(messages.listOrderTitle)}
        description={intl.formatMessage(messages.listOrderDescription)}
        label={intl.formatMessage(messages.listOrderLabel)}
        hint={intl.formatMessage(messages.listOrderHint)}
        addButtonLabel={intl.formatMessage(messages.addSortRule)}
        emptyStateMessage={intl.formatMessage(binMessages.binOrderEmptyState)}
        nodeTypes={sortTypes(selection.listed)}
        typed
        disabled={connection === undefined}
        committedRules={item[LIST_ORDER_FIELD]}
      />
    </>
  );
}

/**
 * How a prompt reads in the list of prompts: its question, and a line that
 * draws its edge type, and its edge from the focal node types to the listed
 * node types. The line is drawn only when both ends have node types.
 */
function OneToManyDyadCensusPromptPreview({ item }: RowPreviewProps) {
  const describeConnection = useConnectionDescription();
  const { codebook } = useProtocolContext();
  const codebookTypes = useCodebookNodeTypes();
  const names = useEntityTypeNames();
  const edgeType = edgeTypeOf(item[CREATE_EDGE_FIELD]);
  const selection = selectionOf(
    codebookTypes,
    item[FOCAL_TYPES_FIELD],
    item[LISTED_TYPES_FIELD],
  );
  if (
    edgeType === undefined ||
    selection.focal.length === 0 ||
    selection.listed.length === 0
  ) {
    return <PromptTextPreview item={item} />;
  }
  const direction = connectionDirection(
    isDirectedEdgeType(codebook, edgeType),
    effectiveRole(codebook, edgeType, item[FOCAL_ROLE_FIELD]),
  );
  return (
    <>
      <PromptTextPreview item={item} />
      <OneToManyConnectionLine
        focalTypes={selection.focal}
        listedTypes={selection.listed}
        edgeType={edgeType}
        direction={direction}
        description={describeConnection(
          direction,
          names.edgeType(edgeType),
          selection.focal.map(names.nodeType),
          selection.listed.map(names.nodeType),
        )}
      />
    </>
  );
}

const PROMPT_NODE_TYPE_KEYS = [FOCAL_TYPES_FIELD, LISTED_TYPES_FIELD];

/**
 * The questions a One-to-Many Dyad Census asks: each node of the focal node
 * types is shown in turn, and the participant selects nodes of the listed
 * node types to connect to it.
 */
export default function OneToManyDyadCensusPromptsSection() {
  const { codebook } = useProtocolContext();
  const codebookTypes = useCodebookNodeTypes();
  const names = useEntityTypeNames();
  const newPromptTypes = useNewPromptNodeTypes(PROMPT_NODE_TYPE_KEYS);
  const newPrompt = useCallback(
    () => ({ ...newPromptTypes(), [REMOVAL_FIELD]: true }),
    [newPromptTypes],
  );

  /**
   * The saved shape of a prompt: its focal and listed node types (the
   * codebook's one node type when it has one), a focal role only when it is the
   * target of a directed edge type, the order of the focal nodes fitted to
   * the focal types and the order of the list fitted to the listed types,
   * and the removal setting only when it is on. An absent setting keeps nodes
   * in the list. The setting is kept while no pair comes up twice, so that
   * the prompt asks about each pair as the researcher chose if one later
   * does.
   */
  const collapseRow = useCallback(
    (row: unknown): unknown => {
      if (!isRecord(row)) return row;
      const edgeType = edgeTypeOf(row[CREATE_EDGE_FIELD]);
      if (edgeType === undefined) return row;
      const {
        [FOCAL_ROLE_FIELD]: focalRole,
        [FOCAL_TYPES_FIELD]: focalTypes,
        [LISTED_TYPES_FIELD]: listedTypes,
        [REMOVAL_FIELD]: removal,
        [FOCAL_ORDER_FIELD]: focalOrder,
        [LIST_ORDER_FIELD]: listOrder,
        ...rest
      } = row;
      const { focal, listed } = selectionOf(
        codebookTypes,
        focalTypes,
        listedTypes,
      );
      return {
        ...rest,
        [FOCAL_TYPES_FIELD]: [...focal],
        [LISTED_TYPES_FIELD]: [...listed],
        ...(effectiveRole(codebook, edgeType, focalRole) === 'target'
          ? { [FOCAL_ROLE_FIELD]: 'target' }
          : {}),
        ...sortRulesFittedTo(FOCAL_ORDER_FIELD, focalOrder, focal),
        ...sortRulesFittedTo(LIST_ORDER_FIELD, listOrder, listed),
        ...(removal === true ? { [REMOVAL_FIELD]: true } : {}),
      };
    },
    [codebook, codebookTypes],
  );

  /**
   * Refuses a prompt that would ask the participant nothing, or that names a
   * node type with nothing to connect to at the other end. The dialog keeps
   * its types working as the researcher edits, so this catches an edge type,
   * or the allowed connections of an edge type, that changed in the codebook
   * while the dialog was open.
   */
  const beforeSave = useCallback(
    (row: RowValues): RowSaveOutcome => {
      const fieldErrors: Record<string, string[]> = {};
      const missing = missingEdgeTypeIssue(
        codebook.edge ?? {},
        row[CREATE_EDGE_FIELD],
      );
      const edgeType = edgeTypeOf(row[CREATE_EDGE_FIELD]);
      if (missing !== undefined) {
        fieldErrors[CREATE_EDGE_FIELD] = [missing];
      } else if (edgeType !== undefined) {
        const edgeTypeName = names.edgeType(edgeType);
        const chosen = selectionOf(
          codebookTypes,
          row[FOCAL_TYPES_FIELD],
          row[LISTED_TYPES_FIELD],
        );
        const connection = {
          codebook,
          edgeType,
          nodeTypes: codebookTypes,
          focalRole: effectiveRole(codebook, edgeType, row[FOCAL_ROLE_FIELD]),
        };
        const stranded = oneToManyTypesWithoutPartner(connection, chosen);
        if (!edgeTypeAllowsAnyPair(codebook, edgeType, codebookTypes)) {
          fieldErrors[CREATE_EDGE_FIELD] = [
            createMessageError(messages.edgeTypeConnectsNoTypes, {
              edgeType: edgeTypeName,
            }),
          ];
        } else if (
          chosen.focal.length > 0 &&
          chosen.listed.length > 0 &&
          stranded.focal.length === chosen.focal.length
        ) {
          fieldErrors[CREATE_EDGE_FIELD] = [
            createMessageError(messages.edgeTypeUnusable, {
              edgeType: edgeTypeName,
            }),
          ];
        } else {
          const strandedError = (
            message: MessageDescriptor,
            types: readonly string[],
          ) =>
            createMessageError(message, {
              count: types.length,
              edgeType: edgeTypeName,
              nodeTypes: { list: types.map(names.nodeType) },
            });
          if (stranded.focal.length > 0 && chosen.listed.length > 0) {
            fieldErrors[FOCAL_TYPES_FIELD] = [
              strandedError(messages.focalTypesWithoutPartner, stranded.focal),
            ];
          }
          if (stranded.listed.length > 0 && chosen.focal.length > 0) {
            fieldErrors[LISTED_TYPES_FIELD] = [
              strandedError(
                messages.listedTypesWithoutPartner,
                stranded.listed,
              ),
            ];
          }
        }
      }
      return Object.keys(fieldErrors).length === 0
        ? { row }
        : { refused: { fieldErrors } };
    },
    [codebook, names, codebookTypes],
  );

  return (
    <PromptsSection
      PromptEditor={OneToManyDyadCensusPromptEditor}
      PromptPreview={OneToManyDyadCensusPromptPreview}
      beforeSave={beforeSave}
      collapseRow={collapseRow}
      itemTemplate={newPrompt}
      requiresSubject={false}
    />
  );
}
