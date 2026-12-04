import type { MessageDescriptor } from '@codaco/app-i18n/messages';

import { familyPedigreeMessages as messages } from './pedigreeMessages.ts';
import { pedigreeWordingHints as hints } from './pedigreeWordingHints.ts';

/**
 * A setting the stage holds only while its configuration is on. The schema
 * requires it then, so the editor shows it then and no other time.
 */
export type WordingGate =
  | 'choosesFraming'
  | 'asksGenderIdentity'
  | 'checksCompleteness';

type WordingSetting = Readonly<{
  /** The setting's dotted path under its group's `root`. */
  key: string;
  label: MessageDescriptor;
  gate?: WordingGate;
  hint?: MessageDescriptor;
}>;

export type WordingGroup = Readonly<{
  /** Names the group. */
  id: string;
  /** Where the group's settings sit in the stage. */
  root: 'wording' | 'completeness';
  /** Set for a group the stage holds only while its configuration is on. */
  gate?: WordingGate;
  settings: readonly WordingSetting[];
}>;

/** The stage path of one of a group's settings. */
export const settingPath = (group: WordingGroup, setting: WordingSetting) =>
  `${group.root}.${setting.key}`;

/**
 * The words in the order a participant meets them: first the canvas they
 * draw on, then the connections they make, then the side panel for each
 * family member they add, and last the checklist of what is still needed,
 * which only a stage with a completeness requirement shows.
 */
