import { z } from 'zod';

import { withUniqueObjectIds } from '../../../utils/protocolObjectIds.ts';
import { PanelFormSchema } from '../common/index.ts';
import { nodeStageSubjectFor } from '../common/subjects.ts';
import {
  type BoundWording,
  type ContextualBinding,
  contextualBinding,
  type ContextualValueId,
  EVERY_VERSION,
  type RequiredPlacements,
} from '../contextual-values.ts';
import { entityAttributeReference } from '../entity-attribute-reference.ts';
import { entityTypeReference } from '../entity-type-reference.ts';
import {
  FRAMING_SETTINGS,
  PEDIGREE_COMPLETENESS_SCOPES,
  PEDIGREE_GENDER_WORDS,
} from '../family-pedigree-values.ts';
import {
  builtInStageWording,
  type LocalizedString,
  localizedString,
  nonBlankText,
} from '../localized-string.ts';
import { protocolObjectId } from '../protocol-object-id.ts';
import { categoricalOptionValueSchema } from '../variables/variable.ts';
import { baseStageSchema } from './base.ts';

/**
 * Stable identities for the pedigree's structural slots — the attributes the
 * interface derives from the family the participant draws, which nothing else
 * in the protocol may also write. Architect's slot pickers name them to exempt
 * themselves from the exclusivity check.
 */
export const FAMILY_PEDIGREE_SLOTS = {
  egoAttribute: 'familyPedigree.nodeConfiguration.egoAttribute',
  relationshipKindAttribute: 'familyPedigree.edgeConfiguration.kindAttribute',
  gestationalCarrierAttribute:
    'familyPedigree.edgeConfiguration.gestationalCarrierAttribute',
  currentPartnerAttribute:
    'familyPedigree.edgeConfiguration.currentPartnerAttribute',
  relativesNotRecordedAttribute:
    'familyPedigree.completeness.relativesNotRecordedAttribute',
  relationshipToParticipantAttribute:
    'familyPedigree.nodeConfiguration.relationshipToParticipantAttribute',
} as const;

/**
 * Which kinship words one gender identity option takes. `value` is the option's
 * value in the bound attribute's codebook options.
 */
const GenderIdentityTermSchema = z.strictObject({
  value: categoricalOptionValueSchema,
  words: z.enum(PEDIGREE_GENDER_WORDS),
});

/**
 * Collecting gender identity, which is optional.
 *
 * - Absent: the participant is not asked about gender identity. The gendered
 *   framing's words follow sex assigned at birth instead: female takes
 *   feminine words, male masculine words, and anything else or unanswered
 *   neutral ones.
 * - Present: the participant is asked, and `terms` decides the words. An
 *   option whose words are `unknown`, or an unanswered question, names a
 *   biological parent from sex assigned at birth ("biological mother").
 *
 * The gamete framing is unaffected: it never uses gendered words.
 *
 * The researcher defines the attribute's options, but the options are managed
 * by this stage: they can be added, removed, relabelled or re-valued only from
 * the pedigree stage that binds the attribute (see `stageManagedOptions`), so
 * the words below cannot drift from them. No other stage may manage the same
 * attribute's options, because its words would not follow an edit made here. Other parts of the protocol may still
 * write the attribute. A `terms` entry whose value is not (or is no longer) one
 * of the attribute's options is ignored by the interview, as if the option had
 * been left out; no value may be listed twice.
 */
const GenderIdentitySchema = z.strictObject({
  // Categorical attribute holding gender identity. (A person's symbol is the
  // person type's codebook shape, which the researcher may map to this or to
  // sex assigned at birth.)
  attribute: entityAttributeReference({
    subject: 'stageSubject',
    usage: 'unvalidatedAttribute',
    requireType: ['categorical'],
    stageManagedOptions: {
      owner: 'the kinship words each option takes',
    },
  }),
  // Which kinship words each option takes (mother or father, sister or
  // brother, parent or sibling). An option not listed takes neutral words.
  // `unknown` marks an option meaning the person's gender is not known, so a
  // biological parent is named from their sex assigned at birth ("biological
  // mother").
  terms: z.array(GenderIdentityTermSchema),
});

/**
 * Binds the interface to the person node type: the attributes it records about
 * every family member. The name, gender identity (where asked) and sex
 * assigned at birth are asked in the side panel, before any researcher-defined
 * field; the participant marker is set by the interface itself.
 */
