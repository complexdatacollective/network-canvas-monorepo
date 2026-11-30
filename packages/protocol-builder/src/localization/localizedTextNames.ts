import { defineMessages } from '@codaco/app-i18n/messages';
import type { IntlShape, MessageDescriptor } from '@codaco/app-i18n/messages';
import {
  type CurrentProtocol,
  type LocaleTag,
  type StageType,
} from '@codaco/protocol-validation';

import { variableValuesMessages } from '../codebook/codebookMessages.ts';
import { booleanAnswerFieldMessages } from '../codebook/components/VariableBooleanAnswerFields.tsx';
import { parameterFieldMessages } from '../codebook/components/VariableParameterFields.tsx';
import { anonymisationMessages } from '../editors/anonymisation/sections/anonymisationMessages.ts';
import { categoricalBinPromptMessages } from '../editors/categorical-bin/sections/CategoricalBinPromptsSection.tsx';
import { censusMessages } from '../editors/dyad-census/sections/censusMessages.ts';
import {
  PARTICIPANT_WORDING_GROUPS,
  settingPath,
} from '../editors/family-pedigree/sections/participantWordingSettings.ts';
import { familyPedigreeMessages } from '../editors/family-pedigree/sections/pedigreeMessages.ts';
import { finishSessionMessages } from '../editors/finish-session/sections/finishSessionMessages.ts';
import { geospatialWordingMessages } from '../editors/geospatial/sections/geospatialWording.tsx';
import { languageChooserMessages } from '../editors/language-chooser/sections/languageChooserMessages.ts';
import { cardDisplayMessages } from '../editors/name-generator-roster/sections/CardDisplaySection.tsx';
import { sortOptionsMessages } from '../editors/name-generator-roster/sections/SortOptionsSection.tsx';
import { narrativePedigreeMessages } from '../editors/narrative-pedigree/sections/narrativePedigreeMessages.ts';
import { narrativePresetMessages } from '../editors/narrative/sections/presets/narrativePresetMessages.ts';
import { narrativeWordingMessages } from '../editors/narrative/sections/wording/narrativeWordingMessages.ts';
import { composerMessages } from '../editors/network-composer/sections/composerMessages.ts';
import { sociogramPromptMessages } from '../editors/sociogram/sections/prompts/sociogramPromptMessages.ts';
import { tieStrengthPromptMessages } from '../editors/tie-strength-census/sections/TieStrengthCensusPromptsSection.tsx';
import { attributeGroupMessages } from '../fields/attributeGroups.ts';
import { asDynamicAttribute } from '../fields/dynamicText/valueNaming.ts';
import { geospatialMessages } from '../fields/geospatial/geospatialMessages.ts';
import { stageNameMessages } from '../naming/stageNameInternals.ts';
import { binBehavioursMessages } from '../sections/bin-behaviours/binBehavioursMessages.ts';
import { formDocumentMessages } from '../sections/form-document/formDocumentMessages.ts';
import { composerFormFieldMessages } from '../sections/form-fields/composerFormFieldMessages.ts';
import { nameGeneratorPromptMessages } from '../sections/name-generator-prompts/NameGeneratorPromptsSection.tsx';
import { nameGeneratorWordingMessages } from '../sections/name-generator-wording/nameGeneratorWording.tsx';
import { pageContentMessages } from '../sections/page-content/PageContentSection.tsx';
import { nodePanelsMessages } from '../sections/panels/NodePanelsSection.tsx';
import { promptsSectionMessages } from '../sections/PromptsSection.tsx';
import { stageWordingMessages } from '../sections/supplied-wording/stageWordingMessages.ts';
import { isStageType } from '../stage-types.ts';
import {
  dynamicAttributeNameMessages,
  dynamicAttributeVersionLabel,
  dynamicAttributeWordingsName,
} from './dynamicAttributeNames.ts';
import {
  nameInterfaceText,
  nameInterfaceTextGroup,
} from './interfaceTextNames.ts';
import type { ProtocolLocalization } from './localizedText.ts';

