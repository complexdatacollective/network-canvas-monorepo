import { type ReactNode, useContext } from 'react';

import {
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { getMarkdownLabelText } from '@codaco/fresco-ui/RenderMarkdown';
import { UnorderedList } from '@codaco/fresco-ui/typography/UnorderedList';
import type {
  FramingSetting,
  LocalizedString,
  PedigreeCompletenessScope,
  PedigreeGenderWords,
} from '@codaco/protocol-validation';

import {
  PARTICIPANT_WORDING_GROUPS,
  settingPath,
  type WordingGroup,
} from '../../../editors/family-pedigree/sections/participantWordingSettings.ts';
import { familyPedigreeMessages } from '../../../editors/family-pedigree/sections/pedigreeMessages.ts';
import { stageWordingMessages } from '../../../sections/supplied-wording/stageWordingMessages.ts';
import { summaryMessages } from '../../summaryMessages.ts';
import EntityBadge from '../EntityBadge.tsx';
import MiniTable from '../MiniTable.tsx';
import SummaryContext from '../SummaryContext.tsx';
import {
  SummaryMarkdown,
  SummaryWording,
  type SummaryWordingSite,
  useDefaultLanguageText,
} from '../SummaryText.tsx';
import Variable from '../Variable.tsx';
import SectionFrame from './SectionFrame.tsx';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.protocolSummary.stage.familyPedigree.title',
    defaultMessage: 'Family Pedigree',
    description:
      'Heading of the printable protocol summary section describing how a Family Pedigree stage records each family member and each relationship.',
  },
  genderIdentity: {
    id: 'protocolBuilder.protocolSummary.stage.familyPedigree.genderIdentity',
    defaultMessage: 'Gender identity',
    description:
      'Label for the attribute that holds each family member’s gender identity, in the printable protocol summary.',
  },
  genderIdentityNotAsked: {
    id: 'protocolBuilder.protocolSummary.stage.familyPedigree.genderIdentityNotAsked',
    defaultMessage:
      'Not asked. Words such as mother or brother follow sex assigned at birth.',
    description:
      'Value shown beside the gender identity label in the printable protocol summary when the Family Pedigree stage does not ask about gender identity, saying what the kinship words (mother, brother, parent) follow instead.',
  },
  genderIdentityTerms: {
    id: 'protocolBuilder.protocolSummary.stage.familyPedigree.genderIdentityTerms',
    defaultMessage: 'Gender identity words',
    description:
      'Label for the list saying which kinship words each gender identity option takes, in the printable protocol summary.',
  },
  genderIdentityTerm: {
    id: 'protocolBuilder.protocolSummary.stage.familyPedigree.genderIdentityTerm',
    defaultMessage: '{option}: {words}',
    description:
      'One line of the printable protocol summary’s list of gender identity words. option is a gender identity option’s own label, as the researcher wrote it, and words is the name of the kinship words it takes.',
  },
  relationshipToParticipant: {
    id: 'protocolBuilder.protocolSummary.stage.familyPedigree.relationshipToParticipant',
    defaultMessage: 'Relationship to the participant',
    description:
      'Label for the categorical attribute in which the interview records each family member’s relationship to the participant (parent, sibling, cousin and so on), in the printable protocol summary.',
  },
  relationshipKind: {
    id: 'protocolBuilder.protocolSummary.stage.familyPedigree.relationshipKind',
    defaultMessage: 'Relationship kind',
    description:
      'Label for the attribute recording whether a relationship is a partnership or a kind of parenthood, in the printable protocol summary.',
  },
  completenessEnforcementRequired: {
    id: 'protocolBuilder.protocolSummary.stage.familyPedigree.completenessEnforcementRequired',
    defaultMessage:
      'Participants cannot continue until the required relatives and details are recorded.',
    description:
      'Printable protocol summary text for a completeness requirement that stops the participant continuing until the required relatives, and the required details about each person, are recorded.',
  },
  completenessEnforcementRecommended: {
    id: 'protocolBuilder.protocolSummary.stage.familyPedigree.completenessEnforcementRecommended',
    defaultMessage: 'Participants are shown what is missing but may continue.',
    description:
      'Printable protocol summary text for a completeness requirement that shows the participant what is missing but lets them continue.',
  },
  framingGendered: {
    id: 'protocolBuilder.protocolSummary.stage.familyPedigree.framingGendered',
    defaultMessage: 'Everyday kinship words (mother, father, sister, brother)',
    description:
      'Printable protocol summary text for the wording setting that uses the usual kinship words. It is what the stage uses when no wording is chosen.',
  },
});