export const NodeConfigurationSchema = z.strictObject({
  // Text attribute holding the person's name, typed in the side panel.
  nameAttribute: entityAttributeReference({
    subject: 'stageSubject',
    usage: 'validatedAttribute',
    requireType: ['text'],
  }),
  // The question asking that name, and the hint beneath it, worded like a
  // form field's prompt and hint. Network Canvas supplies both, and the
  // interview always shows both: a stage holds either only where its author
  // changed the wording, or writes in a language Network Canvas has none in.
  nameField: z
    .strictObject({
      prompt: localizedString(
        nonBlankText(),
        { format: 'plain', lines: 'single' },
        { dynamicValues: 'stageText' },
      ).optional(),
      hint: localizedString(
        nonBlankText(),
        { format: 'markdown', lines: 'single' },
        { dynamicValues: 'stageText' },
      ).optional(),
    })
    .optional(),
  // Optional: the gender identity question and the words it decides. See
  // `GenderIdentitySchema`.
  genderIdentity: GenderIdentitySchema.optional(),
  // Categorical attribute holding sex assigned at birth.
  sexAssignedAtBirthAttribute: entityAttributeReference({
    subject: 'stageSubject',
    usage: 'unvalidatedAttribute',
    requireType: ['categorical'],
    ownedOptions: 'pedigreeSexAssignedAtBirth',
  }),
  // Boolean attribute marking the participant.
  egoAttribute: entityAttributeReference({
    subject: 'stageSubject',
    usage: 'unvalidatedAttribute',
    requireType: ['boolean'],
    exclusive: {
      slot: FAMILY_PEDIGREE_SLOTS.egoAttribute,
      owner: 'the Family Pedigree interface, which marks the participant',
    },
  }),
  // Optional: a categorical attribute holding each person's relationship to
  // the participant (`PEDIGREE_RELATIONSHIPS_TO_PARTICIPANT`), so that later
  // stages can filter and skip on it. Worked out from the family, not asked:
  // written for everyone connected to the participant each time they leave
  // the stage, and cleared for anyone no longer connected.
  relationshipToParticipantAttribute: entityAttributeReference({
    subject: 'stageSubject',
    usage: 'unvalidatedAttribute',
    requireType: ['categorical'],
    exclusive: {
      slot: FAMILY_PEDIGREE_SLOTS.relationshipToParticipantAttribute,
      owner:
        "the Family Pedigree interface, which records each person's relationship to the participant",
    },
    ownedOptions: 'pedigreeRelationshipToParticipant',
  }).optional(),
});

/**
 * Binds the interface to the edge type every family relationship is stored as,
 * and the attributes the interface writes onto it.
 */
export const EdgeConfigurationSchema = z.strictObject({
  type: entityTypeReference({ entity: 'edge' }),
  // Categorical attribute holding the relationship's kind: partner, or the
  // kind of parent the edge's source is to its target.
  kindAttribute: entityAttributeReference({
    subject: { sibling: 'type', entity: 'edge' },
    usage: 'unvalidatedAttribute',
    requireType: ['categorical'],
    exclusive: {
      slot: FAMILY_PEDIGREE_SLOTS.relationshipKindAttribute,
      owner:
        'the Family Pedigree interface, which records the kind of each family relationship',
    },
    ownedOptions: 'pedigreeRelationship',
  }),
  // Boolean attribute on a parent edge: this parent carried the pregnancy.
  // Any kind of parent but a partner may have carried it: a biological,
  // adoptive or social parent who carried the child (a legal co-mother who
  // gave birth is an adoptive or social parent who carried), a donor who
  // carried (a traditional surrogate), or a surrogate, who always did. A
  // child has at most one parent who carried them. Never set on a partner or
  // twin edge.
  gestationalCarrierAttribute: entityAttributeReference({
    subject: { sibling: 'type', entity: 'edge' },
    usage: 'unvalidatedAttribute',
    requireType: ['boolean'],
    exclusive: {
      slot: FAMILY_PEDIGREE_SLOTS.gestationalCarrierAttribute,
      owner:
        'the Family Pedigree interface, which records who carried each pregnancy',
    },
  }),
  // Boolean attribute on a partner edge: the partnership is current.
  currentPartnerAttribute: entityAttributeReference({
    subject: { sibling: 'type', entity: 'edge' },
    usage: 'unvalidatedAttribute',
    requireType: ['boolean'],
    exclusive: {
      slot: FAMILY_PEDIGREE_SLOTS.currentPartnerAttribute,
      owner:
        'the Family Pedigree interface, which records whether a partnership is current',
    },
  }),
});

