import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';

import type { CodebookRefusal } from '../state/codebookRefusal.ts';

const messages = defineMessages({
  heldBySomeoneUnnamed: {
    id: 'protocolBuilder.compoundFailure.heldBySomeoneUnnamed',
    defaultMessage:
      'A section needed for this change is currently being edited.',
    description:
      'Refusal shown in a codebook editor when part of the protocol the change needs is being edited by somebody the host would not name.',
  },
  heldBy: {
    id: 'protocolBuilder.compoundFailure.heldBy',
    defaultMessage:
      '{holder} is currently editing a section needed for this change.',
    description:
      'Refusal shown in a codebook editor when a named collaborator is editing part of the protocol the change needs. holder is that person’s display name, which the host supplies.',
  },
  heldBySeveral: {
    id: 'protocolBuilder.compoundFailure.heldBySeveral',
    defaultMessage:
      '{holders} are currently editing sections needed for this change.',
    description:
      'Refusal shown in a codebook editor when several named collaborators are between them editing the parts of the protocol the change needs. holders is their display names, which the host supplies, joined as a list.',
  },
  referencesRemain: {
    id: 'protocolBuilder.compoundFailure.referencesRemain',
    defaultMessage:
      '{references, plural, one {One other part of the protocol still uses this} other {# other parts of the protocol still use this}}, so nothing was deleted. Change those first, then delete it.',
    description:
      'Refusal shown in a codebook editor when deleting an attribute or a type would leave the protocol naming something that no longer exists, in places the application cannot rewrite for the researcher. references is how many such places there are.',
  },
  subjectGone: {
    id: 'protocolBuilder.compoundFailure.subjectGone',
    defaultMessage:
      'This stage works with something the codebook no longer holds, so nothing was saved. Choose what it works with again.',
    description:
      'Refusal shown on a control inside a stage editor when the node or edge type the stage collects into has been deleted from the protocol, usually by a collaborator, while the researcher was working. A stage is one step of an interview.',
  },
  invalidShape: {
    id: 'protocolBuilder.compoundFailure.invalidShape',
    defaultMessage:
      'This change is not something the codebook can hold, so nothing was saved. Check what you entered and try again.',
    description:
      'Refusal shown in a codebook editor when the protocol refused the change because it is not shaped like the part of the codebook it was written to.',
  },
  edgeTypeBoundToPedigree: {
    id: 'protocolBuilder.compoundFailure.edgeTypeBoundToPedigree',
    defaultMessage:
      'A Family Pedigree stage uses this edge type, so it must stay undirected. Nothing was saved.',
    description:
      'Refusal shown in the edge type editor, read by the researcher who designs the protocol, when they tried to make an edge type directed while a Family Pedigree stage uses it. Family Pedigree is the name of a kind of interview stage that draws a family tree; directed and undirected say whether edges of the type go from one node to another.',
  },
  endpointRulesLeaveStageWithoutWork: {
    id: 'protocolBuilder.compoundFailure.endpointRulesLeaveStageWithoutWork',
    defaultMessage:
      '{count, plural, one {With these allowed connections, the stage {stages} would have no two nodes it could connect. Nothing was saved. Add a connection between node types that stage uses.} other {With these allowed connections, the stages {stages} would have no two nodes they could connect. Nothing was saved. Add a connection between node types those stages use.}}',
    description:
      'Refusal shown in the edge type editor when the allowed connections the researcher listed for an edge type leave stages that create edges of the type with no pair of node types they may connect. Read by the researcher who designs the protocol. stages is the names of those stages, typed by the researcher, in quotation marks and joined as a list; count is how many there are.',
  },
  endpointRulesLeaveFocalTypesUnworkable: {
    id: 'protocolBuilder.compoundFailure.endpointRulesLeaveFocalTypesUnworkable',
    defaultMessage:
      '{count, plural, one {With these settings, a prompt on the stage {stages} would have a focal node type that this edge type cannot connect to any node type on that stage, in the direction that the prompt sets. Nothing was saved. Change the focal node types or the direction of that prompt first, or allow the connections that it needs.} other {With these settings, a prompt on each of the stages {stages} would have a focal node type that this edge type cannot connect to any node type on that stage, in the direction that the prompt sets. Nothing was saved. Change the focal node types or the direction of those prompts first, or allow the connections that they need.}}',
    description:
      'Refusal shown in the edge type editor when the allowed connections or the direction that the researcher set for an edge type would leave a One-to-Many Dyad Census prompt with a focal node type whose nodes could be asked about nobody. Read by the researcher who designs the protocol. The focal node is the node that the participant is asked about at that moment. stages is the names of the stages, typed by the researcher, in quotation marks and joined as a list; count is how many there are.',
  },
  endpointRulesLeaveFocalTypesUnworkableUndirected: {
    id: 'protocolBuilder.compoundFailure.endpointRulesLeaveFocalTypesUnworkableUndirected',
    defaultMessage:
      '{count, plural, one {With these settings, a prompt on the stage {stages} would have a focal node type that this edge type cannot connect to any node type on that stage. Nothing was saved. Change the focal node types of that prompt first, or allow the connections that it needs.} other {With these settings, a prompt on each of the stages {stages} would have a focal node type that this edge type cannot connect to any node type on that stage. Nothing was saved. Change the focal node types of those prompts first, or allow the connections that they need.}}',
    description:
      'Refusal shown in the edge type editor when the allowed connections that the researcher set for an undirected edge type would leave a One-to-Many Dyad Census prompt with a focal node type whose nodes could be asked about nobody. Read by the researcher who designs the protocol. The focal node is the node that the participant is asked about at that moment. stages is the names of the stages, typed by the researcher, in quotation marks and joined as a list; count is how many there are.',
  },
  endpointRulesLeaveFocalTypesUnworkableMadeDirected: {
    id: 'protocolBuilder.compoundFailure.endpointRulesLeaveFocalTypesUnworkableMadeDirected',
    defaultMessage:
      '{count, plural, one {With these settings, a prompt on the stage {stages} would have a focal node type that this edge type cannot connect to any node type on that stage. Once the edge type is directed, the edges created on that prompt go from the focal node to the listed nodes, so each focal node type needs an allowed connection that starts at that node type. Nothing was saved. Change the focal node types of that prompt first, or change the allowed connections, for example by reversing a connection.} other {With these settings, a prompt on each of the stages {stages} would have a focal node type that this edge type cannot connect to any node type on that stage. Once the edge type is directed, the edges created on those prompts go from the focal node to the listed nodes, so each focal node type needs an allowed connection that starts at that node type. Nothing was saved. Change the focal node types of those prompts first, or change the allowed connections, for example by reversing a connection.}}',
    description:
      'Refusal shown in the edge type editor when the researcher makes an undirected edge type directed, and this would leave a One-to-Many Dyad Census prompt with a focal node type whose nodes could be asked about nobody. Read by the researcher who designs the protocol. The focal node is the node that the participant is asked about at that moment, and the listed nodes are the nodes that the participant can select. An allowed connection names the node type at the start of an edge and the node type at its end; reversing it swaps the two. stages is the names of the stages, typed by the researcher, in quotation marks and joined as a list; count is how many there are.',
  },
  promotionFailed: {
    id: 'protocolBuilder.compoundFailure.promotionFailed',
    defaultMessage:
      'The files you imported could not be saved with this change, so nothing was saved and your changes are still here. Try saving again.',
    description:
      'Refusal shown in a codebook editor when the host would not take the files imported while it was open, such as an SVG image added as a custom node shape, so neither they nor the change were saved. The researcher’s unsaved work is still on screen.',
  },
  sectionGone: {
    id: 'protocolBuilder.compoundFailure.sectionGone',
    defaultMessage:
      'This part of the codebook no longer exists, so nothing was saved. Close this editor and start again.',
    description:
      'Refusal shown in a codebook editor when the entity type being edited has been deleted from the protocol, usually by a collaborator, while the editor was open.',
  },
  sectionCreatedElsewhere: {
    id: 'protocolBuilder.compoundFailure.sectionCreatedElsewhere',
    defaultMessage:
      'Somebody else has just added the participant’s first attribute, so nothing was saved. Try again to add yours to theirs.',
    description:
      'Refusal shown when the researcher added the first attribute asked of the participant themselves at the same moment as a collaborator, so the protocol already held the part of the codebook this change would have created.',
  },
  protocolGone: {
    id: 'protocolBuilder.compoundFailure.protocolGone',
    defaultMessage:
      'This protocol is no longer open, so nothing was saved. Reload it and try again.',
    description:
      'Refusal shown in a codebook editor when the application it is running in no longer holds the protocol the change was written to.',
  },
  unreachable: {
    id: 'protocolBuilder.compoundFailure.unreachable',
    defaultMessage:
      'This change could not be sent, and nothing was saved. Check your connection and try again.',
    description:
      'Refusal shown in a codebook editor when the change never reached the application it is running in.',
  },
  unexplained: {
    id: 'protocolBuilder.compoundFailure.unexplained',
    defaultMessage:
      'This change could not be saved, and nothing was altered. Wait a moment and try again.',
    description:
      'Refusal shown in a codebook editor when saving was refused for a reason there are no words for — it threw with no explanation a researcher could act on. The last resort.',
  },
});

