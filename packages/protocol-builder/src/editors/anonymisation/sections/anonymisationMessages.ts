import { defineMessages } from '@codaco/app-i18n/messages';

/**
 * Everything the anonymisation sections say.
 *
 * One file for the area rather than descriptors beside each section's markup,
 * because most of what this family says is rendered somewhere else: the
 * confirmation `BuilderSection` shows before the passphrase rules are switched
 * off, the refusals a form's error region decodes, and the name a host gives
 * the codebook edit a checkbox here makes. A translator reading this file sees
 * the whole of what a researcher configuring an anonymisation stage reads,
 * including the sentences no component in this directory renders itself.
 *
 * A "passphrase" is the secret a PARTICIPANT chooses, and it protects their own
 * answers rather than the researcher's protocol: nothing here is a password for
 * signing in, and the researcher writing this copy will never see the
 * passphrase itself.
 */
export const anonymisationMessages = defineMessages({
  explanationTitle: {
    id: 'protocolBuilder.anonymisation.explanationTitle',
    defaultMessage: 'Task explanation',
    description:
      'Heading of the section where a researcher writes what a participant reads before being asked to choose a passphrase — the secret that protects some of their own answers.',
  },
  explanationDescription: {
    id: 'protocolBuilder.anonymisation.explanationDescription',
    defaultMessage:
      'Explain the anonymisation process to participants before they enter their passphrase.',
    description:
      'Description under the heading of the passphrase-explanation section, telling the researcher what this explanation has to cover.',
  },
  explanationTextLabel: {
    id: 'protocolBuilder.anonymisation.explanationTextLabel',
    defaultMessage: 'Explanation',
    description:
      'Label of the field holding the text, heading included, that a participant reads before being asked to choose a passphrase.',
  },
  explanationBodyPlaceholder: {
    id: 'protocolBuilder.anonymisation.explanationBodyPlaceholder',
    defaultMessage:
      "Enter your passphrase below, and click the 'continue' button.",
    description:
      'Placeholder shown in the empty explanation field. An example of the prose a participant would read, so it is written in the participant’s second person rather than the researcher’s.',
  },

  passphraseRulesTitle: {
    id: 'protocolBuilder.anonymisation.passphraseRulesTitle',
    defaultMessage: 'Passphrase validation',
    description:
      'Heading of the section where a researcher decides what a participant’s passphrase has to look like. The requirements are lengths only: a shortest and a longest.',
  },
  passphraseRulesDescription: {
    id: 'protocolBuilder.anonymisation.passphraseRulesDescription',
    defaultMessage: 'Choose which validation rules apply to the passphrase.',
    description:
      'Description under the heading of the passphrase-rules section. A validation rule is a requirement the participant’s passphrase has to meet; here they are lengths only.',
  },
  passphraseRulesFieldLabel: {
    id: 'protocolBuilder.anonymisation.passphraseRulesFieldLabel',
    defaultMessage: 'Passphrase rules',
    description:
      'Label of the control inside the passphrase-rules section that holds the rules themselves. Deliberately the same words as the section heading above it — the section holds this one control — but a separate message, because a translator may need to distinguish a heading from the name of a form control.',
  },
  passphraseRulesFieldHint: {
    id: 'protocolBuilder.anonymisation.passphraseRulesFieldHint',
    defaultMessage:
      'A longer passphrase is harder to guess and harder to remember. A participant who forgets it cannot recover the answers it protects.',
    description:
      'Guidance under the passphrase-rules control, naming the trade-off a researcher is making when they set a minimum length.',
  },
  passphraseRulesMinimumDefault: {
    id: 'protocolBuilder.anonymisation.passphraseRulesMinimumDefault',
    defaultMessage:
      'Defaults to {count, plural, one {# character} other {# characters}} if no minimum is set.',
    description:
      'Shown beneath the minimum-length rule in the passphrase rules, saying how short a passphrase a participant may choose when the researcher sets no minimum of their own. count is that default length. A minimum the researcher sets replaces it, even a shorter one.',
  },
  passphraseRulesMinimumDefaultLowered: {
    id: 'protocolBuilder.anonymisation.passphraseRulesMinimumDefaultLowered',
    defaultMessage:
      'Defaults to the maximum, {count, plural, one {# character} other {# characters}}, if no minimum is set, because the maximum is shorter than the usual default of {defaultCount, number}.',
    description:
      'Shown beneath the minimum-length rule in the passphrase rules in place of the usual default, when the researcher has set a maximum length shorter than that default and no minimum. The interview then lowers the default minimum to the maximum, so a participant can still choose a passphrase. count is the maximum length in characters, which becomes the minimum; defaultCount is the usual default minimum length in characters. A minimum the researcher sets replaces both.',
  },
  passphraseRulesMinimumAboveMaximum: {
    id: 'protocolBuilder.anonymisation.passphraseRulesMinimumAboveMaximum',
    defaultMessage:
      'The shortest passphrase you allow cannot be longer than the longest one.',
    description:
      'Refusal shown on the passphrase-rules control when the minimum length the researcher set is greater than the maximum, so no passphrase could satisfy both.',
  },
  passphraseRulesMaximumBelowOne: {
    id: 'protocolBuilder.anonymisation.passphraseRulesMaximumBelowOne',
    defaultMessage:
      'The longest passphrase you allow must be at least one character.',
    description:
      'Refusal shown on the passphrase-rules control when the researcher has set the longest allowed passphrase to zero. The interview asks every participant for a passphrase and will not accept an empty one, so a maximum of zero is a length no passphrase can have and the interview could never be finished.',
  },
  passphraseRulesClearTitle: {
    id: 'protocolBuilder.anonymisation.passphraseRulesClearTitle',
    defaultMessage: 'Remove the passphrase rules?',
    description:
      'Title of the confirmation shown before a researcher switches off the requirements a participant’s passphrase has to meet. Switching them off discards them, which is why it is confirmed.',
  },
  passphraseRulesClearDescription: {
    id: 'protocolBuilder.anonymisation.passphraseRulesClearDescription',
    defaultMessage:
      'The lengths you set will be discarded, and participants will be able to choose any passphrase.',
    description:
      'Body of the confirmation shown before the passphrase rules are switched off, saying what is lost. The passphrase protects the answers the participant gives on this stage.',
  },
  passphraseRulesClearConfirm: {
    id: 'protocolBuilder.anonymisation.passphraseRulesClearConfirm',
    defaultMessage: 'Remove the rules',
    description:
      'Button that confirms switching off the passphrase rules and discarding them.',
  },

  encryptedAttributesTitle: {
    id: 'protocolBuilder.anonymisation.encryptedAttributesTitle',
    defaultMessage: 'Encrypted attributes',
    description:
      'Heading of the section where a researcher chooses which codebook attributes — the named things an interview records about a node — the participant’s passphrase protects.',
  },
  encryptedAttributesDescription: {
    id: 'protocolBuilder.anonymisation.encryptedAttributesDescription',
    defaultMessage:
      'Select the text attributes for each node type that should be encrypted.',
    description:
      'Description under the heading of the encrypted-attributes section. Only attributes holding text can be encrypted, which is why they are named as text attributes here.',
  },
  storageNotice: {
    id: 'protocolBuilder.anonymisation.storageNotice',
    defaultMessage:
      'Values for encrypted attributes are not stored in the database.',
    description:
      'Notice at the top of the encrypted-attributes section, telling the researcher where an encrypted answer does NOT end up: the database holds only the protected form, so nothing readable is kept there.',
  },
  noTypesEmptyState: {
    id: 'protocolBuilder.anonymisation.noTypesEmptyState',
    defaultMessage:
      'This protocol has no types yet, so there is nothing to encrypt. Add one in the codebook.',
    description:
      'Shown in place of the encrypted-attributes list when the codebook — the protocol’s definition of what an interview records — holds no node types at all, so there are no attributes to offer.',
  },
  noTextAttributes: {
    id: 'protocolBuilder.anonymisation.noTextAttributes',
    defaultMessage:
      'This type has no text attributes, so it has nothing that can be encrypted.',
    description:
      'Shown under one node type’s heading in the encrypted-attributes section when that type has attributes but none of them hold text. Only text can be encrypted.',
  },
  attributeUsedByRule: {
    id: 'protocolBuilder.anonymisation.attributeUsedByRule',
    defaultMessage:
      '{ruleCount, plural, one {"{attributeName}" cannot be encrypted while a rule in {stageNames} compares its answers. Rules are checked without the participant’s passphrase, so that rule could not read the encrypted answers. Remove the rule, or change it to check only whether the attribute is answered.} other {"{attributeName}" cannot be encrypted while # rules in {stageNames} compare its answers. Rules are checked without the participant’s passphrase, so those rules could not read the encrypted answers. Remove those rules, or change them to check only whether the attribute is answered.}}',
    description:
      'Shown in the encrypted-attributes section when a researcher ticks an attribute whose answers a rule already compares (for example, "the name is Alice") — in a stage’s skip logic, a stage’s filter, or the filter of a side panel or of a preset, or conditional text — and the tick is refused. The rule may compare them through a dynamic attribute or a function that uses them. A rule that only checks whether the attribute was answered keeps working once it is encrypted, so it does not count. ruleCount is how many comparing rules there are; attributeName is the researcher’s own name for the attribute; stageNames is the names of the stages that contain those rules, each in quotation marks, already joined into one phrase in the reader’s language. A stage is one step of an interview.',
  },

  attributeMappedFromDataFile: {
    id: 'protocolBuilder.anonymisation.attributeMappedFromDataFile',
    defaultMessage:
      '"{attributeName}" cannot be encrypted while a column of a data file in {stageNames} is mapped to it. Data files are stored in the protocol without encryption, so their columns cannot be mapped to encrypted attributes. To encrypt this attribute, first map the column to another attribute, or leave the column unmapped.',
    description:
      'Shown in the encrypted-attributes section when a researcher ticks an attribute to which a column of a data file is mapped, and the tick is refused. A data file is a file of people that a roster stage or a side panel lists; each of its columns can be mapped to an attribute in that stage’s settings. attributeName is the researcher’s own name for the attribute; stageNames is the names of the stages that map a column to it, each in quotation marks, already joined into one phrase in the reader’s language. A stage is one step of an interview.',
  },

  attributeUsedByTypeRule: {
    id: 'protocolBuilder.anonymisation.attributeUsedByTypeRule',
    defaultMessage:
      '{ruleCount, plural, one {"{attributeName}" cannot be encrypted while a rule in the label or dynamic attributes of the "{typeName}" node type compares its answers. Rules are checked without the participant’s passphrase, so that rule could not read the encrypted answers. Remove the rule, or change it to check only whether the attribute is answered.} other {"{attributeName}" cannot be encrypted while # rules in the label or dynamic attributes of the "{typeName}" node type compare its answers. Rules are checked without the participant’s passphrase, so those rules could not read the encrypted answers. Remove those rules, or change them to check only whether the attribute is answered.}}',
    description:
      'Shown in the encrypted-attributes section when a researcher ticks an attribute whose answers a rule already compares (for example, "the name is Alice") in the label or in a dynamic attribute of the attribute’s own node type, and the tick is refused. The label is the name shown on each node of the type; a dynamic attribute is an attribute whose value is calculated from other values. A rule that only checks whether the attribute was answered keeps working once it is encrypted, so it does not count. ruleCount is how many comparing rules there are; attributeName is the researcher’s own name for the attribute; typeName is the researcher’s own name for the node type, such as "person".',
  },

  attributeUsedByOwnerRule: {
    id: 'protocolBuilder.anonymisation.attributeUsedByOwnerRule',
    defaultMessage:
      '{entity, select, edge {{ruleCount, plural, one {"{attributeName}" cannot be encrypted while a rule in the dynamic attributes of the "{typeName}" edge type compares its answers.} other {"{attributeName}" cannot be encrypted while # rules in the dynamic attributes of the "{typeName}" edge type compare its answers.}}} ego {{ruleCount, plural, one {"{attributeName}" cannot be encrypted while a rule in the dynamic attributes of the participant compares its answers.} other {"{attributeName}" cannot be encrypted while # rules in the dynamic attributes of the participant compare its answers.}}} other {{ruleCount, plural, one {"{attributeName}" cannot be encrypted while a rule in the dynamic attributes of the interview compares its answers.} other {"{attributeName}" cannot be encrypted while # rules in the dynamic attributes of the interview compare its answers.}}}} Rules are checked without the participant’s passphrase, so they cannot read encrypted answers. {ruleCount, plural, one {Remove the rule, or change it to check only whether the attribute is answered.} other {Remove those rules, or change them to check only whether the attribute is answered.}}',
    description:
      'Shown in the encrypted-attributes section when a researcher ticks an attribute whose answers a rule already compares in a dynamic attribute of an edge type, of the participant or of the interview, and the tick is refused. A dynamic attribute is an attribute whose value is calculated from other values. entity is edge, ego (the participant) or interview; ruleCount is how many comparing rules there are; attributeName is the researcher’s own name for the attribute; typeName is the researcher’s own name for the edge type.',
  },

  attributeDecidesStageFunction: {
    id: 'protocolBuilder.anonymisation.attributeDecidesStageFunction',
    defaultMessage:
      '"{attributeName}" cannot be encrypted while a function in {stageNames} uses its answers to decide which attribute to read or how many letters to take. An encrypted answer cannot be read without the participant’s passphrase, so the result of the function would not be known. Choose another value for the function first.',
    description:
      'Shown in the encrypted-attributes section when a researcher ticks an attribute whose answers a function uses to decide what it reads, and the tick is refused. A function is a calculation that Network Canvas provides, such as First letters. attributeName is the researcher’s own name for the attribute; stageNames is the names of the stages that contain such a function, each in quotation marks, already joined into one phrase in the reader’s language. A stage is one step of an interview.',
  },

  attributeDecidesOwnerFunction: {
    id: 'protocolBuilder.anonymisation.attributeDecidesOwnerFunction',
    defaultMessage:
      '{entity, select, node {"{attributeName}" cannot be encrypted while a function in the label or dynamic attributes of the "{typeName}" node type uses its answers to decide which attribute to read or how many letters to take.} edge {"{attributeName}" cannot be encrypted while a function in the dynamic attributes of the "{typeName}" edge type uses its answers to decide which attribute to read or how many letters to take.} ego {"{attributeName}" cannot be encrypted while a function in the dynamic attributes of the participant uses its answers to decide which attribute to read or how many letters to take.} other {"{attributeName}" cannot be encrypted while a function in the dynamic attributes of the interview uses its answers to decide which attribute to read or how many letters to take.}} An encrypted answer cannot be read without the participant’s passphrase, so the result of the function would not be known. Choose another value for the function first.',
    description:
      'Shown in the encrypted-attributes section when a researcher ticks an attribute whose answers a function in the codebook uses to decide what it reads, and the tick is refused. A function is a calculation that Network Canvas provides, such as First letters. entity is node, edge, ego (the participant) or interview; attributeName is the researcher’s own name for the attribute; typeName is the researcher’s own name for the node or edge type.',
  },

  attributeReadByDynamicAttribute: {
    id: 'protocolBuilder.anonymisation.attributeReadByDynamicAttribute',
    defaultMessage:
      '{count, plural, one {"{attributeName}" cannot be encrypted while the dynamic attribute {dynamicAttributeNames} uses its answers, because only a dynamic attribute of type Text can use the answers to an encrypted attribute. Change the value of the dynamic attribute first.} other {"{attributeName}" cannot be encrypted while the dynamic attributes {dynamicAttributeNames} use its answers, because only a dynamic attribute of type Text can use the answers to an encrypted attribute. Change the values of those dynamic attributes first.}}',
    description:
      'Shown in the encrypted-attributes section when a researcher ticks an attribute whose answers are used by a dynamic attribute of another type than Text, and the tick is refused. A dynamic attribute is an attribute whose value is calculated from other values. count is how many such dynamic attributes there are; attributeName is the researcher’s own name for the attribute; dynamicAttributeNames is the names of the dynamic attributes, each in quotation marks, already joined into one phrase in the reader’s language. “Text” is the name of a type of attribute.',
  },

  typeSwitchDescription: {
    id: 'protocolBuilder.anonymisation.typeSwitchDescription',
    defaultMessage:
      'Enable encryption for attributes belonging to this node type.',
    description:
      'Description under one node type’s own switch in the encrypted-attributes section, saying what switching it on is for. A node type is a kind of thing an interview records, such as "person".',
  },
  clearTypeConfirmTitle: {
    id: 'protocolBuilder.anonymisation.clearTypeConfirmTitle',
    defaultMessage: 'This will clear selected attributes',
    description:
      'Title of the confirmation shown when a researcher switches encryption off for a whole node type, which un-encrypts every attribute of that type at once.',
  },
  clearTypeConfirmDescription: {
    id: 'protocolBuilder.anonymisation.clearTypeConfirmDescription',
    defaultMessage:
      'This will deselect all encrypted attributes for the {typeName} node type. Do you want to continue?',
    description:
      'Body of the confirmation shown when a researcher switches encryption off for a whole node type. typeName is the researcher’s own name for the type, such as "person".',
  },
  clearTypeConfirmLabel: {
    id: 'protocolBuilder.anonymisation.clearTypeConfirmLabel',
    defaultMessage: 'Clear encrypted attributes',
    description:
      'Label of the button that confirms un-encrypting every attribute of one node type at once.',
  },
});
