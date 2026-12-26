import { defineMessages } from '@codaco/app-i18n/messages';

/**
 * What one bin family says where the other one says the same thing.
 *
 * The two bins ask different questions — a scale running from least to most,
 * or a set of named answers with no order among them — but they are the same
 * task: the participant drags each person into one of the values an attribute
 * offers. So the attribute picker, the warning about how many values fit on a
 * screen, and the two orders a bin prompt holds are worded once here.
 * `extractMessages` throws on a second declaration of an id, so a sentence
 * both of them render has to have exactly one home.
 *
 * A sentence only ONE bin says is declared beside that bin's own markup, under
 * this same `censusPrompts` area — an area names the copy's subject, and a
 * file is only obliged to be the single home of each id.
 *
 * It sits under the Ordinal Bin because that is the first of the two to land,
 * and the family rule is that the first editor owns what its sibling also
 * needs. It moves up to `sections/` with `censusMessages.ts` and the controls
 * beside them once the last census or bin editor has landed.
 */
export const binMessages = defineMessages({
  attributeLabel: {
    id: 'protocolBuilder.censusPrompts.attributeLabel',
    defaultMessage: 'Attribute',
    description:
      'Label of the control that picks which codebook attribute one prompt writes its answer to. An attribute is one thing an interview records about a network member.',
  },
  attributeCreateLabel: {
    id: 'protocolBuilder.censusPrompts.attributeCreateLabel',
    defaultMessage: 'Create a new attribute',
    description:
      'Names the act of inventing an attribute this prompt can write to, and titles the codebook editor the attribute picker’s create row opens for it. Reached from inside that picker, on the name the researcher typed.',
  },
  binAttributeRequired: {
    id: 'protocolBuilder.censusPrompts.binAttributeRequired',
    defaultMessage: 'Choose the attribute whose values become the bins.',
    description:
      'Refusal shown when a researcher saves a bin prompt without saying which attribute it sorts people by. A bin is one answer the participant drags a network member into.',
  },
  binAttributeGoneRefusal: {
    id: 'protocolBuilder.censusPrompts.binAttributeGoneRefusal',
    defaultMessage:
      'The attribute whose values become the bins is no longer available on this type. Choose another one.',
    description:
      'Refusal shown on the attribute picker when a researcher saves a bin prompt whose attribute has been deleted from the protocol’s codebook or changed to a kind of answer this interface cannot draw as bins. The codebook is the protocol’s definition of the node types, edge types and attributes a study records.',
  },
  binLimitTitle: {
    id: 'protocolBuilder.censusPrompts.binLimitTitle',
    defaultMessage: 'More bins than fit on one screen',
    description:
      'Heading of the warning shown when the attribute a bin prompt uses offers more values than the interview screen can draw as bins.',
  },
  binLimitExceededTitle: {
    id: 'protocolBuilder.censusPrompts.binLimitExceededTitle',
    defaultMessage: 'Too many bins',
    description:
      'Heading of the error shown when the attribute a bin prompt uses offers more values than the interview screen can draw as bins, so the prompt cannot be saved until some are removed.',
  },
  lockedOptions: {
    id: 'protocolBuilder.promptAttribute.lockedOptions',
    defaultMessage:
      'These values are set by the interface that uses this attribute, so they cannot be changed here.',
    description:
      'Shown above the read-only list of an attribute’s values, when another interface both writes the attribute and depends on its exact values so a researcher may not edit them.',
  },
  lockedOptionsLabelColumn: {
    id: 'protocolBuilder.promptAttribute.lockedOptionsLabelColumn',
    defaultMessage: 'Label',
    description:
      'Heading of the column of a read-only list of an attribute’s values holding the words the participant reads.',
  },
  lockedOptionsValueColumn: {
    id: 'protocolBuilder.promptAttribute.lockedOptionsValueColumn',
    defaultMessage: 'Value',
    description:
      'Heading of the column of a read-only list of an attribute’s values holding what the interview records when the participant chooses one. It is not translated: it is stored in the protocol and exported as written.',
  },
  bucketOrderTitle: {
    id: 'protocolBuilder.censusPrompts.bucketOrderTitle',
    defaultMessage: 'Bucket order',
    description:
      'Heading of the optional group holding the rules that order the people a bin stage has not been asked about yet.',
  },
  bucketOrderDescription: {
    id: 'protocolBuilder.censusPrompts.bucketOrderDescription',
    defaultMessage: 'Set the order of nodes before they are placed.',
    description:
      'Description of the group holding the rules that order the people a bin stage has not been asked about yet.',
  },
  bucketOrderLabel: {
    id: 'protocolBuilder.censusPrompts.bucketOrderLabel',
    defaultMessage: 'Bucket sort rules',
    description:
      'Label of the list of sort rules that order the people a bin stage has not been asked about yet.',
  },
  bucketOrderAddLabel: {
    id: 'protocolBuilder.censusPrompts.bucketOrderAddLabel',
    defaultMessage: 'Add new bucket sort rule',
    description:
      'Button that appends one sort rule to the list ordering the people a bin stage has not been asked about yet.',
  },
  bucketOrderEmptyState: {
    id: 'protocolBuilder.censusPrompts.bucketOrderEmptyState',
    defaultMessage: 'No sort rules have been created yet.',
    description:
      'Shown in place of the sort rules ordering the people a bin stage has not been asked about yet, when the researcher has written none.',
  },
  binOrderTitle: {
    id: 'protocolBuilder.censusPrompts.binOrderTitle',
    defaultMessage: 'Bin order',
    description:
      'Heading of the optional group holding the rules that order the people already dragged into a bin.',
  },
  binOrderDescription: {
    id: 'protocolBuilder.censusPrompts.binOrderDescription',
    defaultMessage:
      'Set the order of nodes after they have been placed into a bin.',
    description:
      'Description of the group holding the rules that order the people already dragged into a bin.',
  },
  binOrderLabel: {
    id: 'protocolBuilder.censusPrompts.binOrderLabel',
    defaultMessage: 'Bin sort rules',
    description:
      'Label of the list of sort rules that order the people already dragged into a bin.',
  },
  binOrderAddLabel: {
    id: 'protocolBuilder.censusPrompts.binOrderAddLabel',
    defaultMessage: 'Add new bin sort rule',
    description:
      'Button that appends one sort rule to the list ordering the people already dragged into a bin.',
  },
  binOrderEmptyState: {
    id: 'protocolBuilder.censusPrompts.binOrderEmptyState',
    defaultMessage: 'No sort rules have been created yet.',
    description:
      'Shown in place of the sort rules ordering the people already dragged into a bin, when the researcher has written none.',
  },
  bucketRulesHint: {
    id: 'protocolBuilder.censusPrompts.bucketRulesHint',
    defaultMessage:
      'Add one or more rules to set the order of the nodes in the bucket before they are placed. To use the order in which the nodes were added, choose Existing order.',
    description:
      'Hint under the list of sort rules for the nodes in the bucket, which contains the nodes that the participant has not placed in a bin yet. Existing order is the name of a contextual attribute in the “Sort by” list of a rule, and must match its translation.',
  },
  binRulesHint: {
    id: 'protocolBuilder.censusPrompts.binRulesHint',
    defaultMessage:
      'Add one or more rules to set the order of the nodes in a bin. To use the order in which the nodes were added, choose Existing order.',
    description:
      'Hint under the list of sort rules for the nodes that the participant has placed in a bin. Existing order is the name of a contextual attribute in the “Sort by” list of a rule, and must match its translation.',
  },
});