/**
 * What to tell the researcher about a codebook change that did not happen.
 *
 * Encoded rather than formatted: a refusal stands in front of the researcher
 * from one save until the next, which is longer than the language it was
 * raised in is guaranteed to last. Every surface that shows one decodes it
 * with `formatMessageError`, so it follows a change of language while it
 * waits — and so a refusal that arrives already written for a researcher,
 * naming the rule and the values that cannot both hold, passes through
 * untouched instead of being replaced by the copy here.
 */
export function codebookRefusalMessage(refusal: CodebookRefusal): string {
  switch (refusal.kind) {
    case 'held': {
      // A refactor takes every section it writes, so more than one person can
      // be standing in the way of one change — and being told about one of
      // them, then about the next, is how a researcher comes to believe the
      // application is refusing at random. The list is assembled by
      // `formatList`, where the reader's own language decides the commas.
      const [holder, ...rest] = refusal.holders ?? [];
      if (holder === undefined) {
        return createMessageError(messages.heldBySomeoneUnnamed);
      }
      return rest.length === 0
        ? createMessageError(messages.heldBy, { holder })
        : createMessageError(messages.heldBySeveral, {
            holders: { list: [holder, ...rest] },
          });
    }
    case 'referencesRemain':
      return createMessageError(messages.referencesRemain, {
        references: refusal.references,
      });
    case 'invalidShape':
      return createMessageError(messages.invalidShape);
    case 'edgeTypeBoundToPedigree':
      return createMessageError(messages.edgeTypeBoundToPedigree);
    case 'endpointRulesLeaveStageWithoutWork':
      return createMessageError(messages.endpointRulesLeaveStageWithoutWork, {
        count: refusal.stages.length,
        stages: { list: refusal.stages.map((stage) => `"${stage}"`) },
      });
    case 'endpointRulesLeaveFocalTypesUnworkable':
      return createMessageError(
        {
          undirected: messages.endpointRulesLeaveFocalTypesUnworkableUndirected,
          staysDirected: messages.endpointRulesLeaveFocalTypesUnworkable,
          madeDirected:
            messages.endpointRulesLeaveFocalTypesUnworkableMadeDirected,
        }[refusal.direction],
        {
          count: refusal.stages.length,
          stages: { list: refusal.stages.map((stage) => `"${stage}"`) },
        },
      );
    case 'promotionFailed':
      return createMessageError(messages.promotionFailed);
    case 'sectionGone':
      return createMessageError(messages.sectionGone);
    case 'sectionCreatedElsewhere':
      return createMessageError(messages.sectionCreatedElsewhere);
    case 'subjectGone':
      return createMessageError(messages.subjectGone);
    case 'protocolGone':
      return createMessageError(messages.protocolGone);
    case 'unreachable':
      return createMessageError(messages.unreachable);
    case 'unexplained':
      return createMessageError(messages.unexplained);
  }
  // Every kind is spelled out above, so a new one cannot arrive as a blank
  // alert: the compiler asks for its words here.
  return unreachable(refusal);
}

function unreachable(refusal: never): never {
  throw new TypeError(
    `No researcher-facing words are written for this refusal: ${JSON.stringify(refusal)}`,
  );
}