/**
 * What wording about one person may show: whether that person is the
 * participant (`isYou`), so the text can say "you", and their name as the
 * participant has it, which every version about someone else must show. The
 * tracker's texts and several of the stage's words share it.
 */
export const PEDIGREE_PERSON_BINDING = contextualBinding({
  isYou: { value: 'personIsParticipant' },
  name: { value: 'personName', required: [{ isYou: 'false' }] },
});

const personMessage = () => builtInStageWording(PEDIGREE_PERSON_BINDING);

/**
 * The tracker's wording, by the kind of thing it says is missing
 * (`CompletenessItem.kind` in the interview): the entry in its list
 * (`listItem`), the button recording that a person has no siblings or
 * children (`noneButton`), and the side panel's question about them
 * (`question`). Network Canvas supplies all of it; the interview shows
 * Network Canvas's wording for any of it a stage omits.
 */
const CompletenessTextSchema = z.strictObject({
  parents: z
    .strictObject({
      listItem: personMessage(),
    })
    .optional(),
  siblings: z
    .strictObject({
      listItem: personMessage(),
      noneButton: personMessage(),
      question: personMessage(),
    })
    .optional(),
  children: z
    .strictObject({
      listItem: personMessage(),
      noneButton: personMessage(),
      question: personMessage(),
    })
    .optional(),
  details: z
    .strictObject({
      listItem: personMessage(),
    })
    .optional(),
});

/**
 * How much of the family the participant must record before continuing.
 * `recommended` lets them continue after being shown what is missing;
 * `required` does not.
 */
export const CompletenessSchema = z.strictObject({
  scope: z.enum(PEDIGREE_COMPLETENESS_SCOPES),
  enforcement: z.enum(['required', 'recommended']),
  // Categorical attribute on a person recording that they have no siblings
  // or children, or that the participant does not know of any.
  relativesNotRecordedAttribute: entityAttributeReference({
    subject: 'stageSubject',
    usage: 'unvalidatedAttribute',
    requireType: ['categorical'],
    exclusive: {
      slot: FAMILY_PEDIGREE_SLOTS.relativesNotRecordedAttribute,
      owner:
        'the Family Pedigree interface, which records relatives a participant says are not in their family',
    },
    ownedOptions: 'pedigreeRelativesNotRecorded',
  }),
  itemText: CompletenessTextSchema.optional(),
  // Shown under the tracker when the family is only recommended. Kept under
  // either enforcement, so switching between them loses no wording.
  recommendedNote: builtInStageWording(),
});

/**
 * The prompt id the interview gives the family-building step, which comes
 * before every nomination prompt. It is not a UUID, so no nomination prompt
 * can share it.
 */
export const FAMILY_PEDIGREE_BUILD_PROMPT_ID = 'pedigree';

/**
 * A question asked of the whole family once it is drawn, such as "Who in
 * your family has had heart disease?". The participant selects everyone it
 * applies to, which sets a boolean attribute to true on them. Selecting
 * someone again deselects them and sets it to false; anyone never selected
 * has it unset.
 */
const NominationPromptSchema = z.strictObject({
  id: protocolObjectId('prompt'),
  text: localizedString(
    nonBlankText(),
    { format: 'markdown', lines: 'single' },
    {
      dynamicValues: 'prompt',
    },
  ),
  attribute: entityAttributeReference({
    subject: 'stageSubject',
    usage: 'unvalidatedAttribute',
    requireType: ['boolean'],
  }),
  // Limits the question to people of one sex assigned at birth, for a
  // condition only they can have: people recorded as the other sex cannot be
  // selected. Anyone else can, including people whose sex at birth is
  // intersex, unknown, or not recorded.
  onlyForSexAssignedAtBirth: z.enum(['female', 'male']).optional(),
});

