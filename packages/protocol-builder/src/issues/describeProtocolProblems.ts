import {
  createMessageError,
  defineMessages,
  formatMessageError,
  type IntlShape,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { getValue } from '@codaco/fresco-ui/form/utils/objectPath';
import isUnanswered from '@codaco/fresco-ui/form/validation/utils/isUnanswered';
import { isBuiltInWordingSummary } from '@codaco/protocol-builder-core/download/defaultLanguageText';
import {
  type DownloadRefusal,
  isFallbackLanguageMissing,
  isLabelCollisionsSummary,
} from '@codaco/protocol-builder-core/download/downloadRefusal';
import {
  codebookOptionOwners,
  DUPLICATE_OBJECT_ID,
  type FinishStageTextProblem,
  type LocaleTag,
  type ProtocolValidationIssue,
} from '@codaco/protocol-validation';

import { useLanguageName } from '../display/useLanguageName.ts';
import { placeAt, placeName } from '../form/stageCheck/classifyProblem.ts';
import { problemInLanguage } from '../localization/problemLanguage.ts';

type Path = ProtocolValidationIssue['path'];
type Entry = Readonly<Record<string, unknown>>;

type DescribedProblem = Readonly<{
  key: string;
  /** Where in the place the problem is, outermost first: “Prompt 1”, “Rule 2”. */
  steps: readonly string[];
  sentence: string;
  /** The sentence is the validator's own, which is always English. */
  inEnglish: boolean;
}>;

export type DescribedPlace = Readonly<{
  key: string;
  /** The stage, codebook entry or other part of the protocol. */
  name: string;
  problems: readonly DescribedProblem[];
}>;

const isEntry = (value: unknown): value is Entry =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const QUOTED_UUID = new RegExp(`"(${UUID})"`, 'gi');

const nameOf = (value: unknown): string | undefined => {
  if (!isEntry(value)) return undefined;
  const name = value.name ?? value.label;
  return typeof name === 'string' && name.trim() !== '' ? name : undefined;
};

/** Every name that the protocol gives to something with an id, by that id. */
const namesById = (protocol: Entry): ReadonlyMap<string, string> => {
  const names = new Map<string, string>();
  const add = (record: unknown) => {
    if (!isEntry(record)) return;
    for (const [id, value] of Object.entries(record)) {
      const name = nameOf(value);
      if (name !== undefined) names.set(id, name);
    }
  };
  const codebook = isEntry(protocol.codebook) ? protocol.codebook : {};
  for (const definition of codebookOptionOwners(codebook)) {
    if (!isEntry(definition)) continue;
    add(definition.variables);
    add(definition.dynamicAttributes);
    add(definition.functions);
  }
  add(codebook.node);
  add(codebook.edge);
  add(codebook.layouts);
  add(protocol.assetManifest);
  return names;
};

const messages = defineMessages({
  prompt: {
    id: 'protocolBuilder.describeProtocolProblems.prompt',
    defaultMessage: 'Prompt {position, number}',
    description:
      'Names one prompt of a stage in the list of problems found in a protocol. position is counted from 1. A prompt is a question or instruction shown to the participant.',
  },
  field: {
    id: 'protocolBuilder.describeProtocolProblems.field',
    defaultMessage: 'Field {position, number}',
    description:
      'Names one field of a form in the list of problems found in a protocol. position is counted from 1.',
  },
  panel: {
    id: 'protocolBuilder.describeProtocolProblems.panel',
    defaultMessage: 'Side panel {position, number}',
    description:
      'Names one side panel of a name generator stage in the list of problems found in a protocol. position is counted from 1.',
  },
  preset: {
    id: 'protocolBuilder.describeProtocolProblems.preset',
    defaultMessage: 'Preset {position, number}',
    description:
      'Names one preset of a Narrative stage in the list of problems found in a protocol. position is counted from 1.',
  },
  rule: {
    id: 'protocolBuilder.describeProtocolProblems.rule',
    defaultMessage: 'Rule {position, number}',
    description:
      'Names one rule of a filter, or of skip logic, in the list of problems found in a protocol. position is counted from 1.',
  },
  option: {
    id: 'protocolBuilder.describeProtocolProblems.option',
    defaultMessage: 'Option {position, number}',
    description:
      'Names one answer option of an attribute in the list of problems found in a protocol. position is counted from 1.',
  },
  item: {
    id: 'protocolBuilder.describeProtocolProblems.item',
    defaultMessage: 'Item {position, number}',
    description:
      'Names one content item of a stage in the list of problems found in a protocol. position is counted from 1.',
  },
  disease: {
    id: 'protocolBuilder.describeProtocolProblems.disease',
    defaultMessage: 'Disease {position, number}',
    description:
      'Names one disease of a pedigree stage in the list of problems found in a protocol. position is counted from 1.',
  },
  connectionRule: {
    id: 'protocolBuilder.describeProtocolProblems.connectionRule',
    defaultMessage: 'Allowed connection {position, number}',
    description:
      'Names one entry in an edge type’s list of allowed connections (which node types the edge type may connect), in the list of problems found in a protocol. position is counted from 1.',
  },
  form: {
    id: 'protocolBuilder.describeProtocolProblems.form',
    defaultMessage: 'Form',
    description:
      'Names the form of a stage in the list of problems found in a protocol.',
  },
  filter: {
    id: 'protocolBuilder.describeProtocolProblems.filter',
    defaultMessage: 'Filter',
    description:
      'Names the network filter of a stage or side panel in the list of problems found in a protocol. Noun.',
  },
  skipLogic: {
    id: 'protocolBuilder.describeProtocolProblems.skipLogic',
    defaultMessage: 'Skip logic',
    description:
      'Names the skip logic of a stage (the rules that decide whether the stage is skipped) in the list of problems found in a protocol.',
  },
  quickAdd: {
    id: 'protocolBuilder.describeProtocolProblems.quickAdd',
    defaultMessage: 'Quick add',
    description:
      'Names the quick add setting of a name generator stage in the list of problems found in a protocol.',
  },
  background: {
    id: 'protocolBuilder.describeProtocolProblems.background',
    defaultMessage: 'Background',
    description:
      'Names the background setting of a stage in the list of problems found in a protocol.',
  },
  layout: {
    id: 'protocolBuilder.describeProtocolProblems.layout',
    defaultMessage: 'Layout',
    description:
      'Names the layout setting of a stage in the list of problems found in a protocol.',
  },
  columnMapping: {
    id: 'protocolBuilder.describeProtocolProblems.columnMapping',
    defaultMessage: 'Data file columns',
    description:
      'Names the setting that maps the columns of a data file to attributes, in the list of problems found in a protocol.',
  },
  cardOptions: {
    id: 'protocolBuilder.describeProtocolProblems.cardOptions',
    defaultMessage: 'Card display',
    description:
      'Names the settings for what a roster card shows, in the list of problems found in a protocol.',
  },
  sorting: {
    id: 'protocolBuilder.describeProtocolProblems.sorting',
    defaultMessage: 'Sorting',
    description:
      'Names the settings for how nodes are sorted, in the list of problems found in a protocol. Noun.',
  },
  search: {
    id: 'protocolBuilder.describeProtocolProblems.search',
    defaultMessage: 'Search',
    description:
      'Names the settings for searching a roster, in the list of problems found in a protocol. Noun.',
  },
  highlighting: {
    id: 'protocolBuilder.describeProtocolProblems.highlighting',
    defaultMessage: 'Highlighting',
    description:
      'Names the settings for which nodes are highlighted, in the list of problems found in a protocol. Noun.',
  },
  additionalAttributes: {
    id: 'protocolBuilder.describeProtocolProblems.additionalAttributes',
    defaultMessage: 'Additional attributes',
    description:
      'Names the attributes that a prompt assigns to each node, in the list of problems found in a protocol.',
  },
  validation: {
    id: 'protocolBuilder.describeProtocolProblems.validation',
    defaultMessage: 'Validation',
    description:
      'Names the validation rules of an attribute in the list of problems found in a protocol. Noun.',
  },
  name: {
    id: 'protocolBuilder.describeProtocolProblems.name',
    defaultMessage: 'Name',
    description:
      'Names the name of a stage, codebook entry or protocol in the list of problems found in a protocol. Noun.',
  },
  label: {
    id: 'protocolBuilder.describeProtocolProblems.label',
    defaultMessage: 'Label',
    description:
      'Names the label of a node type, edge type or answer option in the list of problems found in a protocol. Noun.',
  },
  color: {
    id: 'protocolBuilder.describeProtocolProblems.color',
    defaultMessage: 'Color',
    description:
      'Names the color setting of a node type, edge type or prompt in the list of problems found in a protocol.',
  },
  shape: {
    id: 'protocolBuilder.describeProtocolProblems.shape',
    defaultMessage: 'Shape',
    description:
      'Names the shape setting of a node type in the list of problems found in a protocol.',
  },
  languages: {
    id: 'protocolBuilder.describeProtocolProblems.languages',
    defaultMessage: 'Languages',
    description:
      'Names the settings for a protocol’s languages in the list of problems found in a protocol.',
  },
  attributeNamed: {
    id: 'protocolBuilder.describeProtocolProblems.attributeNamed',
    defaultMessage: 'Attribute “{name}”',
    description:
      'Names one attribute of the codebook in the list of problems found in a protocol. name is the researcher’s name for it.',
  },
  attributeUnnamed: {
    id: 'protocolBuilder.describeProtocolProblems.attributeUnnamed',
    defaultMessage: 'An attribute without a name',
    description:
      'As attributeNamed, for an attribute of the codebook that has no name.',
  },
  dynamicAttributeNamed: {
    id: 'protocolBuilder.describeProtocolProblems.dynamicAttributeNamed',
    defaultMessage: 'Dynamic attribute “{name}”',
    description:
      'Names one dynamic attribute of the codebook in the list of problems found in a protocol. A dynamic attribute is an attribute whose value is worked out during the interview. name is the researcher’s name for it.',
  },
  dynamicAttributeUnnamed: {
    id: 'protocolBuilder.describeProtocolProblems.dynamicAttributeUnnamed',
    defaultMessage: 'A dynamic attribute without a name',
    description:
      'As dynamicAttributeNamed, for a dynamic attribute that has no name.',
  },
  valueCase: {
    id: 'protocolBuilder.describeProtocolProblems.valueCase',
    defaultMessage: 'Case {position, number}',
    description:
      'Names one case of a dynamic attribute whose value depends on rules, in the list of problems found in a protocol. Each case gives the value that the attribute has when its rules are met. position is counted from 1.',
  },
  value: {
    id: 'protocolBuilder.describeProtocolProblems.value',
    defaultMessage: 'Value',
    description:
      'Names the value of a dynamic attribute, an answer option, a rule or a function in the list of problems found in a protocol. Noun.',
  },
  otherwise: {
    id: 'protocolBuilder.describeProtocolProblems.otherwise',
    defaultMessage: 'Otherwise',
    description:
      'Names the value that a dynamic attribute has when none of its cases applies, in the list of problems found in a protocol.',
  },
  functionNamed: {
    id: 'protocolBuilder.describeProtocolProblems.functionNamed',
    defaultMessage: 'Function “{name}”',
    description:
      'Names one function of the codebook (which calculates a value, such as the number of nodes) in the list of problems found in a protocol. name is the researcher’s name for it.',
  },
  functionUnnamed: {
    id: 'protocolBuilder.describeProtocolProblems.functionUnnamed',
    defaultMessage: 'A function without a name',
    description:
      'As functionNamed, for a function that has no name of its own.',
  },
  layoutNamed: {
    id: 'protocolBuilder.describeProtocolProblems.layoutNamed',
    defaultMessage: 'Layout “{name}”',
    description:
      'Names one layout of the codebook in the list of problems found in a protocol. name is the researcher’s name for it.',
  },
  layoutUnnamed: {
    id: 'protocolBuilder.describeProtocolProblems.layoutUnnamed',
    defaultMessage: 'A layout without a name',
    description: 'As layoutNamed, for a layout that has no name.',
  },
  resourceNamed: {
    id: 'protocolBuilder.describeProtocolProblems.resourceNamed',
    defaultMessage: 'Resource “{name}”',
    description:
      'Names one resource (an image, audio, video or data file) in the list of problems found in a protocol. name is the researcher’s name for it.',
  },
  resourceUnnamed: {
    id: 'protocolBuilder.describeProtocolProblems.resourceUnnamed',
    defaultMessage: 'A resource without a name',
    description: 'As resourceNamed, for a resource that has no name.',
  },
  conditionRules: {
    id: 'protocolBuilder.describeProtocolProblems.conditionRules',
    defaultMessage: 'Rules',
    description:
      'Names the set of rules that conditional text, a conditional section or a dynamic attribute depends on, in the list of problems found in a protocol. The number of one of the rules can follow, as in “Rules, Rule 2”. Noun.',
  },
  missing: {
    id: 'protocolBuilder.describeProtocolProblems.missing',
    defaultMessage: 'A required value is missing.',
    description:
      'A problem found in a protocol, shown after the name of the setting that has no value.',
  },
  notAllowed: {
    id: 'protocolBuilder.describeProtocolProblems.notAllowed',
    defaultMessage: 'The value is not allowed.',
    description:
      'A problem found in a protocol, shown after the name of the setting whose value is not allowed.',
  },
  settingMissing: {
    id: 'protocolBuilder.describeProtocolProblems.settingMissing',
    defaultMessage: 'The required setting “{setting}” has no value.',
    description:
      'A problem found in a protocol. setting is the English name of the setting in the protocol file, such as “mode”.',
  },
  settingNotAllowed: {
    id: 'protocolBuilder.describeProtocolProblems.settingNotAllowed',
    defaultMessage: 'The setting “{setting}” has a value that is not allowed.',
    description:
      'A problem found in a protocol. setting is the English name of the setting in the protocol file, such as “mode”.',
  },
  notSetUpCorrectly: {
    id: 'protocolBuilder.describeProtocolProblems.notSetUpCorrectly',
    defaultMessage: 'Some of its settings are missing or not allowed.',
    description:
      'A problem found in a protocol, shown after the name of the part that has the problem, such as “Prompt 2”.',
  },
  unrecognized: {
    id: 'protocolBuilder.describeProtocolProblems.unrecognized',
    defaultMessage:
      '{count, plural, one {{appName} does not recognize this setting: {settings}.} other {{appName} does not recognize these settings: {settings}.}}',
    description:
      'A problem found in a protocol file: it contains settings that do not exist. settings is a list of the names written in the file, each in quotation marks; count is how many there are; appName is the name of the application, for example Architect.',
  },
  typeMissing: {
    id: 'protocolBuilder.describeProtocolProblems.typeMissing',
    defaultMessage:
      'This uses a node or edge type that is not in the codebook.',
    description:
      'A problem found in a protocol, shown after the name of the part that has the problem, such as “Prompt 2”.',
  },
  layoutMissing: {
    id: 'protocolBuilder.describeProtocolProblems.layoutMissing',
    defaultMessage: 'This uses a layout that is not in the codebook.',
    description:
      'A problem found in a protocol, shown after the name of the part that has the problem, such as “Prompt 2”.',
  },
  duplicateId: {
    id: 'protocolBuilder.describeProtocolProblems.duplicateId',
    defaultMessage:
      'This has the same internal ID as another part of the protocol.',
    description:
      'A problem found in a protocol, shown after the name of the part that has the problem. An internal ID is a code that the application gives to each part of a protocol, which researchers do not see.',
  },
  invalidId: {
    id: 'protocolBuilder.describeProtocolProblems.invalidId',
    defaultMessage: 'The internal ID is missing or not valid.',
    description:
      'A problem found in a protocol, shown after the name of the part that has the problem. An internal ID is a code that the application gives to each part of a protocol, which researchers do not see.',
  },
});

/** Lists whose entries the researcher knows by their position. */
const LISTS: ReadonlyMap<string, MessageDescriptor> = new Map(
  Object.entries({
    prompts: messages.prompt,
    fields: messages.field,
    panels: messages.panel,
    presets: messages.preset,
    rules: messages.rule,
    options: messages.option,
    items: messages.item,
    diseases: messages.disease,
    cases: messages.valueCase,
    endpointRules: messages.connectionRule,
  }),
);

const SETTINGS: ReadonlyMap<string, MessageDescriptor> = new Map([
  ['form', messages.form],
  ['filter', messages.filter],
  ['skipLogic', messages.skipLogic],
  ['quickAdd', messages.quickAdd],
  ['background', messages.background],
  ['layout', messages.layout],
  ['columnMapping', messages.columnMapping],
  ['cardOptions', messages.cardOptions],
  ['sortOptions', messages.sorting],
  ['sortOrder', messages.sorting],
  ['binSortOrder', messages.sorting],
  ['bucketSortOrder', messages.sorting],
  ['searchOptions', messages.search],
  ['highlight', messages.highlighting],
  ['additionalAttributes', messages.additionalAttributes],
  ['validation', messages.validation],
  ['conditions', messages.conditionRules],
  ['conditionId', messages.conditionRules],
  ['value', messages.value],
  ['otherwise', messages.otherwise],
  ['name', messages.name],
  ['label', messages.label],
  ['color', messages.color],
  ['shape', messages.shape],
  ['localization', messages.languages],
]);

/** Records whose entries the researcher knows by their name. */
const RECORDS: ReadonlyMap<
  string,
  Readonly<{ named: MessageDescriptor; unnamed: MessageDescriptor }>
> = new Map([
  [
    'variables',
    { named: messages.attributeNamed, unnamed: messages.attributeUnnamed },
  ],
  [
    'dynamicAttributes',
    {
      named: messages.dynamicAttributeNamed,
      unnamed: messages.dynamicAttributeUnnamed,
    },
  ],
  [
    'functions',
    { named: messages.functionNamed, unnamed: messages.functionUnnamed },
  ],
  ['layouts', { named: messages.layoutNamed, unnamed: messages.layoutUnnamed }],
  [
    'assetManifest',
    { named: messages.resourceNamed, unnamed: messages.resourceUnnamed },
  ],
]);

/** How much of `path` the name of its place already says. */
const placeDepth = ([root, second]: Path): number => {
  if (root === 'stages') return 2;
  if (root === 'codebook') {
    if (second === 'node' || second === 'edge') return 3;
    return second === 'ego' || second === 'interview' ? 2 : 1;
  }
  return 0;
};

/**
 * The parts of `path` that have a name in the editor, and the last setting on
 * the path when it is not one of them. A setting inside a list or a record is
 * said by its entry, so the list itself is never a setting.
 */
const readPath = (path: Path, protocol: Entry, intl: IntlShape) => {
  const steps: string[] = [];
  let unnamedSetting: string | undefined;
  for (let index = placeDepth(path); index < path.length; index += 1) {
    const segment = path[index];
    if (typeof segment !== 'string') continue;
    // Skip logic keeps its rules in a filter that the editor does not mention.
    if (segment === 'filter' && path[index - 1] === 'skipLogic') continue;
    const next = path[index + 1];
    const list = LISTS.get(segment);
    const record = RECORDS.get(segment);
    if (list !== undefined && typeof next === 'number') {
      steps.push(intl.formatMessage(list, { position: next + 1 }));
      unnamedSetting = undefined;
      index += 1;
    } else if (record !== undefined && typeof next === 'string') {
      const name = nameOf(getValue(protocol, path.slice(0, index + 2)));
      steps.push(
        name === undefined
          ? intl.formatMessage(record.unnamed)
          : intl.formatMessage(record.named, { name }),
      );
      unnamedSetting = undefined;
      index += 1;
    } else {
      const setting =
        // A stage's `label` is what the editor calls its name.
        segment === 'label' && path[0] === 'stages' && index === 2
          ? messages.name
          : SETTINGS.get(segment);
      if (setting === undefined) {
        unnamedSetting = segment;
      } else {
        const step = intl.formatMessage(setting);
        if (steps.at(-1) !== step) steps.push(step);
        unnamedSetting = undefined;
      }
      // The next segment is the id of one of the setting's entries.
      if (segment === 'conditions' && typeof next === 'string') index += 1;
    }
  }
  return { steps, unnamedSetting };
};

const languagesOf = (protocol: Entry): readonly LocaleTag[] => {
  const localization = protocol.localization;
  const locales = isEntry(localization) ? localization.locales : undefined;
  return Array.isArray(locales)
    ? locales.filter(
        (locale): locale is LocaleTag => typeof locale === 'string',
      )
    : [];
};

/**
 * The validator's own sentence where it wrote one for a researcher, with names
 * in place of ids, or undefined where the message only describes a data shape
 * or is about an id that the protocol does not name.
 */
const authoredSentence = (
  { code, message }: ProtocolValidationIssue,
  names: ReadonlyMap<string, string>,
): string | undefined => {
  if (code !== 'custom' && !message.endsWith('.')) return undefined;
  const named = message.replace(QUOTED_UUID, (quoted, id: string) => {
    const name = names.get(id);
    return name === undefined ? quoted : `"${name}"`;
  });
  return named.search(QUOTED_UUID) === -1 ? named : undefined;
};

const unrecognizedKeys = ({
  code,
  params,
}: ProtocolValidationIssue): readonly string[] =>
  code === 'unrecognized_keys' && Array.isArray(params?.keys)
    ? params.keys.filter((key): key is string => typeof key === 'string')
    : [];

const own = (sentence: string) => ({ sentence, inEnglish: false });

const describeIssue = (
  issue: ProtocolValidationIssue,
  path: Path,
  unnamedSetting: string | undefined,
  protocol: Entry,
  names: ReadonlyMap<string, string>,
  appName: string,
): Readonly<{ sentence: string; inEnglish: boolean }> => {
  const keys = unrecognizedKeys(issue);
  if (keys.length > 0) {
    return own(
      createMessageError(messages.unrecognized, {
        appName,
        count: keys.length,
        settings: { list: keys.map((key) => `“${key}”`) },
      }),
    );
  }
  if (issue.params?.rule === DUPLICATE_OBJECT_ID) {
    return own(createMessageError(messages.duplicateId));
  }
  if (path.at(-1) === 'id') return own(createMessageError(messages.invalidId));

  const authored = authoredSentence(issue, names);
  if (authored !== undefined) return { sentence: authored, inEnglish: true };

  if (new RegExp(`(?:node|edge) type "${UUID}"`, 'i').test(issue.message)) {
    return own(createMessageError(messages.typeMissing));
  }
  if (new RegExp(`layout "${UUID}"`, 'i').test(issue.message)) {
    return own(createMessageError(messages.layoutMissing));
  }

  const missing = isUnanswered(getValue(protocol, path));
  if (unnamedSetting !== undefined) {
    return own(
      createMessageError(
        missing ? messages.settingMissing : messages.settingNotAllowed,
        { setting: unnamedSetting },
      ),
    );
  }
  if (missing) return own(createMessageError(messages.missing));
  const last = path.at(-1);
  const isWholeEntry =
    typeof last === 'number' ||
    path.length === placeDepth(path) ||
    RECORDS.has(String(path.at(-2)));
  return own(
    createMessageError(
      isWholeEntry ? messages.notSetUpCorrectly : messages.notAllowed,
    ),
  );
};

/**
 * Validation's issues in the researcher's own terms: each part of the protocol
 * that has a problem, by the name that the editor shows for it, with a sentence
 * for each problem in it. The protocol is not valid, so nothing about its shape
 * is assumed. Stages come first, in the order of the interview.
 */
export function describeProtocolProblems(
  protocol: unknown,
  issues: readonly ProtocolValidationIssue[],
  intl: IntlShape,
  languageName: (locale: LocaleTag) => string,
  appName: string,
  stageNumbers = true,
): DescribedPlace[] {
  const source = isEntry(protocol) ? protocol : {};
  const names = namesById(source);
  const languages = languagesOf(source);
  const places = new Map<
    string,
    { order: number; name: string; problems: Map<string, DescribedProblem> }
  >();

  for (const issue of issues) {
    const place = placeAt(issue.path, source);
    const placeKey = JSON.stringify(place);
    const name = placeName(place, stageNumbers);
    const entry = places.get(placeKey) ?? {
      order: place.kind === 'stage' ? place.position : Number.MAX_SAFE_INTEGER,
      name: formatMessageError(name, intl) ?? name,
      problems: new Map<string, DescribedProblem>(),
    };
    places.set(placeKey, entry);

    const last = issue.path.at(-1);
    const language =
      typeof last === 'string' && languages.includes(last) ? last : undefined;
    const path = language === undefined ? issue.path : issue.path.slice(0, -1);
    const { steps, unnamedSetting } = readPath(path, source, intl);
    const described = describeIssue(
      issue,
      issue.path,
      language === undefined ? unnamedSetting : undefined,
      source,
      names,
      appName,
    );
    const encoded =
      language !== undefined && languages.length > 1
        ? problemInLanguage(
            described.sentence,
            language,
            languageName(language),
          )
        : described.sentence;
    const sentence = formatMessageError(encoded, intl) ?? encoded;
    const key = JSON.stringify([steps, sentence]);
    entry.problems.set(key, {
      key,
      steps,
      sentence,
      inEnglish: described.inEnglish,
    });
  }

  return [...places]
    .toSorted(([, a], [, b]) => a.order - b.order)
    .map(([key, { name, problems }]) => ({
      key,
      name,
      // A problem with the whole place comes before those with its parts.
      problems: [...problems.values()].toSorted(
        (a, b) => Number(a.steps.length > 0) - Number(b.steps.length > 0),
      ),
    }));
}

const refusalMessages = defineMessages({
  cannotBeDownloadedYet: {
    id: 'protocolBuilder.finishStageText.cannotBeDownloadedYet',
    defaultMessage: 'This protocol can’t be downloaded yet',
    description:
      'Title of the note in the Issues panel of the toolbar, and of the dialog shown when a download is refused, while a stage that ends the interview has no text for a screen it shows in the protocol’s default language, while Network Canvas’s built-in wording has no text in that language, while the protocol needs a fallback language and none has been chosen, or while two labels participants choose between are the same.',
  },
  missingFallbackLanguage: {
    id: 'protocolBuilder.fallbackLanguage.missing',
    defaultMessage:
      'Network Canvas has no built-in wording in {language}, so this protocol needs a fallback language. When an update adds text to the interview, participants see that text in the fallback language. Choose one on the Languages page. The protocol can’t be downloaded until then.',
    description:
      'Shown while the protocol’s default language is one Network Canvas has no built-in wording in (for example Swahili or Mexican Spanish) and the researcher has not yet chosen the protocol’s fallback language. An update to Network Canvas can add text to the interview, such as a new message, that a protocol written earlier has no translation of; participants then see that text in the fallback language, which must be one of the languages Network Canvas has built-in wording in. “The Languages page” is the page of the protocol editor that lists the protocol’s languages, where the fallback language is chosen. language is the name of the default language, for example “Swahili”.',
  },
  labelCollisions: {
    id: 'protocolBuilder.labelCollisions.downloadRefused',
    defaultMessage:
      'Some answer options or diseases have the same label in one of the protocol’s languages, so participants could not tell them apart. They are listed under Issues. The protocol can’t be downloaded until each pair has different labels.',
    description:
      'Shown in the dialog that refuses to download (or send) a protocol while two answer options of one attribute, or two diseases of a Narrative Pedigree stage, have the same label in one of the protocol’s languages, as a participant would see it: written the same, differing only in capital letters or spaces at either end, or because one has no translation in that language and shows another language’s text instead. Researcher-facing. “Issues” is the label of the button that opens a panel naming each pair.',
  },
  missingBuiltInWording: {
    id: 'protocolBuilder.builtInWording.missingInDefaultLanguage',
    defaultMessage:
      'Network Canvas has no built-in wording, such as button labels and messages, in {language}. Translate it into {language}, or make a language that has built-in wording the default. The protocol can’t be downloaded until then.',
    description:
      'Shown while the protocol’s default language is one Network Canvas has no built-in wording in (for example Mexican Spanish or Japanese), so the wording Network Canvas supplies (button labels, messages and similar) has no text in it. The researcher can translate that wording into the language in the translation table, or make another of the protocol’s languages that Network Canvas has wording in (for example Spanish) the default. language is the name of the default language, for example “Spanish (Mexico)”.',
  },
  missingClosingAndFinishedText: {
    id: 'protocolBuilder.finishStageText.missingClosingAndFinishedText',
    defaultMessage:
      'A stage that ends the interview has no text for its closing screen or its finished screen in {language}. The protocol can’t be downloaded until they’re added.',
    description:
      'Shown while a stage that ends the interview (a Finish Screen stage) has neither the text of its closing screen (where the participant finishes the interview) nor the text of its finished screen (shown once the interview has ended) in the protocol’s default language. language is the name of that language, for example “Japanese”.',
  },
  missingClosingText: {
    id: 'protocolBuilder.finishStageText.missingClosingText',
    defaultMessage:
      'A stage that ends the interview has no text for its closing screen in {language}. The protocol can’t be downloaded until it’s added.',
    description:
      'Shown while a stage that ends the interview (a Finish Screen stage) has no text for its closing screen, where the participant finishes the interview, in the protocol’s default language. language is the name of that language, for example “Japanese”.',
  },
  missingFinishedText: {
    id: 'protocolBuilder.finishStageText.missingFinishedText',
    defaultMessage:
      'A stage that ends the interview has no text for its finished screen in {language}. The protocol can’t be downloaded until it’s added.',
    description:
      'Shown while a stage that ends the interview (a Finish Screen stage) has no text for its finished screen, shown to the participant once the interview has ended, in the protocol’s default language. language is the name of that language, for example “Japanese”.',
  },
});

const describeMissingText = ({ missing }: FinishStageTextProblem) => {
  if (!missing.includes('content')) return refusalMessages.missingFinishedText;
  if (!missing.includes('finishedContent'))
    return refusalMessages.missingClosingText;
  return refusalMessages.missingClosingAndFinishedText;
};

/** The title for a refused download, matching the note in the Issues panel. */
export const DownloadRefusalTitle = (): string =>
  useAppIntl().formatMessage(refusalMessages.cannotBeDownloadedYet);

/** What stops the download, and that it does. */
export const DownloadRefusalMessage = ({
  problem,
}: Readonly<{ problem: DownloadRefusal }>): string => {
  const intl = useAppIntl();
  const languageName = useLanguageName();
  if (isLabelCollisionsSummary(problem)) {
    return intl.formatMessage(refusalMessages.labelCollisions);
  }
  const language = languageName(problem.locale);
  if (isFallbackLanguageMissing(problem)) {
    return intl.formatMessage(refusalMessages.missingFallbackLanguage, {
      language,
    });
  }
  return intl.formatMessage(
    isBuiltInWordingSummary(problem)
      ? refusalMessages.missingBuiltInWording
      : describeMissingText(problem),
    { language },
  );
};
