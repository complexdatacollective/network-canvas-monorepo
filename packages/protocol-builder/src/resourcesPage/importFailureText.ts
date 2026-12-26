import {
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { EndpointRuleAssetError } from '@codaco/protocol-builder-core/resources/endpointRuleAssetError';
import { RosterCharacterError } from '@codaco/protocol-builder-core/resources/rosterCharacterError';

import { rosterCharacterText } from '../resources/components/rosterCharacters.ts';

const messages = defineMessages({
  empty: {
    id: 'protocolBuilder.resourceImport.empty',
    defaultMessage: "This network file doesn't contain any nodes or edges.",
    description:
      'Error shown when a network file (CSV or JSON) added as a resource contains no nodes or edges.',
  },
  names: {
    id: 'protocolBuilder.resourceImport.names',
    defaultMessage:
      'Some column headers in this file can’t be used as attribute names. A header can’t be empty, can’t start or end with a space, and can’t contain tabs, line breaks or other control characters. Fix the headers, then import the file again.',
    description:
      'Error shown when a network file (CSV or JSON) is added as a resource and one of its attribute names, taken from the column headers, is not allowed. Any script, spaces and punctuation are allowed inside a name.',
  },
  edgeRulesSelfLoop: {
    id: 'protocolBuilder.resourceImport.edgeRules.selfLoop',
    defaultMessage:
      'Edge {edge} in this network file connects a node to itself, which the codebook does not allow.{others, plural, =0 {} one { One other edge in the file is not allowed either.} other { # other edges in the file are not allowed either.}}',
    description:
      'Error shown to the researcher when they add a JSON network file as a resource and its edges break the edge type rules in the codebook. It describes the first such edge. edge is the position of that edge in the file, counting from 1. others is how many more edges break the rules. Here the first such edge connects a node to itself.',
  },
  edgeRulesDuplicate: {
    id: 'protocolBuilder.resourceImport.edgeRules.duplicate',
    defaultMessage:
      'Edge {edge} in this network file repeats edge {original}: both connect the same nodes with the same edge type, and an edge can be listed only once.{others, plural, =0 {} one { One other edge in the file is not allowed either.} other { # other edges in the file are not allowed either.}}',
    description:
      'Error shown to the researcher when they add a JSON network file as a resource and its edges break the edge type rules in the codebook. It describes the first such edge. edge is the position of that edge in the file, counting from 1. others is how many more edges break the rules. Here the first such edge repeats an earlier one. original is the position of the earlier edge, counting from 1.',
  },
  edgeRulesMissingEndpoint: {
    id: 'protocolBuilder.resourceImport.edgeRules.missingEndpoint',
    defaultMessage:
      'Edge {edge} in this network file connects a node that is not in the file.{others, plural, =0 {} one { One other edge in the file is not allowed either.} other { # other edges in the file are not allowed either.}}',
    description:
      'Error shown to the researcher when they add a JSON network file as a resource and its edges break the edge type rules in the codebook. It describes the first such edge. edge is the position of that edge in the file, counting from 1. others is how many more edges break the rules. Here the first such edge names a node that the file does not contain.',
  },
  edgeRulesEndpointTypes: {
    id: 'protocolBuilder.resourceImport.edgeRules.endpointTypes',
    defaultMessage:
      'Edge {edge} in this network file connects a node of type {source} to a node of type {target}, which its edge type does not allow.{others, plural, =0 {} one { One other edge in the file is not allowed either.} other { # other edges in the file are not allowed either.}}',
    description:
      'Error shown to the researcher when they add a JSON network file as a resource and its edges break the edge type rules in the codebook. It describes the first such edge. edge is the position of that edge in the file, counting from 1. others is how many more edges break the rules. Here the first such edge joins node types that the allowed connections of its edge type do not list. source and target are node type names from the codebook, typed by the researcher.',
  },
  duplicateColumns: {
    id: 'protocolBuilder.resourceImport.duplicateColumns',
    defaultMessage:
      'Two column headers in this file are the same name written in two different ways, such as an accented letter typed as one character in one and as two in the other. Rename or remove one of them, then import the file again.',
    description:
      'Error shown when a network file (CSV or JSON) is added as a resource and two of its column headers look identical but are stored differently: the same accented letter is typed as a single character in one header and as a plain letter followed by a separate accent mark in the other. Network Canvas would treat them as one attribute and lose one column’s values. Headers that differ only in capital letters are not affected.',
  },
  columns: {
    id: 'protocolBuilder.resourceImport.columns',
    defaultMessage:
      'Some rows have a different number of columns. Make each row match the column headers, then import the file again.',
    description:
      'Error shown when a CSV network file added as a resource has rows with a different number of columns from the header row.',
  },
  unsupported: {
    id: 'protocolBuilder.resourceImport.unsupported',
    defaultMessage: 'That file type is not supported as a resource.',
    description:
      'Error shown when the file added as a resource is not one of the file types that can be a resource.',
  },
  generic: {
    id: 'protocolBuilder.resourceImport.generic',
    defaultMessage: 'Check that it is a supported file type, and try again.',
    description:
      'Fallback error shown when adding a file as a resource fails for a reason that has no specific message. Suggests checking the file type and trying again.',
  },
  replacementType: {
    id: 'protocolBuilder.resourceImport.replacementType',
    defaultMessage:
      'This file is a different kind of resource from the one it would replace. Choose a file of the same kind, and try again.',
    description:
      'Error shown when the researcher supplies a file to replace a missing resource, but the file is a different kind of resource (for example an image instead of a video) from the one it replaces.',
  },
});

type FailureText = Readonly<{
  message: MessageDescriptor;
  values?: Record<string, string | number>;
}>;

type ImportFailureText = FailureText &
  Readonly<{
    /** Which refusal this is, when the check that refused the file has a code. */
    code?: string | undefined;
    /** What the check said itself, which is not written for a researcher. */
    detail?: string | undefined;
  }>;

/** The researcher's words for the first edge the rules refuse, and how many others. */
const endpointRuleText = ({
  problems,
  edges,
}: EndpointRuleAssetError): FailureText => {
  const [problem] = problems;
  const others = edges.length - 1;
  switch (problem.kind) {
    case 'selfLoop':
      return {
        message: messages.edgeRulesSelfLoop,
        values: { edge: problem.edge, others },
      };
    case 'duplicate':
      return {
        message: messages.edgeRulesDuplicate,
        values: { edge: problem.edge, original: problem.original, others },
      };
    case 'missingEndpoint':
      return {
        message: messages.edgeRulesMissingEndpoint,
        values: { edge: problem.edge, others },
      };
    case 'endpointTypesNotAllowed':
      return {
        message: messages.edgeRulesEndpointTypes,
        values: {
          edge: problem.edge,
          source: problem.source,
          target: problem.target,
          others,
        },
      };
    default: {
      const unhandled: never = problem;
      throw new Error('Unhandled edge rule problem', { cause: unhandled });
    }
  }
};

const CODED_MESSAGES = {
  NETWORK_EMPTY: messages.empty,
  VARIABLE_NAME: messages.names,
  DUPLICATE_COLUMN: messages.duplicateColumns,
  COLUMN_MISMATCHED: messages.columns,
  UNSUPPORTED_TYPE: messages.unsupported,
  REPLACEMENT_TYPE_MISMATCH: messages.replacementType,
} as const;

const codedMessage = (code: string | undefined): MessageDescriptor =>
  Object.entries(CODED_MESSAGES).find(([known]) => known === code)?.[1] ??
  messages.generic;

/**
 * What to tell the researcher about a file that could not become a resource.
 * An error without a known code is internal, so its own message is only in
 * `detail`.
 */
export const importFailureText = (error: unknown): ImportFailureText => {
  if (error instanceof RosterCharacterError) {
    return {
      ...rosterCharacterText(error.problem, error.total),
      code: error.code,
      detail: error.message,
    };
  }
  if (error instanceof EndpointRuleAssetError) {
    return {
      ...endpointRuleText(error),
      code: error.code,
      detail: error.message,
    };
  }
  const code =
    error instanceof Error && 'code' in error && typeof error.code === 'string'
      ? error.code
      : undefined;
  return {
    message: codedMessage(code),
    code,
    detail: error instanceof Error ? error.message : undefined,
  };
};