/** Every kinship term the relative label may name. */
export const PEDIGREE_RELATIVE_TERMS = [
  'mother',
  'father',
  'parent',
  'eggParent',
  'spermParent',
  'biologicalMother',
  'biologicalFather',
  'adoptiveMother',
  'adoptiveFather',
  'adoptiveParent',
  'stepmother',
  'stepfather',
  'stepparent',
  'eggDonor',
  'spermDonor',
  'donor',
  'surrogate',
  'daughter',
  'son',
  'child',
  'stepdaughter',
  'stepson',
  'stepchild',
  'donorConceivedChild',
  'surrogacyChild',
  'sister',
  'brother',
  'sibling',
  'halfSister',
  'halfBrother',
  'halfSibling',
  'adoptiveSister',
  'adoptiveBrother',
  'adoptiveSibling',
  'stepsister',
  'stepbrother',
  'stepsibling',
  'partner',
  'formerPartner',
  'grandmother',
  'grandfather',
  'grandparent',
  'maternalGrandmother',
  'maternalGrandfather',
  'maternalGrandparent',
  'paternalGrandmother',
  'paternalGrandfather',
  'paternalGrandparent',
  'greatGrandmother',
  'greatGrandfather',
  'greatGrandparent',
  'stepGrandmother',
  'stepGrandfather',
  'stepGrandparent',
  'granddaughter',
  'grandson',
  'grandchild',
  'greatGranddaughter',
  'greatGrandson',
  'greatGrandchild',
  'aunt',
  'uncle',
  'maternalAunt',
  'maternalUncle',
  'paternalAunt',
  'paternalUncle',
  'parentsSibling',
  'greatAunt',
  'greatUncle',
  'grandparentsSibling',
  'niece',
  'nephew',
  'siblingsChild',
  'cousin',
  'motherInLaw',
  'fatherInLaw',
  'parentInLaw',
  'sisterInLaw',
  'brotherInLaw',
  'siblingInLaw',
  'daughterInLaw',
  'sonInLaw',
  'childInLaw',
] as const;

/** A value that is not required in any version. */
const bound = <V extends ContextualValueId>(value: V) => ({ value }) as const;

/** A value that every version of the message must show. */
const shown = <V extends ContextualValueId>(value: V) =>
  ({ value, required: EVERY_VERSION }) as const;

/**
 * A value that the message must show in the versions named: those whose
 * cases include every case one of `versions` lists.
 */
const shownWhen = <V extends ContextualValueId>(
  value: V,
  ...versions: RequiredPlacements
) => ({ value, required: versions }) as const;

/** Who the participant is, among the cases a message distinguishes. */
const whoIs = <const C extends readonly string[]>(...cases: C) =>
  ({ value: 'whoIsParticipant', cases }) as const;

/**
 * What a message about two people may show: whether the first is the
 * participant. It names the second always, and the first unless they are the
 * participant.
 */
const TWO_PEOPLE_BINDING = {
  firstIsYou: bound('firstIsParticipant'),
  first: shownWhen('firstPersonName', { firstIsYou: 'false' }),
  second: shown('secondPersonName'),
} as const satisfies ContextualBinding;

/** What a message about a family member and one of their twins may show:
 * whether either is the participant. It names whoever is not. */
const TWIN_PAIR_BINDING = {
  who: whoIs('personIsYou', 'twinIsYou'),
  name: shownWhen('personName', { who: 'twinIsYou' }, { who: 'other' }),
  twin: shownWhen('twinName', { who: 'personIsYou' }, { who: 'other' }),
} as const satisfies ContextualBinding;

/** What a message naming the answers it makes unavailable may show: the
 * answers, already joined into a list, which it must show, and how many
 * there are. */
const UNAVAILABLE_ANSWERS_BINDING = {
  answers: shown('unavailableAnswers'),
  count: bound('numberOfAnswers'),
} as const satisfies ContextualBinding;

/**
 * What each of the Family Pedigree's wording settings with contextual values
 * may show, by setting: each argument name its catalogs use, with the
 * contextual value it is (see `contextual-values.ts`), and which versions of
 * the message must show it. A person is named wherever the message is not
 * addressed to them as "you", and a value the message is about (an answer, a
 * kinship term) is always shown. The same holds for Network Canvas's wording
 * and for any rewording or translation of it.
 */