const messages = defineMessages({
  dynamicLabelSection: {
    id: 'protocolBuilder.localizedTextNames.dynamicLabelSection',
    defaultMessage: 'Dynamic label',
    description:
      'Names the Dynamic label section of the node type editor where a text is listed without its translation, such as in the translation table. The section holds the label a node type gives every one of its nodes.',
  },
  dynamicLabelText: {
    id: 'protocolBuilder.localizedTextNames.dynamicLabelText',
    defaultMessage: 'Label',
    description:
      'Names the Label field of the Dynamic label section of the node type editor where a text is listed without its translation, such as in the translation table.',
  },
  nodeTypeLabel: {
    id: 'protocolBuilder.localizedTextNames.nodeTypeLabel',
    defaultMessage: 'Label',
    description:
      'Names the Label of a node type where its translatable string is listed without its translation, such as in the translation table. The Label is what the interview shows on every node of the type, such as the person’s name.',
  },
  promptPosition: {
    id: 'protocolBuilder.localizedTextNames.promptPosition',
    defaultMessage: 'Prompt {position, number}',
    description:
      'Names one prompt of a stage where a text is listed without its translation. position is the prompt’s place in the stage’s list of prompts, counting from one.',
  },
  fieldPosition: {
    id: 'protocolBuilder.localizedTextNames.fieldPosition',
    defaultMessage: 'Field {position, number}',
    description:
      'Names one field of a form where a text is listed without its translation, used when the field records no attribute the codebook names. position is the field’s place in the form, counting from one.',
  },
  itemPosition: {
    id: 'protocolBuilder.localizedTextNames.itemPosition',
    defaultMessage: 'Item {position, number}',
    description:
      'Names one entry of a list in a stage — a block of page content, a row of a table — where a text is listed without its translation. position is the entry’s place in its list, counting from one.',
  },
  panelPosition: {
    id: 'protocolBuilder.localizedTextNames.panelPosition',
    defaultMessage: 'Panel {position, number}',
    description:
      'Names one side panel of a name generator where its title is listed without a translation. position is the panel’s place in the stage’s list of side panels, counting from one.',
  },
  presetPosition: {
    id: 'protocolBuilder.localizedTextNames.presetPosition',
    defaultMessage: 'Preset {position, number}',
    description:
      'Names one visualization preset of a narrative stage where a text is listed without its translation. position is the preset’s place in the stage’s list of presets, counting from one.',
  },
  diseasePosition: {
    id: 'protocolBuilder.localizedTextNames.diseasePosition',
    defaultMessage: 'Disease {position, number}',
    description:
      'Names one disease mapping of a narrative pedigree stage where its label is listed without a translation. position is the mapping’s place in the stage’s list of diseases, counting from one.',
  },
});

export type LocalizedTextStep = Readonly<{
  /**
   * The path segments this step names, from the start of the place,
   * JSON-encoded: identifies the step among its siblings.
   */
  key: string;
  /** What the editor calls it, in the reader's language. */
  label: string;
}>;

type Segment = string | number;
type Path = readonly Segment[];
type Codebook = CurrentProtocol['codebook'];

type Subject = Readonly<
  { entity: 'ego' } | { entity: 'node' | 'edge'; type: string }
>;

type NamingContext = Readonly<{
  intl: IntlShape;
  codebook: Codebook;
  /** The protocol's languages, which a dynamic attribute is named in. */
  localization: ProtocolLocalization | undefined;
  /**
   * The language that a dynamic attribute is named in: the language being
   * edited, or the protocol's default language when it is unset.
   */
  locale: LocaleTag | undefined;
  /** The stage, or the codebook definition, the path starts in. */
  place: unknown;
  /** The segments a step names, from the start of the place. */
  at: Path;
}>;

type Label = (context: NamingContext) => string;

/** A step names the first `covers` segments after the place. */
type Step = readonly [covers: number, label: Label];

type Rule = Readonly<{
  pattern: readonly string[];
  steps: readonly Step[];
  /**
   * Set for a setting of the stage's Customize built-in wording section: the
   * label its field has there (see `stageWordingSettings`).
   */
  wording?: MessageDescriptor;
}>;

const POSITION = '#';
const KEY = '*';

const segmentsOf = (pattern: string): readonly string[] => pattern.split('.');