const SCOPE_MESSAGES: Record<PedigreeCompletenessScope, MessageDescriptor> = {
  parents: familyPedigreeMessages.completenessScopeParents,
  firstDegree: familyPedigreeMessages.completenessScopeFirstDegree,
  grandparents: familyPedigreeMessages.completenessScopeGrandparents,
  secondDegree: familyPedigreeMessages.completenessScopeSecondDegree,
  thirdDegree: familyPedigreeMessages.completenessScopeThirdDegree,
};

const FRAMING_MESSAGES: Record<FramingSetting, MessageDescriptor> = {
  gendered: messages.framingGendered,
  gamete: familyPedigreeMessages.framingGameteLabel,
  participantPreference:
    familyPedigreeMessages.framingParticipantPreferenceLabel,
};

const NOMINATION_LIMIT_MESSAGES: Record<
  NonNullable<NominationPrompt['onlyForSexAssignedAtBirth']>,
  MessageDescriptor
> = {
  female: familyPedigreeMessages.nominationSexFemale,
  male: familyPedigreeMessages.nominationSexMale,
};

const GENDER_WORDS_MESSAGES: Record<PedigreeGenderWords, MessageDescriptor> = {
  feminine: familyPedigreeMessages.genderWordsFeminine,
  masculine: familyPedigreeMessages.genderWordsMasculine,
  neutral: familyPedigreeMessages.genderWordsNeutral,
  unknown: familyPedigreeMessages.genderWordsUnknown,
};

const isGenderWords = (value: string): value is PedigreeGenderWords =>
  Object.hasOwn(GENDER_WORDS_MESSAGES, value);

export type FamilyPedigreeNodeConfiguration = {
  nameAttribute?: string;
  nameField?: { prompt?: LocalizedString; hint?: LocalizedString };
  /** Absent when the stage does not ask about gender identity. */
  genderIdentity?: {
    attribute?: string;
    terms?: { value: string | number; words: string }[];
  };
  sexAssignedAtBirthAttribute?: string;
  egoAttribute?: string;
  relationshipToParticipantAttribute?: string;
};

export type FamilyPedigreeEdgeConfiguration = {
  type?: string;
  kindAttribute?: string;
  gestationalCarrierAttribute?: string;
  currentPartnerAttribute?: string;
};

export type FamilyPedigreeCompleteness = {
  scope?: PedigreeCompletenessScope;
  enforcement?: 'required' | 'recommended';
  relativesNotRecordedAttribute?: string;
  itemText?: {
    parents?: { listItem?: LocalizedString };
    siblings?: PersonItemText;
    children?: PersonItemText;
    details?: { listItem?: LocalizedString };
  };
  recommendedNote?: LocalizedString;
};

type PersonItemText = {
  listItem?: LocalizedString;
  noneButton?: LocalizedString;
  question?: LocalizedString;
};

type NominationPrompt = {
  id: string;
  text: LocalizedString;
  attribute: string;
  onlyForSexAssignedAtBirth?: 'female' | 'male';
};

type FamilyPedigreeProps = {
  /** The node type of the people, whose attribute holds gender identity. */
  personType: string | null;
  prompt: LocalizedString | null;
  nodeConfiguration: FamilyPedigreeNodeConfiguration | null;
  edgeConfiguration: FamilyPedigreeEdgeConfiguration | null;
  completeness: FamilyPedigreeCompleteness | null;
  /** Absent when the stage stores no wording, which means everyday words. */
  framing: FramingSetting | null;
  /** The participant-facing words the stage holds, by key. */
  wording: Record<string, LocalizedString | undefined> | null;
  nominationPrompts: NominationPrompt[] | null;
  /**
   * How each of the stage's texts is written and what it can show, by its
   * dotted path in the stage (`stageWordingSites`).
   */
  wordingSites: ReadonlyMap<string, SummaryWordingSite>;
};

/** One row naming a bound attribute, or none while the slot is unbound. */
const variableRow = (
  label: string,
  key: string,
  variableId: string | undefined,
): [string, ReactNode][] =>
  variableId ? [[label, <Variable key={key} id={variableId} />]] : [];

/**
 * One row of participant-facing wording, or none while it is unset. Built-in
 * wording shows its contextual attributes as the stage editor does
 * (`wording`).
 */
const textRow = (
  label: string,
  key: string,
  value: LocalizedString | undefined,
  wording?: SummaryWordingSite,
): [string, ReactNode][] => {
  if (value === undefined) return [];
  return [
    [label, <SummaryWording key={key} value={value} wording={wording} />],
  ];
};

/**
 * What a Family Pedigree stage shows the participant, and the attributes it
 * records about each person and each relationship. The person type itself is
 * the stage's subject, shown in the stage heading.
 */