export const PEDIGREE_WORDING_BINDINGS = {
  biologicalParentBoth: contextualBinding(TWO_PEOPLE_BINDING),
  carriedSiblingsPregnancyLabel: contextualBinding({
    single: bound('aboutOnePerson'),
    count: shownWhen('numberOfPeople', { single: 'false' }),
    isYou: bound('personIsParticipant'),
    name: shownWhen('personName', { single: 'true', isYou: 'false' }),
  }),
  changeWouldCutOff: contextualBinding({
    count: bound('numberOfPeople'),
    names: shown('peopleNames'),
  }),
  childKindDonor: contextualBinding({ isYou: bound('personIsParticipant') }),
  childKindSocial: contextualBinding({ isYou: bound('personIsParticipant') }),
  childKindSurrogate: contextualBinding({
    isYou: bound('personIsParticipant'),
  }),
  disconnectStandIn: contextualBinding({
    childIsYou: bound('childIsParticipant'),
    child: shownWhen('childName', { childIsYou: 'false' }),
    standIn: shown('standInLabel'),
  }),
  carrierReplaced: contextualBinding({
    answer: shown('unavailableAnswer'),
    who: whoIs('carrierIsYou', 'childIsYou'),
    carrier: shownWhen('carrierName', { who: 'childIsYou' }, { who: 'other' }),
    child: shownWhen('childName', { who: 'carrierIsYou' }, { who: 'other' }),
  }),
  connectParent: contextualBinding({
    parentIsYou: bound('parentIsParticipant'),
    parent: shownWhen('parentName', { parentIsYou: 'false' }),
    childIsYou: bound('childIsParticipant'),
    child: shownWhen(
      'childName',
      { childIsYou: 'false' },
      { parentIsYou: 'true' },
    ),
  }),
  connectPartners: contextualBinding({
    current: bound('partnershipIsCurrent'),
    ...TWO_PEOPLE_BINDING,
  }),
  connectQuestion: contextualBinding(TWO_PEOPLE_BINDING),
  disconnectConfirmTitle: contextualBinding(TWO_PEOPLE_BINDING),
  disconnectWouldCutOff: contextualBinding({
    count: bound('numberOfPeople'),
    names: shown('peopleNames'),
  }),
  geneticParentReplaced: contextualBinding({
    answer: shown('unavailableAnswer'),
    who: whoIs('parentIsYou', 'childIsYou'),
    parent: shownWhen('parentName', { who: 'childIsYou' }, { who: 'other' }),
    child: shownWhen('childName', { who: 'parentIsYou' }, { who: 'other' }),
  }),
  generatedLabelOf: contextualBinding({
    relation: {
      value: 'relation',
      cases: ['partner', 'formerPartner', 'parent', 'sibling', 'owner'],
    },
    isYou: bound('personIsParticipant'),
    term: shown('relationshipWord'),
    // Someone else's relative is named after them, except where the label
    // names its owner instead.
    name: shownWhen(
      'personName',
      { relation: 'partner', isYou: 'false' },
      { relation: 'formerPartner', isYou: 'false' },
      { relation: 'parent', isYou: 'false' },
      { relation: 'sibling', isYou: 'false' },
      { relation: 'other', isYou: 'false' },
    ),
    owner: shownWhen('ownerName', { relation: 'owner' }),
  }),
  identicalTwinSharesParents: contextualBinding({
    ...TWIN_PAIR_BINDING,
    answer: shown('unavailableAnswer'),
  }),
  otherParentBiologicalLabel: contextualBinding({
    otherIsYou: bound('otherParentIsParticipant'),
    other: shownWhen('coParentName', { otherIsYou: 'false' }),
  }),
  panelTitle: contextualBinding({
    relation: {
      value: 'relation',
      cases: ['edit', 'parent', 'sibling', 'partner'],
    },
    ...PEDIGREE_PERSON_BINDING,
  }),
  parentCarriedLabel: contextualBinding({
    named: bound('personHasName'),
    parentIsYou: bound('parentIsParticipant'),
    parent: shownWhen('parentName', { named: 'true', parentIsYou: 'false' }),
  }),
  parentKindCarrier: contextualBinding({ parentKind: shown('parentKind') }),
  parentLinkKindLabel: contextualBinding({
    parentIsYou: bound('parentIsParticipant'),
    personIsYou: bound('personIsParticipant'),
    parent: shownWhen('parentName', { parentIsYou: 'false' }),
    child: shownWhen(
      'childName',
      { personIsYou: 'false' },
      { parentIsYou: 'true' },
    ),
  }),
  placeholderParentsNote: contextualBinding({
    shared: { value: 'sharedParents', cases: ['eggParent', 'spermParent'] },
    framing: { value: 'parentWording', cases: ['gamete'] },
  }),
  relativeTerm: contextualBinding({
    term: { value: 'relativeKind', cases: PEDIGREE_RELATIVE_TERMS },
  }),
  removeConfirmDescription: contextualBinding({
    hasOthers: bound('othersWouldBeRemoved'),
    count: bound('numberOfPeople'),
    names: shownWhen('peopleNames', { hasOthers: 'true' }),
  }),
  removeConfirmTitle: contextualBinding({ name: shown('personName') }),
  sexChangeClearsCoParentSex: contextualBinding({
    who: whoIs('personIsYou', 'childIsYou', 'coParentIsYou'),
    coParent: shownWhen(
      'coParentName',
      { who: 'personIsYou' },
      { who: 'childIsYou' },
      { who: 'other' },
    ),
    children: shownWhen(
      'childrenNames',
      { who: 'personIsYou' },
      { who: 'coParentIsYou' },
      { who: 'other' },
    ),
    sex: shown('sexAtBirth'),
  }),
  sexChangeEndsCarrying: contextualBinding({
    who: whoIs('personIsYou', 'childIsYou'),
    children: shownWhen(
      'childrenNames',
      { who: 'personIsYou' },
      { who: 'other' },
    ),
    sex: shown('sexAtBirth'),
  }),
  sharedDonorsLabel: contextualBinding({
    ...PEDIGREE_PERSON_BINDING,
    hasSurrogate: bound('surrogateRecorded'),
  }),
  sharedParentCountLabel: contextualBinding(PEDIGREE_PERSON_BINDING),
  sharedParentEggOnly: contextualBinding({
    parent: { value: 'eggOrSpermParent', cases: ['egg'] },
    framing: { value: 'parentWording', cases: ['gamete'] },
  }),
  sharedParentsNotSibling: contextualBinding({
    ...PEDIGREE_PERSON_BINDING,
    chosen: shown('parentsChosen'),
  }),
  sharedSurrogateLabel: contextualBinding(PEDIGREE_PERSON_BINDING),
  siblingTwinLabel: contextualBinding(PEDIGREE_PERSON_BINDING),
  standInPlaceTaken: contextualBinding({
    anchorIsYou: bound('anchorIsParticipant'),
    anchor: shownWhen('anchorName', { anchorIsYou: 'false' }),
    count: bound('numberOfPeople'),
    names: shown('peopleNames'),
  }),
  stillTogetherLabel: contextualBinding({
    named: bound('personHasName'),
    personIsYou: bound('personIsParticipant'),
    partner: shownWhen(
      'partnerName',
      { named: 'true', partnerIsYou: 'false' },
      { named: 'true', personIsYou: 'true' },
    ),
    partnerIsYou: bound('partnerIsParticipant'),
  }),
  twinsLabel: contextualBinding(PEDIGREE_PERSON_BINDING),
  twinZygosityLabel: contextualBinding(TWIN_PAIR_BINDING),
  unavailableAncestor: contextualBinding({
    who: whoIs('parentIsYou', 'childIsYou'),
    parent: shownWhen('parentName', { who: 'childIsYou' }, { who: 'other' }),
    child: shownWhen('childName', { who: 'parentIsYou' }, { who: 'other' }),
  }),
  unavailableBothSameSex: contextualBinding({
    ...UNAVAILABLE_ANSWERS_BINDING,
    ...TWO_PEOPLE_BINDING,
    sex: shown('sexAtBirth'),
  }),
  unavailableCannotCarry: contextualBinding({
    ...UNAVAILABLE_ANSWERS_BINDING,
    who: whoIs('you', 'this'),
    name: shownWhen('personName', { who: 'other' }),
    sex: shown('sexAtBirth'),
  }),
  unavailableCarried: contextualBinding({
    who: whoIs('personIsYou', 'childIsYou'),
    children: shownWhen(
      'childrenNames',
      { who: 'personIsYou' },
      { who: 'other' },
    ),
    sex: shown('sexAtBirth'),
  }),
  unavailableCarrierRecorded: contextualBinding({
    ...UNAVAILABLE_ANSWERS_BINDING,
    who: whoIs('carrierIsYou', 'childIsYou'),
    carrier: shownWhen('carrierName', { who: 'childIsYou' }, { who: 'other' }),
    child: shownWhen('childName', { who: 'carrierIsYou' }, { who: 'other' }),
  }),
  unavailableGeneticParentsFull: contextualBinding({
    ...UNAVAILABLE_ANSWERS_BINDING,
    who: whoIs('childIsYou', 'includesYou'),
    child: shownWhen('childName', { who: 'includesYou' }, { who: 'other' }),
    first: shownWhen(
      'firstPersonName',
      { who: 'childIsYou' },
      { who: 'other' },
    ),
    second: shown('secondPersonName'),
  }),
  unavailableSameSexGeneticParent: contextualBinding({
    ...UNAVAILABLE_ANSWERS_BINDING,
    who: whoIs('coParentIsYou', 'childIsYou'),
    coParent: shownWhen(
      'coParentName',
      { who: 'childIsYou' },
      { who: 'other' },
    ),
    child: shownWhen('childName', { who: 'coParentIsYou' }, { who: 'other' }),
    sex: shown('sexAtBirth'),
  }),
} as const satisfies Readonly<Record<string, ContextualBinding>>;