const rule = (pattern: string, ...steps: Step[]): Rule => ({
  pattern: segmentsOf(pattern),
  steps,
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const valueAt = (root: unknown, path: Path): unknown => {
  let value = root;
  for (const segment of path) {
    if (Array.isArray(value) && typeof segment === 'number') {
      value = value[segment];
    } else if (isRecord(value) && typeof segment === 'string') {
      value = value[segment];
    } else {
      return undefined;
    }
  }
  return value;
};

const textAt = (root: unknown, path: Path): string | undefined => {
  const value = valueAt(root, path);
  return typeof value === 'string' ? value : undefined;
};

// A rule places a position or a key only where its pattern matched one, so
// these fail only on a rule that reads the wrong segment.
const positionOf = (segment: Segment | undefined): number => {
  if (typeof segment !== 'number') {
    throw new Error(`${JSON.stringify(segment)} is not a list position.`);
  }
  return segment + 1;
};

const keyOf = (segment: Segment | undefined): string => {
  if (typeof segment !== 'string') {
    throw new Error(`${JSON.stringify(segment)} is not a key.`);
  }
  return segment;
};

const matches = (pattern: readonly string[], rest: Path): boolean =>
  pattern.length === rest.length &&
  pattern.every((token, index) => {
    const segment = rest[index];
    if (token === POSITION) return typeof segment === 'number';
    if (token === KEY) return typeof segment === 'string';
    return segment === token;
  });

const words =
  (
    descriptor: MessageDescriptor,
    values?: Readonly<Record<string, string>>,
  ): Label =>
  ({ intl }) =>
    intl.formatMessage(descriptor, values);

/** Names an entry by its position in the list the step ends in. */
const numbered =
  (descriptor: MessageDescriptor): Label =>
  ({ intl, at }) =>
    intl.formatMessage(descriptor, { position: positionOf(at.at(-1)) });

const subjectFrom = (value: unknown): Subject | undefined => {
  if (!isRecord(value)) return undefined;
  const { entity, type } = value;
  if (entity === 'ego') return { entity };
  if ((entity === 'node' || entity === 'edge') && typeof type === 'string') {
    return { entity, type };
  }
  return undefined;
};

const attributeName = (
  codebook: Codebook,
  subject: Subject,
  variable: string,
): string | undefined => {
  const variables =
    subject.entity === 'ego'
      ? codebook.ego?.variables
      : codebook[subject.entity]?.[subject.type]?.variables;
  return variables?.[variable]?.name;
};

type SubjectOf = (context: NamingContext) => Subject | undefined;

const stageSubject: SubjectOf = ({ place }) =>
  subjectFrom(valueAt(place, ['subject']));

const egoSubject: SubjectOf = () => ({ entity: 'ego' });

/**
 * Names a row by the attribute it records, as the codebook names it, else by
 * its position.
 */
const attributeOr =
  (fallback: MessageDescriptor, subjectOf: SubjectOf): Label =>
  (context) => {
    const variable = textAt(context.place, [...context.at, 'variable']);
    const subject = subjectOf(context);
    const name =
      variable === undefined || subject === undefined
        ? undefined
        : attributeName(context.codebook, subject, variable);
    return name ?? numbered(fallback)(context);
  };

/** Names a roster row by the data-file column it shows, else its position. */
const columnOr =
  (fallback: MessageDescriptor): Label =>
  (context) =>
    textAt(context.place, [...context.at, 'variable']) ??
    numbered(fallback)(context);

const STAGE_NAME = rule('label', [1, words(stageNameMessages.stageName)]);

const PROMPTS: Step = [1, words(promptsSectionMessages.title)];
const PROMPT: Step = [2, numbered(messages.promptPosition)];

const promptText = (textLabel: MessageDescriptor): Rule =>
  rule('prompts.#.text', PROMPTS, PROMPT, [3, words(textLabel)]);

const NAME_GENERATOR_PROMPT = promptText(nameGeneratorPromptMessages.textLabel);
const CENSUS_PROMPT = promptText(censusMessages.promptTextLabel);

const FORM: Step = [1, words(formDocumentMessages.title)];

/**
 * A form's documents, and its fields' questions and hints, each field named
 * by the attribute it collects. `form` names the form's section.
 */
const formRules = (
  subjectOf: SubjectOf,
  form: Step = FORM,
): readonly Rule[] => {
  const field: Step = [3, attributeOr(messages.fieldPosition, subjectOf)];
  return [
    rule('form.content', form),
    rule('form.fields.#.prompt', form, field, [
      4,
      words(formDocumentMessages.questionName),
    ]),
    rule('form.fields.#.hint', form, field, [
      4,
      words(formDocumentMessages.hintName),
    ]),
  ];
};

/** Names a dynamic attribute by its wordings, as its pill shows it. */
const dynamicAttributeName: Label = (context) => {
  const name = dynamicAttributeWordingsName(
    asDynamicAttribute(valueAt(context.place, context.at)),
    context.localization,
    context.locale,
    {
      intl: context.intl,
      codebook: context.codebook,
      dynamicAttributes: valueAt(context.place, context.at.slice(0, -1)),
    },
  );
  return name === ''
    ? context.intl.formatMessage(dynamicAttributeNameMessages.dynamicAttribute)
    : name;
};

/**
 * The versions of the dynamic attributes declared after `prefix` (a stage's,
 * or a node type label's), each named by the dynamic attribute, then by the
 * version, as the dynamic attribute's settings name them.
 */
const dynamicAttributeRules = (
  prefix: readonly string[],
  sections: readonly Step[],
): readonly Rule[] => {
  const depth = prefix.length;
  const owner = prefix.slice(0, -1);
  const attribute: Step = [depth + 1, dynamicAttributeName];
  const versionLabel: Label = ({ intl, codebook, place, at }) =>
    dynamicAttributeVersionLabel(intl, {
      codebook,
      conditions: valueAt(place, [...owner, 'conditions']),
      dynamicAttribute: asDynamicAttribute(
        valueAt(place, at.slice(0, depth + 1)),
      ),
      versionPath: at.slice(depth + 1),
    });
  const version = (pattern: string, covers: number): Rule =>
    rule([...prefix, '*', pattern].join('.'), ...sections, attribute, [
      depth + covers,
      versionLabel,
    ]);
  return [
    version('cases.#.wording', 3),
    version('answers.#.wording', 3),
    version('otherwise', 2),
    version('missing', 2),
    version('other', 2),
    version('participant', 2),
    version('wording', 2),
  ];
};

const STAGE_DYNAMIC_ATTRIBUTES = dynamicAttributeRules(
  ['dynamicAttributes'],
  [[1, words(attributeGroupMessages.dynamic)]],
);

const PANEL_RULES: readonly Rule[] = [
  rule(
    'panels.#.title',
    [1, words(nodePanelsMessages.title)],
    [2, numbered(messages.panelPosition)],
    [3, words(nodePanelsMessages.panelTitleLabel)],
  ),
];

const FINISH_SCREEN: Step = [0, words(finishSessionMessages.closingTitle)];
const FINISHED_SCREEN: Step = [0, words(finishSessionMessages.finishedTitle)];

/**
 * A setting of the stage's Customize built-in wording section, which names no
 * segment of its own: the section names it first, then the setting's label
 * names the whole path to it. A stage type lists these in the order its
 * editor shows them, which is the order `stageWordingSettings` gives.
 */
const wordingRule = (pattern: string, label: MessageDescriptor): Rule => ({
  ...rule(
    pattern,
    [0, words(stageWordingMessages.title)],
    [segmentsOf(pattern).length, words(label)],
  ),
  wording: label,
});

/** The limit words a name generator stage holds, by setting. */
const NAME_GENERATOR_LIMIT_RULES: readonly Rule[] = [
  wordingRule('minNodesNotice', nameGeneratorWordingMessages.minNoticeLabel),
  wordingRule('maxNodesNotice', nameGeneratorWordingMessages.maxNoticeLabel),
];

const NARRATIVE_PRESETS: Step = [
  1,
  words(narrativePresetMessages.presetsTitle),
];
const NARRATIVE_PRESET: Step = [2, numbered(messages.presetPosition)];

const edgeLegendLabel: Label = (context) => {
  const entry = context.at.slice(0, 5);
  const type = textAt(context.place, [...entry, 'type']);
  if (type === undefined) {
    return context.intl.formatMessage(messages.itemPosition, {
      position: positionOf(entry.at(-1)),
    });
  }
  return context.intl.formatMessage(
    narrativePresetMessages.presetEdgeLegendLabel,
    { edgeType: context.codebook.edge?.[type]?.name ?? type },
  );
};

const highlightLabel: Label = (context) => {
  const highlight = context.at.slice(0, 4);
  const variable = textAt(context.place, [...highlight, 'variable']);
  if (variable === undefined) {
    return context.intl.formatMessage(messages.itemPosition, {
      position: positionOf(highlight.at(-1)),
    });
  }
  const subject = stageSubject(context);
  const attribute =
    (subject && attributeName(context.codebook, subject, variable)) ?? variable;
  return context.intl.formatMessage(
    narrativePresetMessages.presetHighlightLegendLabel,
    { attribute },
  );
};

// The pedigree's own prompt, and the extra questions it asks about each
// person, which read the stage subject like any other form.
const PEDIGREE_PERSON_FORM: Step = [
  1,
  words(familyPedigreeMessages.personFormTitle),
];
const PEDIGREE_PEOPLE: Step = [
  0,
  words(familyPedigreeMessages.nodeConfigurationTitle),
];

/**
 * The words a pedigree shows the participant, as its editor's Customize
 * built-in wording section lists them.
 */
const PEDIGREE_WORDING_RULES: readonly Rule[] =
  PARTICIPANT_WORDING_GROUPS.flatMap((group) =>
    group.settings.map((setting) =>
      wordingRule(settingPath(group, setting), setting.label),
    ),
  );

const composerEdgeSubject: SubjectOf = ({ place, at }) =>
  subjectFrom(valueAt(place, [...at.slice(0, 2), 'subject']));

const composerEdgeName: Label = (context) => {
  const type = textAt(context.place, [...context.at, 'subject', 'type']);
  return type === undefined
    ? numbered(messages.itemPosition)(context)
    : (context.codebook.edge?.[type]?.name ?? type);
};

const composerEdgeForm: Label = (context) => {
  const type = textAt(context.place, [...context.at, 'subject', 'type']);
  if (type === undefined) return numbered(messages.itemPosition)(context);
  return context.intl.formatMessage(composerMessages.connectionFormLabel, {
    typeName: context.codebook.edge?.[type]?.name ?? type,
  });
};

const COMPOSER_FIELD_TEXTS: readonly (readonly [
  field: string,
  label: MessageDescriptor,
])[] = [
  ['label', composerFormFieldMessages.questionLabel],
  ['hint', composerFormFieldMessages.helpLabel],
  ['parameters.minLabel', parameterFieldMessages.minLabelLabel],
  ['parameters.maxLabel', parameterFieldMessages.maxLabelLabel],
];

const composerFieldRules = (
  fieldsPath: string,
  leading: readonly Step[],
  subjectOf: SubjectOf,
): readonly Rule[] => {
  const fieldCovers = segmentsOf(fieldsPath).length + 1;
  const field: Step = [
    fieldCovers,
    attributeOr(messages.fieldPosition, subjectOf),
  ];
  return COMPOSER_FIELD_TEXTS.map(([text, label]) =>
    rule(`${fieldsPath}.#.${text}`, ...leading, field, [
      fieldCovers + segmentsOf(text).length,
      words(label),
    ]),
  );
};

const NARRATIVE_WORDING: readonly Rule[] = [
  wordingRule(
    'attributesHeading',
    narrativeWordingMessages.attributesHeadingLabel,
  ),
  wordingRule('linksHeading', narrativeWordingMessages.linksHeadingLabel),
  wordingRule('groupsHeading', narrativeWordingMessages.groupsHeadingLabel),
];

const NARRATIVE_PEDIGREE_WORDING: readonly Rule[] = [
  wordingRule(
    'saveSnapshot',
    narrativePedigreeMessages.saveSnapshotButtonLabel,
  ),
  wordingRule(
    'conditionText.selectCondition',
    narrativePedigreeMessages.selectConditionLabel,
  ),
  wordingRule(
    'conditionText.snapshotCondition',
    narrativePedigreeMessages.snapshotConditionLabel,
  ),
  wordingRule(
    'conditionText.snapshotInheritance',
    narrativePedigreeMessages.snapshotInheritanceLabel,
  ),
];

const UNPLACED_NODES_NOTICE = wordingRule(
  'unplacedNodesNotice',
  binBehavioursMessages.unplacedNoticeLabel,
);

const STAGE_RULES: Readonly<Record<StageType, readonly Rule[]>> = {
  AlterEdgeForm: formRules(stageSubject),
  AlterForm: formRules(stageSubject),
  Anonymisation: [
    rule(
      'explanationText',
      [1, words(anonymisationMessages.explanationTitle)],
      [2, words(anonymisationMessages.explanationTextLabel)],
    ),
  ],
  CategoricalBin: [
    CENSUS_PROMPT,
    UNPLACED_NODES_NOTICE,
    rule('prompts.#.otherOptionLabel', PROMPTS, PROMPT, [
      3,
      words(categoricalBinPromptMessages.otherBinLabel),
    ]),
    rule('prompts.#.otherVariablePrompt', PROMPTS, PROMPT, [
      3,
      words(categoricalBinPromptMessages.otherPromptLabel),
    ]),
  ],
  DyadCensus: [CENSUS_PROMPT],
  EgoForm: formRules(egoSubject),
  FamilyPedigree: [
    rule(
      'prompt',
      [0, words(familyPedigreeMessages.promptTitle)],
      [1, words(familyPedigreeMessages.promptLabel)],
    ),
    ...formRules(stageSubject, PEDIGREE_PERSON_FORM),
    rule(
      'nominationPrompts.#.text',
      [1, words(familyPedigreeMessages.nominationTitle)],
      [2, numbered(messages.promptPosition)],
      [3, words(censusMessages.promptTextLabel)],
    ),
    rule('nodeConfiguration.nameField.prompt', PEDIGREE_PEOPLE, [
      3,
      words(familyPedigreeMessages.namePromptLabel),
    ]),
    rule('nodeConfiguration.nameField.hint', PEDIGREE_PEOPLE, [
      3,
      words(familyPedigreeMessages.nameHintTextLabel),
    ]),
    ...PEDIGREE_WORDING_RULES,
  ],
  Geospatial: [
    promptText(geospatialMessages.promptTextLabel),
    wordingRule(
      'outsideAreasLabel',
      geospatialWordingMessages.outsideAreasLabel,
    ),
  ],
  // The page is one text, which the section's own heading names.
  Information: [rule('content', [1, words(pageContentMessages.pageTitle)])],
  LanguageChooser: [wordingRule('title', languageChooserMessages.headingLabel)],
  FinishSession: [
    rule('content', FINISH_SCREEN, [
      1,
      words(finishSessionMessages.closingTextLabel),
    ]),
    rule('finishedContent', FINISHED_SCREEN, [
      1,
      words(finishSessionMessages.finishedTextLabel),
    ]),
    wordingRule('finishLabel', finishSessionMessages.finishLabelLabel),
    wordingRule(
      'finishConfirmation',
      finishSessionMessages.finishConfirmationLabel,
    ),
    wordingRule('finishFailed', finishSessionMessages.finishFailedLabel),
  ],
  NameGenerator: [
    NAME_GENERATOR_PROMPT,
    ...PANEL_RULES,
    ...NAME_GENERATOR_LIMIT_RULES,
    rule('form.title', FORM, [2, words(formDocumentMessages.dialogTitleLabel)]),
    ...formRules(stageSubject),
  ],
  NameGeneratorQuickAdd: [
    NAME_GENERATOR_PROMPT,
    ...PANEL_RULES,
    ...NAME_GENERATOR_LIMIT_RULES,
    wordingRule(
      'addNamePlaceholder',
      nameGeneratorWordingMessages.addNamePlaceholderLabel,
    ),
  ],
  NameGeneratorRoster: [
    NAME_GENERATOR_PROMPT,
    rule('panelTitle', [1, words(nodePanelsMessages.panelTitleLabel)]),
    ...NAME_GENERATOR_LIMIT_RULES,
    wordingRule('allAddedNotice', nameGeneratorWordingMessages.allAddedLabel),
    wordingRule('unnamedLabel', nameGeneratorWordingMessages.unnamedLabelLabel),
    rule(
      'cardOptions.additionalProperties.#.label',
      [1, words(cardDisplayMessages.title)],
      [3, columnOr(messages.itemPosition)],
      [4, words(cardDisplayMessages.labelColumn)],
    ),
    rule(
      'sortOptions.sortableProperties.#.label',
      [1, words(sortOptionsMessages.title)],
      [3, columnOr(messages.itemPosition)],
      [4, words(sortOptionsMessages.labelColumn)],
    ),
  ],
  Narrative: [
    ...NARRATIVE_WORDING,
    rule('presets.#.label', NARRATIVE_PRESETS, NARRATIVE_PRESET, [
      3,
      words(narrativePresetMessages.presetNameLabel),
    ]),
    rule('presets.#.highlight.#.label', NARRATIVE_PRESETS, NARRATIVE_PRESET, [
      5,
      highlightLabel,
    ]),
    rule(
      'presets.#.edges.display.#.label',
      NARRATIVE_PRESETS,
      NARRATIVE_PRESET,
      [6, edgeLegendLabel],
    ),
  ],
  NarrativePedigree: [
    ...NARRATIVE_PEDIGREE_WORDING,
    rule(
      'diseases.#.label',
      [1, words(narrativePedigreeMessages.diseasesTitle)],
      [2, numbered(messages.diseasePosition)],
      [3, words(narrativePedigreeMessages.diseaseNameLabel)],
    ),
  ],
  NetworkComposer: [
    rule(
      'edges.#.label',
      [1, words(composerMessages.connectionsTitle)],
      [2, composerEdgeName],
      [3, words(composerMessages.connectionLabelLabel)],
    ),
    ...composerFieldRules(
      'nodeForm.fields',
      [
        [1, words(composerMessages.nodesTitle)],
        [2, words(composerMessages.nodeFormTitle)],
      ],
      stageSubject,
    ),
    ...composerFieldRules(
      'edges.#.form.fields',
      [
        [1, words(composerMessages.connectionsTitle)],
        [2, composerEdgeForm],
      ],
      composerEdgeSubject,
    ),
  ],
  OneToManyDyadCensus: [CENSUS_PROMPT],
  OrdinalBin: [CENSUS_PROMPT, UNPLACED_NODES_NOTICE],
  Sociogram: [promptText(sociogramPromptMessages.promptTextLabel)],
  TieStrengthCensus: [
    CENSUS_PROMPT,
    rule('prompts.#.negativeLabel', PROMPTS, PROMPT, [
      3,
      words(tieStrengthPromptMessages.declineLabel),
    ]),
  ],
};

/** A setting of a stage's Customize built-in wording section. */
export type StageWordingSetting = Readonly<{
  /** Where the stage holds the setting's text. */
  path: readonly string[];
  /** The label of the setting's field in the stage editor. */
  label: MessageDescriptor;
}>;

/**
 * The settings a stage of `stageType` shows in its editor's Customize
 * built-in wording section, in the order the editor shows them, read from the
 * same rules that name each where it is listed without its translation. None
 * for a stage type with no such section.
 */
export function stageWordingSettings(
  stageType: string,
): readonly StageWordingSetting[] {
  if (!isStageType(stageType)) return [];
  return STAGE_RULES[stageType].flatMap(({ pattern, wording }) =>
    wording === undefined ? [] : [{ path: pattern, label: wording }],
  );
}

const variableName: Label = ({ place, at }) =>
  textAt(place, [...at, 'name']) ?? keyOf(at.at(-1));

const optionLabel: Label = ({ intl, place, at }) => {
  const variable = valueAt(place, at.slice(0, 2));
  const value = valueAt(place, [...at.slice(0, 4), 'value']);
  if (
    isRecord(variable) &&
    variable.type === 'boolean' &&
    typeof value === 'boolean'
  ) {
    return intl.formatMessage(booleanAnswerFieldMessages.answerLabel, {
      records: String(value),
    });
  }
  // As text rather than a number, as the variable editor passes it.
  return intl.formatMessage(variableValuesMessages.optionLabelField, {
    index: String(positionOf(at[3])),
  });
};

const VARIABLE: Step = [2, variableName];

/**
 * Names a dynamic attribute of a codebook entity type by its name, or as a
 * dynamic attribute where it has none.
 */
const codebookDynamicAttributeName: Label = ({ intl, place, at }) => {
  const named = textAt(place, [...at, 'name']);
  return named === undefined || named.trim() === ''
    ? intl.formatMessage(dynamicAttributeNameMessages.dynamicAttribute)
    : named;
};

/**
 * The text of each dynamic attribute of a codebook entity type: one
 * translatable string, named by the dynamic attribute's name.
 */
const CODEBOOK_DYNAMIC_ATTRIBUTE_RULES: readonly Rule[] = [
  rule(
    'dynamicAttributes.*.text',
    [1, words(attributeGroupMessages.dynamic)],
    [2, codebookDynamicAttributeName],
  ),
];

const VARIABLE_RULES: readonly Rule[] = [
  rule('variables.*.options.#.label', VARIABLE, [5, optionLabel]),
  rule('variables.*.parameters.minLabel', VARIABLE, [
    4,
    words(parameterFieldMessages.minLabelLabel),
  ]),
  rule('variables.*.parameters.maxLabel', VARIABLE, [
    4,
    words(parameterFieldMessages.maxLabelLabel),
  ]),
];

const ENTITY_RULES: Readonly<Record<'node' | 'edge' | 'ego', readonly Rule[]>> =
  {
    node: [
      ...VARIABLE_RULES,
      ...CODEBOOK_DYNAMIC_ATTRIBUTE_RULES,
      // A node type's own Label: one translatable string.
      rule('label', [1, words(messages.nodeTypeLabel)]),
      // A node type's own label, as the node type editor shows it: its
      // section, then the one text field in it.
      rule(
        'dynamicLabel.text',
        [1, words(messages.dynamicLabelSection)],
        [2, words(messages.dynamicLabelText)],
      ),
      ...dynamicAttributeRules(
        ['dynamicLabel', 'dynamicAttributes'],
        [
          [1, words(messages.dynamicLabelSection)],
          [2, words(attributeGroupMessages.dynamic)],
        ],
      ),
    ],
    edge: [...VARIABLE_RULES, ...CODEBOOK_DYNAMIC_ATTRIBUTE_RULES],
    ego: [...VARIABLE_RULES, ...CODEBOOK_DYNAMIC_ATTRIBUTE_RULES],
  };

type Located = Readonly<{
  place: unknown;
  rules: readonly Rule[];
  rest: Path;
}>;

/** The interview's shared words: a group, then a text within it. */
const INTERFACE_TEXT_RULES: readonly Rule[] = [
  rule(
    '*.*',
    [1, ({ intl, at }) => nameInterfaceTextGroup(intl, keyOf(at[0]))],
    [2, ({ intl, at }) => nameInterfaceText(intl, keyOf(at[1]))],
  ),
];

const locate = (protocol: CurrentProtocol, path: Path): Located | undefined => {
  const [root, scope, ...inScope] = path;
  if (root === 'interfaceText') {
    // Named by its group and entry alone: a protocol holds interface text
    // only where its author changed Network Canvas's wording, and a text it
    // holds nothing for is still one it shows.
    return {
      place: protocol.interfaceText ?? {},
      rules: INTERFACE_TEXT_RULES,
      rest: path.slice(1),
    };
  }
  if (root === 'stages' && typeof scope === 'number') {
    const stage = protocol.stages[scope];
    if (!stage || !isStageType(stage.type)) return undefined;
    return {
      place: stage,
      rules: [
        STAGE_NAME,
        ...STAGE_DYNAMIC_ATTRIBUTES,
        ...STAGE_RULES[stage.type],
      ],
      rest: inScope,
    };
  }
  if (root !== 'codebook') return undefined;
  if (scope === 'ego') {
    const ego = protocol.codebook.ego;
    if (!ego) return undefined;
    return { place: ego, rules: ENTITY_RULES.ego, rest: inScope };
  }
  if (scope !== 'node' && scope !== 'edge') return undefined;
  const [type, ...rest] = inScope;
  const definition =
    typeof type === 'string' ? protocol.codebook[scope]?.[type] : undefined;
  if (!definition) return undefined;
  return { place: definition, rules: ENTITY_RULES[scope], rest };
};

/**
 * Names a localized text by where the stage or codebook editor shows it: one
 * step per section, row and field leading to it, after the stage or codebook
 * entry it belongs to. The interview's shared words, which no editor shows,
 * are named by their group and what each is for. Undefined for any other
 * path no editor shows.
 */
export function nameLocalizedText(
  intl: IntlShape,
  protocol: CurrentProtocol,
  path: readonly (string | number)[],
): readonly LocalizedTextStep[] | undefined {
  const located = locate(protocol, path);
  if (!located) return undefined;
  const { place, rules, rest } = located;
  const match = rules.find(({ pattern }) => matches(pattern, rest));
  if (!match) return undefined;
  return match.steps.map(([covers, label]) => {
    const at = rest.slice(0, covers);
    return {
      key: JSON.stringify(at),
      label: label({
        intl,
        codebook: protocol.codebook,
        localization: protocol.localization,
        locale: undefined,
        place,
        at,
      }),
    };
  });
}