const FamilyPedigree = ({
  personType,
  prompt,
  nodeConfiguration,
  edgeConfiguration,
  completeness,
  framing,
  wording,
  nominationPrompts,
  wordingSites,
}: FamilyPedigreeProps) => {
  const intl = useAppIntl();
  const { protocol } = useContext(SummaryContext);
  const defaultLanguageText = useDefaultLanguageText();
  if (
    prompt === null &&
    nodeConfiguration === null &&
    edgeConfiguration === null &&
    completeness === null &&
    framing === null &&
    wording === null &&
    nominationPrompts === null
  ) {
    return null;
  }

  // Every option of the gender identity attribute with the words it takes, so
  // an option the stage does not list reads as the neutral words it gets.
  const genderIdentity = nodeConfiguration?.genderIdentity;
  const itemText = completeness?.itemText;
  const genderVariable =
    personType === null || !genderIdentity?.attribute
      ? undefined
      : protocol.codebook?.node?.[personType]?.variables?.[
          genderIdentity.attribute
        ];
  const genderOptions =
    genderVariable?.type === 'categorical' ? genderVariable.options : undefined;
  const genderTerms = genderIdentity?.terms;
  const genderWordsFor = (value: string | number): PedigreeGenderWords => {
    const words = genderTerms?.find((term) => term.value === value)?.words;
    return words !== undefined && isGenderWords(words) ? words : 'neutral';
  };
  const genderTermLines: { value: string | number; label: string }[] =
    genderOptions !== undefined
      ? genderOptions.map(({ value, label }) => ({
          value,
          label: getMarkdownLabelText(
            defaultLanguageText(label)?.text ?? String(value),
          ),
        }))
      : (genderTerms ?? []).map(({ value }) => ({
          value,
          label: String(value),
        }));

  // The participant-facing words that the stage stores, in the order in which
  // participants meet them, under the names that the stage editor gives them.
  // Words that the stage does not store have no row.
  const wordsIn = (
    root: WordingGroup['root'],
    words: Readonly<Record<string, LocalizedString | undefined>>,
  ) =>
    PARTICIPANT_WORDING_GROUPS.filter((group) => group.root === root).flatMap(
      (group) =>
        group.settings.flatMap((setting) =>
          textRow(
            intl.formatMessage(setting.label),
            `wording-${setting.key}`,
            words[setting.key],
            wordingSites.get(settingPath(group, setting)),
          ),
        ),
    );
  const checklistRows = wordsIn('completeness', {
    'itemText.parents.listItem': itemText?.parents?.listItem,
    'itemText.siblings.listItem': itemText?.siblings?.listItem,
    'itemText.siblings.noneButton': itemText?.siblings?.noneButton,
    'itemText.siblings.question': itemText?.siblings?.question,
    'itemText.children.listItem': itemText?.children?.listItem,
    'itemText.children.noneButton': itemText?.children?.noneButton,
    'itemText.children.question': itemText?.children?.question,
    'itemText.details.listItem': itemText?.details?.listItem,
    // Shown to participants only when they may continue regardless.
    'recommendedNote':
      completeness?.enforcement === 'recommended'
        ? completeness.recommendedNote
        : undefined,
  });
  const wordingRows = wordsIn('wording', wording ?? {});

  const rows: [string, ReactNode][] = [
    ...(prompt
      ? ([
          [
            intl.formatMessage(summaryMessages.prompt),
            <SummaryMarkdown key="prompt" value={prompt} />,
          ],
        ] as [string, ReactNode][])
      : []),
    ...variableRow(
      intl.formatMessage(familyPedigreeMessages.nameLabel),
      'name',
      nodeConfiguration?.nameAttribute,
    ),
    ...textRow(
      intl.formatMessage(familyPedigreeMessages.namePromptLabel),
      'name-question',
      nodeConfiguration?.nameField?.prompt,
    ),
    ...(nodeConfiguration?.nameField?.hint
      ? ([
          [
            intl.formatMessage(familyPedigreeMessages.nameHintTextLabel),
            <SummaryMarkdown
              key="name-question-hint"
              value={nodeConfiguration.nameField.hint}
            />,
          ],
        ] as [string, ReactNode][])
      : []),
    ...(nodeConfiguration !== null && genderIdentity === undefined
      ? ([
          [
            intl.formatMessage(messages.genderIdentity),
            intl.formatMessage(messages.genderIdentityNotAsked),
          ],
        ] as [string, ReactNode][])
      : variableRow(
          intl.formatMessage(messages.genderIdentity),
          'gender-identity',
          genderIdentity?.attribute,
        )),
    ...(genderTermLines.length > 0
      ? ([
          [
            intl.formatMessage(messages.genderIdentityTerms),
            <ul key="gender-identity-terms" className="m-0 list-none p-0">
              {genderTermLines.map(({ value, label }) => (
                <li key={String(value)}>
                  {intl.formatMessage(messages.genderIdentityTerm, {
                    option: label,
                    words: intl.formatMessage(
                      GENDER_WORDS_MESSAGES[genderWordsFor(value)],
                    ),
                  })}
                </li>
              ))}
            </ul>,
          ],
        ] as [string, ReactNode][])
      : []),
    ...variableRow(
      intl.formatMessage(familyPedigreeMessages.sexAssignedAtBirthLabel),
      'sex-assigned-at-birth',
      nodeConfiguration?.sexAssignedAtBirthAttribute,
    ),
    ...variableRow(
      intl.formatMessage(familyPedigreeMessages.egoLabel),
      'participant-marker',
      nodeConfiguration?.egoAttribute,
    ),
    ...variableRow(
      intl.formatMessage(messages.relationshipToParticipant),
      'relationship-to-participant',
      nodeConfiguration?.relationshipToParticipantAttribute,
    ),
    ...(edgeConfiguration?.type
      ? ([
          [
            intl.formatMessage(familyPedigreeMessages.relationshipTypeLabel),
            <EntityBadge
              key="relationship-type"
              small
              iconSize="tiny"
              type={edgeConfiguration.type}
              entity="edge"
              link
            />,
          ],
        ] as [string, ReactNode][])
      : []),
    ...variableRow(
      intl.formatMessage(messages.relationshipKind),
      'relationship-kind',
      edgeConfiguration?.kindAttribute,
    ),
    ...variableRow(
      intl.formatMessage(familyPedigreeMessages.gestationalCarrierLabel),
      'gestational-carrier',
      edgeConfiguration?.gestationalCarrierAttribute,
    ),
    ...variableRow(
      intl.formatMessage(familyPedigreeMessages.currentPartnerLabel),
      'current-partner',
      edgeConfiguration?.currentPartnerAttribute,
    ),
    ...(completeness?.scope
      ? ([
          [
            intl.formatMessage(familyPedigreeMessages.completenessScopeLabel),
            intl.formatMessage(SCOPE_MESSAGES[completeness.scope]),
          ],
        ] as [string, ReactNode][])
      : []),
    ...(completeness?.enforcement
      ? ([
          [
            intl.formatMessage(
              familyPedigreeMessages.completenessEnforcementLabel,
            ),
            intl.formatMessage(
              completeness.enforcement === 'required'
                ? messages.completenessEnforcementRequired
                : messages.completenessEnforcementRecommended,
            ),
          ],
        ] as [string, ReactNode][])
      : []),
    ...variableRow(
      intl.formatMessage(familyPedigreeMessages.relativesNotRecordedLabel),
      'relatives-not-recorded',
      completeness?.relativesNotRecordedAttribute,
    ),
    ...checklistRows,
    // Always said, because a stage that stores no wording uses the everyday
    // words: the summary states what participants will read, not only what
    // the researcher chose.
    [
      intl.formatMessage(familyPedigreeMessages.framingLabel),
      intl.formatMessage(FRAMING_MESSAGES[framing ?? 'gendered']),
    ],
  ];

  return (
    <>
      <SectionFrame title={intl.formatMessage(messages.title)}>
        <MiniTable rotated wide narrowLabels rows={rows} />
      </SectionFrame>
      {wordingRows.length > 0 && (
        <SectionFrame title={intl.formatMessage(stageWordingMessages.title)}>
          <MiniTable rotated wide narrowLabels rows={wordingRows} />
        </SectionFrame>
      )}
      {nominationPrompts !== null && nominationPrompts.length > 0 && (
        <SectionFrame
          title={intl.formatMessage(familyPedigreeMessages.nominationTitle)}
        >
          <UnorderedList>
            {nominationPrompts.map(
              ({ id, text, attribute, onlyForSexAssignedAtBirth }) => (
                <li className="my-5" key={id}>
                  <div className="break-inside-avoid">
                    <SummaryMarkdown value={text} />
                    <MiniTable
                      rotated
                      rows={[
                        [
                          intl.formatMessage(summaryMessages.attribute),
                          <Variable key="attribute" id={attribute} />,
                        ],
                        ...(onlyForSexAssignedAtBirth
                          ? [
                              [
                                intl.formatMessage(
                                  familyPedigreeMessages.nominationSexLabel,
                                ),
                                intl.formatMessage(
                                  NOMINATION_LIMIT_MESSAGES[
                                    onlyForSexAssignedAtBirth
                                  ],
                                ),
                              ],
                            ]
                          : []),
                      ]}
                    />
                  </div>
                </li>
              ),
            )}
          </UnorderedList>
        </SectionFrame>
      )}
    </>
  );
};

export default FamilyPedigree;