type BoundWordingKey = keyof typeof PEDIGREE_WORDING_BINDINGS;

const plainWording = () => builtInStageWording();

const boundWording = (key: BoundWordingKey) =>
  builtInStageWording(PEDIGREE_WORDING_BINDINGS[key]);

/**
 * The words the interface shows a participant on this stage, which Network
 * Canvas supplies (`stage-wording/family-pedigree.ts`). A key is named for
 * the message's id in the interface's catalog, so the translations keep the
 * names their messages were written with. The tools, their hints and the
 * framing question, which every Family Pedigree shows alike, are interface
 * text (`interface-text-entries.ts`). A stage that omits a key shows Network
 * Canvas's wording for it.
 *
 * The gender identity question is shown only while the stage asks about
 * gender identity.
 */
export const FamilyPedigreeWordingSchema = z.strictObject({
  alsoParentOfLabel: plainWording(),
  biologicalParentBoth: boundWording('biologicalParentBoth'),
  biologicalParentHint: plainWording(),
  biologicalParentLabel: plainWording(),
  carriedSiblingsPregnancyLabel: boundWording('carriedSiblingsPregnancyLabel'),
  carrierLabel: plainWording(),
  carrierReplaced: boundWording('carrierReplaced'),
  carrierUnknown: plainWording(),
  changeWouldCutOff: boundWording('changeWouldCutOff'),
  childKindAdoptive: plainWording(),
  childKindBiological: plainWording(),
  childKindDonor: boundWording('childKindDonor'),
  childKindLabel: plainWording(),
  childKindSocial: boundWording('childKindSocial'),
  childKindSurrogate: boundWording('childKindSurrogate'),
  connectParent: boundWording('connectParent'),
  connectPartners: boundWording('connectPartners'),
  connectQuestion: boundWording('connectQuestion'),
  disconnectConfirmDescription: plainWording(),
  disconnectConfirmTitle: boundWording('disconnectConfirmTitle'),
  disconnectStandIn: boundWording('disconnectStandIn'),
  disconnectWouldCutOff: boundWording('disconnectWouldCutOff'),
  genderIdentityLabel: plainWording(),
  generatedLabelOf: boundWording('generatedLabelOf'),
  geneticParentReplaced: boundWording('geneticParentReplaced'),
  identicalTwinSharesParents: boundWording('identicalTwinSharesParents'),
  otherParentBiologicalLabel: boundWording('otherParentBiologicalLabel'),
  otherParentLabel: plainWording(),
  otherParentNone: plainWording(),
  otherParentUnknown: plainWording(),
  panelTitle: boundWording('panelTitle'),
  parentCarriedLabel: boundWording('parentCarriedLabel'),
  parentKindCarrier: boundWording('parentKindCarrier'),
  parentKindLabel: plainWording(),
  parentLinkKindLabel: boundWording('parentLinkKindLabel'),
  parentPartnerLabel: plainWording(),
  placeholderParentsNote: boundWording('placeholderParentsNote'),
  relativeTerm: boundWording('relativeTerm'),
  removeConfirmDescription: boundWording('removeConfirmDescription'),
  removeConfirmTitle: boundWording('removeConfirmTitle'),
  sexAssignedAtBirthLabel: plainWording(),
  sexChangeClearsCoParentSex: boundWording('sexChangeClearsCoParentSex'),
  sexChangeEndsCarrying: boundWording('sexChangeEndsCarrying'),
  sharedDonorsLabel: boundWording('sharedDonorsLabel'),
  sharedParentCountBoth: plainWording(),
  sharedParentCountLabel: boundWording('sharedParentCountLabel'),
  sharedParentEggOnly: boundWording('sharedParentEggOnly'),
  sharedParentsNotSibling: boundWording('sharedParentsNotSibling'),
  sharedSurrogateLabel: boundWording('sharedSurrogateLabel'),
  siblingBiologicalParentLabel: plainWording(),
  siblingKindLabel: plainWording(),
  siblingOtherBiologicalParentLabel: plainWording(),
  siblingTwinFraternal: plainWording(),
  siblingTwinHint: plainWording(),
  siblingTwinIdentical: plainWording(),
  siblingTwinLabel: boundWording('siblingTwinLabel'),
  siblingTwinNo: plainWording(),
  siblingTwinUnknown: plainWording(),
  standInPlaceTaken: boundWording('standInPlaceTaken'),
  stillTogetherLabel: boundWording('stillTogetherLabel'),
  twinsHint: plainWording(),
  twinsLabel: boundWording('twinsLabel'),
  twinZygosityLabel: boundWording('twinZygosityLabel'),
  unavailableAncestor: boundWording('unavailableAncestor'),
  unavailableBothSameSex: boundWording('unavailableBothSameSex'),
  unavailableCannotCarry: boundWording('unavailableCannotCarry'),
  unavailableCarried: boundWording('unavailableCarried'),
  unavailableCarrierRecorded: boundWording('unavailableCarrierRecorded'),
  unavailableGeneticParentsFull: boundWording('unavailableGeneticParentsFull'),
  unavailableSameSexGeneticParent: boundWording(
    'unavailableSameSexGeneticParent',
  ),
  zygosityFraternal: plainWording(),
  zygosityIdentical: plainWording(),
  // The participant's own label, which may show their answers from earlier
  // in the interview, such as the name an Ego Form asked for.
  you: builtInStageWording(),
});