export const PARTICIPANT_WORDING_GROUPS: readonly WordingGroup[] = [
  {
    id: 'drawing',
    root: 'wording',
    settings: [
      {
        key: 'placeholderParentsNote',
        label: messages.wordingPlaceholderParentsNote,
        hint: hints.placeholderParentsNote,
      },
      {
        key: 'generatedLabelOf',
        label: messages.wordingGeneratedLabelOf,
        hint: hints.generatedLabelOf,
      },
      {
        key: 'relativeTerm',
        label: messages.wordingRelativeTerm,
        hint: hints.relativeTerm,
      },
      {
        key: 'you',
        label: messages.wordingYou,
        hint: hints.you,
      },
    ],
  },
  {
    id: 'connecting',
    root: 'wording',
    settings: [
      {
        key: 'connectQuestion',
        label: messages.wordingConnectQuestion,
        hint: hints.connectQuestion,
      },
      {
        key: 'connectParent',
        label: messages.wordingConnectParent,
        hint: hints.connectParent,
      },
      {
        key: 'connectPartners',
        label: messages.wordingConnectPartners,
        hint: hints.connectPartners,
      },
      {
        key: 'disconnectConfirmTitle',
        label: messages.wordingDisconnectConfirmTitle,
        hint: hints.disconnectConfirmTitle,
      },
      {
        key: 'disconnectConfirmDescription',
        label: messages.wordingDisconnectConfirmDescription,
        hint: hints.disconnectConfirmDescription,
      },
      {
        key: 'disconnectWouldCutOff',
        label: messages.wordingDisconnectWouldCutOff,
        hint: hints.disconnectWouldCutOff,
      },
      {
        key: 'disconnectStandIn',
        label: messages.wordingDisconnectStandIn,
        hint: hints.disconnectStandIn,
      },
      {
        key: 'changeWouldCutOff',
        label: messages.wordingChangeWouldCutOff,
        hint: hints.changeWouldCutOff,
      },
      {
        key: 'unavailableAncestor',
        label: messages.wordingUnavailableAncestor,
        hint: hints.unavailableAncestor,
      },
      {
        key: 'removeConfirmTitle',
        label: messages.wordingRemoveConfirmTitle,
        hint: hints.removeConfirmTitle,
      },
      {
        key: 'removeConfirmDescription',
        label: messages.wordingRemoveConfirmDescription,
        hint: hints.removeConfirmDescription,
      },
      {
        key: 'stillTogetherLabel',
        label: messages.wordingStillTogetherLabel,
        hint: hints.stillTogetherLabel,
      },
    ],
  },
  {
    id: 'adding',
    root: 'wording',
    settings: [
      {
        key: 'panelTitle',
        label: messages.wordingPanelTitle,
        hint: hints.panelTitle,
      },
      {
        key: 'parentKindLabel',
        label: messages.wordingParentKindLabel,
        hint: hints.parentKindLabel,
      },
      {
        key: 'parentKindCarrier',
        label: messages.wordingParentKindCarrier,
        hint: hints.parentKindCarrier,
      },
      {
        key: 'biologicalParentLabel',
        label: messages.wordingBiologicalParentLabel,
        hint: hints.biologicalParentLabel,
      },
      {
        key: 'biologicalParentHint',
        label: messages.wordingBiologicalParentHint,
        hint: hints.biologicalParentHint,
      },
      {
        key: 'biologicalParentBoth',
        label: messages.wordingBiologicalParentBoth,
        hint: hints.biologicalParentBoth,
      },
      {
        key: 'carrierLabel',
        label: messages.wordingCarrierLabel,
        hint: hints.carrierLabel,
      },
      {
        key: 'carrierUnknown',
        label: messages.wordingCarrierUnknown,
        hint: hints.carrierUnknown,
      },
      {
        key: 'otherParentLabel',
        label: messages.wordingOtherParentLabel,
        hint: hints.otherParentLabel,
      },
      {
        key: 'otherParentNone',
        label: messages.wordingOtherParentNone,
        hint: hints.otherParentNone,
      },
      {
        key: 'otherParentUnknown',
        label: messages.wordingOtherParentUnknown,
        hint: hints.otherParentUnknown,
      },
      {
        key: 'otherParentBiologicalLabel',
        label: messages.wordingOtherParentBiologicalLabel,
        hint: hints.otherParentBiologicalLabel,
      },
      {
        key: 'parentPartnerLabel',
        label: messages.wordingParentPartnerLabel,
        hint: hints.parentPartnerLabel,
      },
      {
        key: 'parentLinkKindLabel',
        label: messages.wordingParentLinkKindLabel,
        hint: hints.parentLinkKindLabel,
      },
      {
        key: 'parentCarriedLabel',
        label: messages.wordingParentCarriedLabel,
        hint: hints.parentCarriedLabel,
      },
      {
        key: 'sharedParentCountLabel',
        label: messages.wordingSharedParentCountLabel,
        hint: hints.sharedParentCountLabel,
      },
      {
        key: 'sharedParentCountBoth',
        label: messages.wordingSharedParentCountBoth,
        hint: hints.sharedParentCountBoth,
      },
      {
        key: 'sharedParentEggOnly',
        label: messages.wordingSharedParentEggOnly,
        hint: hints.sharedParentEggOnly,
      },
      {
        key: 'sharedDonorsLabel',
        label: messages.wordingSharedDonorsLabel,
        hint: hints.sharedDonorsLabel,
      },
      {
        key: 'sharedSurrogateLabel',
        label: messages.wordingSharedSurrogateLabel,
        hint: hints.sharedSurrogateLabel,
      },
      {
        key: 'sharedParentsNotSibling',
        label: messages.wordingSharedParentsNotSibling,
        hint: hints.sharedParentsNotSibling,
      },
      {
        key: 'siblingKindLabel',
        label: messages.wordingSiblingKindLabel,
        hint: hints.siblingKindLabel,
      },
      {
        key: 'siblingBiologicalParentLabel',
        label: messages.wordingSiblingBiologicalParentLabel,
        hint: hints.siblingBiologicalParentLabel,
      },
      {
        key: 'siblingOtherBiologicalParentLabel',
        label: messages.wordingSiblingOtherBiologicalParentLabel,
        hint: hints.siblingOtherBiologicalParentLabel,
      },
      {
        key: 'siblingTwinLabel',
        label: messages.wordingSiblingTwinLabel,
        hint: hints.siblingTwinLabel,
      },
      {
        key: 'siblingTwinHint',
        label: messages.wordingSiblingTwinHint,
        hint: hints.siblingTwinHint,
      },
      {
        key: 'siblingTwinNo',
        label: messages.wordingSiblingTwinNo,
        hint: hints.siblingTwinNo,
      },
      {
        key: 'siblingTwinIdentical',
        label: messages.wordingSiblingTwinIdentical,
        hint: hints.siblingTwinIdentical,
      },
      {
        key: 'siblingTwinFraternal',
        label: messages.wordingSiblingTwinFraternal,
        hint: hints.siblingTwinFraternal,
      },
      {
        key: 'siblingTwinUnknown',
        label: messages.wordingSiblingTwinUnknown,
        hint: hints.siblingTwinUnknown,
      },
      {
        key: 'carriedSiblingsPregnancyLabel',
        label: messages.wordingCarriedSiblingsPregnancyLabel,
        hint: hints.carriedSiblingsPregnancyLabel,
      },
      {
        key: 'childKindLabel',
        label: messages.wordingChildKindLabel,
        hint: hints.childKindLabel,
      },
      {
        key: 'childKindBiological',
        label: messages.wordingChildKindBiological,
        hint: hints.childKindBiological,
      },
      {
        key: 'childKindAdoptive',
        label: messages.wordingChildKindAdoptive,
        hint: hints.childKindAdoptive,
      },
      {
        key: 'childKindSocial',
        label: messages.wordingChildKindSocial,
        hint: hints.childKindSocial,
      },
      {
        key: 'childKindDonor',
        label: messages.wordingChildKindDonor,
        hint: hints.childKindDonor,
      },
      {
        key: 'childKindSurrogate',
        label: messages.wordingChildKindSurrogate,
        hint: hints.childKindSurrogate,
      },
      {
        key: 'alsoParentOfLabel',
        label: messages.wordingAlsoParentOfLabel,
        hint: hints.alsoParentOfLabel,
      },
      {
        key: 'standInPlaceTaken',
        label: messages.wordingStandInPlaceTaken,
        hint: hints.standInPlaceTaken,
      },
      {
        key: 'sexAssignedAtBirthLabel',
        label: messages.wordingSexAssignedAtBirthLabel,
        hint: hints.sexAssignedAtBirthLabel,
      },
      {
        key: 'genderIdentityLabel',
        label: messages.wordingGenderIdentityLabel,
        hint: hints.genderIdentityLabel,
        gate: 'asksGenderIdentity',
      },
      {
        key: 'twinsLabel',
        label: messages.wordingTwinsLabel,
        hint: hints.twinsLabel,
      },
      {
        key: 'twinsHint',
        label: messages.wordingTwinsHint,
        hint: hints.twinsHint,
      },
      {
        key: 'twinZygosityLabel',
        label: messages.wordingTwinZygosityLabel,
        hint: hints.twinZygosityLabel,
      },
      {
        key: 'zygosityIdentical',
        label: messages.wordingZygosityIdentical,
        hint: hints.zygosityIdentical,
      },
      {
        key: 'zygosityFraternal',
        label: messages.wordingZygosityFraternal,
        hint: hints.zygosityFraternal,
      },
      {
        key: 'identicalTwinSharesParents',
        label: messages.wordingIdenticalTwinSharesParents,
        hint: hints.identicalTwinSharesParents,
      },
      {
        key: 'unavailableSameSexGeneticParent',
        label: messages.wordingUnavailableSameSexGeneticParent,
        hint: hints.unavailableSameSexGeneticParent,
      },
      {
        key: 'geneticParentReplaced',
        label: messages.wordingGeneticParentReplaced,
        hint: hints.geneticParentReplaced,
      },
      {
        key: 'unavailableGeneticParentsFull',
        label: messages.wordingUnavailableGeneticParentsFull,
        hint: hints.unavailableGeneticParentsFull,
      },
      {
        key: 'unavailableBothSameSex',
        label: messages.wordingUnavailableBothSameSex,
        hint: hints.unavailableBothSameSex,
      },
      {
        key: 'unavailableCarrierRecorded',
        label: messages.wordingUnavailableCarrierRecorded,
        hint: hints.unavailableCarrierRecorded,
      },
      {
        key: 'carrierReplaced',
        label: messages.wordingCarrierReplaced,
        hint: hints.carrierReplaced,
      },
      {
        key: 'unavailableCannotCarry',
        label: messages.wordingUnavailableCannotCarry,
        hint: hints.unavailableCannotCarry,
      },
      {
        key: 'unavailableCarried',
        label: messages.wordingUnavailableCarried,
        hint: hints.unavailableCarried,
      },
      {
        key: 'sexChangeEndsCarrying',
        label: messages.wordingSexChangeEndsCarrying,
        hint: hints.sexChangeEndsCarrying,
      },
      {
        key: 'sexChangeClearsCoParentSex',
        label: messages.wordingSexChangeClearsCoParentSex,
        hint: hints.sexChangeClearsCoParentSex,
      },
    ],
  },
  {
    id: 'checklist',
    root: 'completeness',
    gate: 'checksCompleteness',
    settings: [
      {
        key: 'itemText.parents.listItem',
        label: messages.trackerParentsLabel,
        hint: hints.parentsListItem,
      },
      {
        key: 'itemText.siblings.listItem',
        label: messages.trackerSiblingsLabel,
        hint: hints.siblingsListItem,
      },
      {
        key: 'itemText.siblings.noneButton',
        label: messages.trackerNoSiblingsLabel,
        hint: hints.siblingsNoneButton,
      },
      {
        key: 'itemText.siblings.question',
        label: messages.trackerSiblingsQuestionLabel,
        hint: hints.siblingsQuestion,
      },
      {
        key: 'itemText.children.listItem',
        label: messages.trackerChildrenLabel,
        hint: hints.childrenListItem,
      },
      {
        key: 'itemText.children.noneButton',
        label: messages.trackerNoChildrenLabel,
        hint: hints.childrenNoneButton,
      },
      {
        key: 'itemText.children.question',
        label: messages.trackerChildrenQuestionLabel,
        hint: hints.childrenQuestion,
      },
      {
        key: 'itemText.details.listItem',
        label: messages.trackerDetailsLabel,
        hint: hints.detailsListItem,
      },
      {
        key: 'recommendedNote',
        label: messages.trackerRecommendedNoteLabel,
        hint: hints.recommendedNote,
      },
    ],
  },
];