export type FamilyPedigreeWording = z.infer<typeof FamilyPedigreeWordingSchema>;

/**
 * The Family Pedigree's wording with a text for every key: what the
 * interview shows, which is the stage's wording over Network Canvas's own.
 */
export type CompleteFamilyPedigreeWording = Readonly<{
  [Key in keyof FamilyPedigreeWording]-?: Key extends BoundWordingKey
    ? BoundWording<(typeof PEDIGREE_WORDING_BINDINGS)[Key]>
    : LocalizedString;
}>;

/** Whether `wording` has a text for every key of the stage's wording. */
export const isCompleteFamilyPedigreeWording = (
  wording: Readonly<Record<string, LocalizedString>>,
): wording is CompleteFamilyPedigreeWording =>
  Object.keys(FamilyPedigreeWordingSchema.shape).every((key) =>
    Object.hasOwn(wording, key),
  );

/**
 * The stage a participant draws their family on.
 *
 * The canvas opens on the participant. A person's add menu (parent, sibling,
 * partner or child) shows while the pointer is over them or keyboard focus is
 * on them, and after a tap once their details panel closes; selecting a person
 * opens their details in a side panel. Each new person is described in that
 * panel: the interface's own questions (name, gender identity where asked,
 * sex assigned at birth), how they are related to the person they are added
 * to, and then the researcher's `form` fields.
 */
export const familyPedigreeStage = withUniqueObjectIds(
  baseStageSchema.extend({
    type: z.literal('FamilyPedigree'),
    subject: nodeStageSubjectFor('FamilyPedigree'),
    prompt: localizedString(
      nonBlankText(),
      { format: 'markdown', lines: 'single' },
      {
        dynamicValues: 'prompt',
      },
    ),
    nodeConfiguration: NodeConfigurationSchema,
    edgeConfiguration: EdgeConfigurationSchema,
    // Which words describe family members, or `participantPreference` to let
    // the participant choose. Absent: `gendered`.
    framing: z.enum(FRAMING_SETTINGS).optional(),
    // Absent: the participant may continue with any family they have drawn.
    completeness: CompletenessSchema.optional(),
    // Researcher-defined person fields, asked after the interface's own.
    form: PanelFormSchema.optional(),
    // Asked in turn once the family is drawn, each its own prompt.
    nominationPrompts: z.array(NominationPromptSchema).min(1).optional(),
    // The words the interface shows, which Network Canvas supplies.
    wording: FamilyPedigreeWordingSchema.optional(),
  }),
);

export type FamilyPedigreeStageDefinition = z.infer<typeof familyPedigreeStage>;
export type FamilyPedigreeNodeConfiguration = z.infer<
  typeof NodeConfigurationSchema
>;
export type FamilyPedigreeEdgeConfiguration = z.infer<
  typeof EdgeConfigurationSchema
>;
export type FamilyPedigreeCompleteness = z.infer<typeof CompletenessSchema>;
export type FamilyPedigreeNominationPrompt = z.infer<
  typeof NominationPromptSchema
>;
