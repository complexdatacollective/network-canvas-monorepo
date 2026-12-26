import { isEqual, omit } from 'es-toolkit';

import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import type { OwnerRef } from '@codaco/protocol-builder/display/codebookLinks';
import { interfaceDisplayName } from '@codaco/protocol-builder/interfaces/interfaceNames';
import { describeCondition } from '@codaco/protocol-builder/stagesMap/describeCondition';
import { stageName } from '@codaco/protocol-builder/stagesMap/stageName';
import {
  type CurrentProtocol,
  getLocaleMetadata,
  type SkipLogic,
} from '@codaco/protocol-validation';
import { shapeChanges } from '~/lib/protocol/shapeChanges';

import type { ProtocolChange } from './viewModels';

const messages = defineMessages({
  skipLogic: {
    id: 'fresco.compareProtocols.skipLogic',
    defaultMessage: 'Skip logic',
    description:
      'Shown below the name of a stage in the list of changes between two versions of a protocol, when the skip logic of the stage is different.',
  },
  atStart: {
    id: 'fresco.compareProtocols.atStart',
    defaultMessage: 'At the beginning',
    description:
      'Position of a stage that was moved, in one of the two versions of a protocol that are compared: no stage that kept its place is before it.',
  },
  afterStage: {
    id: 'fresco.compareProtocols.afterStage',
    defaultMessage: 'After “{stage}”',
    description:
      'Position of a stage that was moved, in one of the two versions of a protocol that are compared. stage is the name of the stage before it.',
  },
  skippedWhen: {
    id: 'fresco.compareProtocols.skippedWhen',
    defaultMessage:
      '{destination, select, stage {Skipped when {condition}. The next stage is then “{stage}”.} finish {Skipped when {condition}. The next stage is then the one that ends the interview.} other {Skipped when {condition}.}}',
    description:
      'The skip logic of a stage in one of the two versions of a protocol that are compared. condition is one or more rules, such as “Age is less than 18”. stage is the name of the stage that follows when this stage is skipped.',
  },
  shownWhen: {
    id: 'fresco.compareProtocols.shownWhen',
    defaultMessage:
      '{destination, select, stage {Shown only when {condition}. Otherwise, the next stage is “{stage}”.} finish {Shown only when {condition}. Otherwise, the next stage is the one that ends the interview.} other {Shown only when {condition}.}}',
    description:
      'The skip logic of a stage in one of the two versions of a protocol that are compared. condition is one or more rules, such as “Age is less than 18”. stage is the name of the stage that follows when this stage is not shown.',
  },
  prompts: {
    id: 'fresco.compareProtocols.prompts',
    defaultMessage:
      '{kind, select, added {{count, plural, one {# prompt added} other {# prompts added}}} removed {{count, plural, one {# prompt removed} other {# prompts removed}}} other {{count, plural, one {# prompt changed} other {# prompts changed}}}}',
    description:
      'What is different in the prompts of a stage between two versions of a protocol. A prompt is a question or an instruction for the participant.',
  },
  fields: {
    id: 'fresco.compareProtocols.fields',
    defaultMessage:
      '{kind, select, added {{count, plural, one {# form field added} other {# form fields added}}} removed {{count, plural, one {# form field removed} other {# form fields removed}}} other {{count, plural, one {# form field changed} other {# form fields changed}}}}',
    description:
      'What is different in the form of a stage between two versions of a protocol.',
  },
  options: {
    id: 'fresco.compareProtocols.options',
    defaultMessage:
      '{kind, select, added {Option “{value}” added} removed {Option “{value}” removed} other {Option “{value}” changed}}',
    description:
      'What is different in the options of an attribute between two versions of a protocol. value is the stored value of the option.',
  },
  attributeCount: {
    id: 'fresco.compareProtocols.attributeCount',
    defaultMessage:
      '{count, plural, one {With # attribute} other {With # attributes}}',
    description:
      'Shown for a node type or an edge type that was added to a protocol or removed from it.',
  },
  attributeType: {
    id: 'fresco.compareProtocols.attributeType',
    defaultMessage: 'Different attribute type',
    description:
      'What is different in an attribute between two versions of a protocol: the kind of answer that it stores, for example a number in place of text.',
  },
  settings: {
    id: 'fresco.compareProtocols.settings',
    defaultMessage: 'Different settings',
    description:
      'What is different in a part of a protocol, such as a stage or an attribute, between two versions of the protocol, when Fresco does not name the settings.',
  },
  nodeType: {
    id: 'fresco.compareProtocols.nodeType',
    defaultMessage: 'Node type',
    description:
      'Shown below the name of a node type in the list of changes between two versions of a protocol.',
  },
  edgeType: {
    id: 'fresco.compareProtocols.edgeType',
    defaultMessage: 'Edge type',
    description:
      'Shown below the name of an edge type in the list of changes between two versions of a protocol.',
  },
  ego: {
    id: 'fresco.compareProtocols.ego',
    defaultMessage: 'Ego',
    description:
      'Name of the participant in the list of changes between two versions of a protocol.',
  },
  participant: {
    id: 'fresco.compareProtocols.participant',
    defaultMessage: 'Participant',
    description:
      'Shown below the word “Ego” in the list of changes between two versions of a protocol.',
  },
  interview: {
    id: 'fresco.compareProtocols.interview',
    defaultMessage: 'Interview',
    description:
      'Name of the part of the codebook that belongs to the interview as a whole, in the list of changes between two versions of a protocol. Noun.',
  },
  codebookSection: {
    id: 'fresco.compareProtocols.codebookSection',
    defaultMessage: 'Section of the codebook',
    description:
      'Shown below the word “Interview” in the list of changes between two versions of a protocol.',
  },
  attribute: {
    id: 'fresco.compareProtocols.attribute',
    defaultMessage:
      '{entity, select, node {Attribute of the node type “{type}”} edge {Attribute of the edge type “{type}”} other {Attribute of ego}}',
    description:
      'Shown below the name of an attribute in the list of changes between two versions of a protocol. type is the name of the node type or edge type. Ego is the participant.',
  },
  dynamicAttribute: {
    id: 'fresco.compareProtocols.dynamicAttribute',
    defaultMessage:
      '{entity, select, node {Dynamic attribute of the node type “{type}”} edge {Dynamic attribute of the edge type “{type}”} interview {Dynamic attribute of the interview} other {Dynamic attribute of ego}}',
    description:
      'Shown below the name of a dynamic attribute in the list of changes between two versions of a protocol. type is the name of the node type or edge type. Ego is the participant.',
  },
  layout: {
    id: 'fresco.compareProtocols.layout',
    defaultMessage: 'Layout',
    description:
      'Shown below the name of a layout in the list of changes between two versions of a protocol. A layout stores the positions of nodes on a canvas. Noun.',
  },
  resource: {
    id: 'fresco.compareProtocols.resource',
    defaultMessage: 'Resource',
    description:
      'Shown below the name of a resource, such as an image or a data file, in the list of changes between two versions of a protocol.',
  },
  language: {
    id: 'fresco.compareProtocols.language',
    defaultMessage: 'Language',
    description:
      'Shown below the name of a language in the list of changes between two versions of a protocol.',
  },
  defaultLanguage: {
    id: 'fresco.compareProtocols.defaultLanguage',
    defaultMessage: 'Default language',
    description:
      'Setting of a protocol, in the list of changes between two versions of it.',
  },
  fallbackLanguage: {
    id: 'fresco.compareProtocols.fallbackLanguage',
    defaultMessage: 'Fallback language',
    description:
      'Setting of a protocol, in the list of changes between two versions of it: the language that is used where the default language has no translation.',
  },
  interfaceText: {
    id: 'fresco.compareProtocols.interfaceText',
    defaultMessage: 'Wording of buttons and messages',
    description:
      'Part of a protocol, in the list of changes between two versions of it: the wording of the interview that belongs to no stage.',
  },
  name: {
    id: 'fresco.compareProtocols.name',
    defaultMessage: 'Protocol name',
    description:
      'Part of the details of a protocol, in the list of changes between two versions of it.',
  },
  description: {
    id: 'fresco.compareProtocols.description',
    defaultMessage: 'Description',
    description:
      'Part of the details of a protocol, in the list of changes between two versions of it. Noun.',
  },
  experiments: {
    id: 'fresco.compareProtocols.experiments',
    defaultMessage: 'Experimental features',
    description:
      'Part of the details of a protocol, in the list of changes between two versions of it.',
  },
  protocolSetting: {
    id: 'fresco.compareProtocols.protocolSetting',
    defaultMessage: 'Setting of the protocol',
    description:
      'Shown below the name of a setting that belongs to the whole protocol, such as “Protocol name”, in the list of changes between two versions of a protocol.',
  },
});

type Difference<T> = Readonly<{
  id: string;
  kind: 'added' | 'edited' | 'removed';
  before: T | undefined;
  after: T | undefined;
}>;

/** The entries that differ, by id: those that remain or are new, then the others. */
const differences = <T>(
  before: Readonly<Record<string, T>> = {},
  after: Readonly<Record<string, T>> = {},
): Difference<T>[] => [
  ...Object.entries(after).flatMap(([id, entry]): Difference<T>[] => {
    if (!Object.hasOwn(before, id)) {
      return [{ id, kind: 'added', before: undefined, after: entry }];
    }
    return isEqual(before[id], entry)
      ? []
      : [{ id, kind: 'edited', before: before[id], after: entry }];
  }),
  ...Object.entries(before).flatMap(([id, entry]): Difference<T>[] =>
    Object.hasOwn(after, id)
      ? []
      : [{ id, kind: 'removed', before: entry, after: undefined }],
  ),
];

const byId = <T extends Readonly<{ id: string }>>(entries: readonly T[] = []) =>
  Object.fromEntries(entries.map((entry) => [entry.id, entry]));

/**
 * The ids that keep their order between two lists: the longest increasing
 * sequence of positions. The other ids are the fewest that must have moved.
 */
const keptInOrder = (before: readonly string[], after: readonly string[]) => {
  const positions = new Map(before.map((id, position) => [id, position]));
  const common = after.flatMap((id) => {
    const position = positions.get(id);
    return position === undefined ? [] : [{ id, position }];
  });
  const best: string[][] = [];
  common.forEach(({ position }, index) => {
    let longest: string[] = [];
    common.slice(0, index).forEach((earlier, at) => {
      const run = best[at] ?? [];
      if (earlier.position < position && run.length > longest.length) {
        longest = run;
      }
    });
    best.push([...longest, common[index]?.id ?? '']);
  });
  return new Set(
    best.reduce((one, other) => (other.length > one.length ? other : one), []),
  );
};

type Stage = CurrentProtocol['stages'][number];
type Comparison = Readonly<{
  from: CurrentProtocol;
  to: CurrentProtocol;
  intl: IntlShape;
}>;
type Entry = Partial<ProtocolChange> &
  Pick<ProtocolChange, 'id' | 'area' | 'kind' | 'label' | 'what'>;

const change = (entry: Entry): ProtocolChange => ({
  before: null,
  after: null,
  detail: [],
  affectsData: false,
  place: null,
  ...entry,
});

/** Both names, when an entry has another one than before. */
const renamed = (before: string | undefined, after: string | undefined) =>
  before === undefined || after === undefined || before === after
    ? {}
    : { before, after };

const describeSkipLogic = (
  { action, filter, destination }: SkipLogic,
  stageId: string,
  protocol: CurrentProtocol,
  intl: IntlShape,
) => {
  const stage = protocol.stages.find(
    ({ id }) => destination?.type === 'stage' && id === destination.stageId,
  );
  return intl.formatMessage(
    action === 'SKIP' ? messages.skippedWhen : messages.shownWhen,
    {
      condition: describeCondition(filter, stageId, protocol, intl),
      destination: destination?.type ?? 'next',
      stage: stage === undefined ? '' : stageName(stage.label, intl),
    },
  );
};

const pathChanges = ({ from, to, intl }: Comparison): ProtocolChange[] => {
  const kept = keptInOrder(
    from.stages.map(({ id }) => id),
    to.stages.map(({ id }) => id),
  );
  const positionIn = (stages: readonly Stage[], stageId: string) => {
    const at = stages.findIndex(({ id }) => id === stageId);
    const previous = stages.slice(0, at).findLast(({ id }) => kept.has(id));
    return previous === undefined
      ? intl.formatMessage(messages.atStart)
      : intl.formatMessage(messages.afterStage, {
          stage: stageName(previous.label, intl),
        });
  };
  const earlier = byId<Stage>(from.stages);

  return to.stages.flatMap((stage) => {
    const { id, skipLogic } = stage;
    const before = earlier[id];
    if (before === undefined) return [];
    const place = { page: 'stage', stageId: id } as const;
    const label = stageName(stage.label, intl);
    const changes: ProtocolChange[] = [];
    if (!kept.has(id)) {
      changes.push(
        change({
          id: `moved:${id}`,
          area: 'path',
          kind: 'moved',
          label,
          what: interfaceDisplayName(stage.type, intl) ?? stage.type,
          before: positionIn(from.stages, id),
          after: positionIn(to.stages, id),
          place,
        }),
      );
    }
    if (!isEqual(before.skipLogic, skipLogic)) {
      changes.push(
        change({
          id: `skipLogic:${id}`,
          area: 'path',
          kind:
            before.skipLogic === undefined
              ? 'added'
              : skipLogic === undefined
                ? 'removed'
                : 'edited',
          label,
          what: intl.formatMessage(messages.skipLogic),
          before:
            before.skipLogic === undefined
              ? null
              : describeSkipLogic(before.skipLogic, id, from, intl),
          after:
            skipLogic === undefined
              ? null
              : describeSkipLogic(skipLogic, id, to, intl),
          place,
        }),
      );
    }
    return changes;
  });
};

type Parts = Readonly<{ id: string }>[];

const promptsOf = (stage: Stage): Parts =>
  'prompts' in stage ? (stage.prompts ?? []) : [];
const fieldsOf = (stage: Stage): Parts =>
  'form' in stage ? (stage.form?.fields ?? []) : [];

/** A stage without what the other lines of its change describe. */
const otherSettingsOf = (stage: Stage) => ({
  ...omit(stage, ['label', 'skipLogic']),
  prompts: undefined,
  form:
    'form' in stage && stage.form ? omit(stage.form, ['fields']) : undefined,
});

const countParts = (
  message: (typeof messages)['prompts' | 'fields'],
  before: Parts,
  after: Parts,
  intl: IntlShape,
) => {
  const different = differences(byId(before), byId(after));
  const lines = (['added', 'edited', 'removed'] as const).flatMap((kind) => {
    const count = different.filter((each) => each.kind === kind).length;
    return count === 0 ? [] : [intl.formatMessage(message, { kind, count })];
  });
  const isReordered = lines.length === 0 && !isEqual(before, after);
  return { lines, isReordered };
};

/**
 * A stage with the settings that a published version has though nobody chose
 * them. A draft may leave them out.
 */
const withDefaults = (stage: Stage): Stage =>
  stage.type === 'NarrativePedigree'
    ? { ...stage, showAtRiskStatuses: stage.showAtRiskStatuses ?? false }
    : stage;

const stageChanges = ({ from, to, intl }: Comparison): ProtocolChange[] =>
  differences(
    byId(from.stages.map((stage) => omit(withDefaults(stage), ['skipLogic']))),
    byId(to.stages.map((stage) => omit(withDefaults(stage), ['skipLogic']))),
  ).flatMap(({ id, kind }) => {
    const before = from.stages.find((stage) => stage.id === id);
    const after = to.stages.find((stage) => stage.id === id);
    const stage = after ?? before;
    if (stage === undefined) return [];
    const entry = {
      id: `stage:${id}`,
      area: 'stage',
      kind,
      label: stageName(stage.label, intl),
      what: interfaceDisplayName(stage.type, intl) ?? stage.type,
      place:
        after === undefined ? null : ({ page: 'stage', stageId: id } as const),
    } as const;
    if (before === undefined || after === undefined) return [change(entry)];

    const prompts = countParts(
      messages.prompts,
      promptsOf(before),
      promptsOf(after),
      intl,
    );
    const fields = countParts(
      messages.fields,
      fieldsOf(before),
      fieldsOf(after),
      intl,
    );
    const hasOtherSettings =
      prompts.isReordered ||
      fields.isReordered ||
      !isEqual(
        otherSettingsOf(withDefaults(before)),
        otherSettingsOf(withDefaults(after)),
      );
    return [
      change({
        ...entry,
        ...renamed(stageName(before.label, intl), stageName(after.label, intl)),
        detail: [
          ...prompts.lines,
          ...fields.lines,
          ...(hasOtherSettings ? [intl.formatMessage(messages.settings)] : []),
        ],
      }),
    ];
  });

type Codebook = CurrentProtocol['codebook'];
type EntityDefinition =
  | NonNullable<Codebook['node']>[string]
  | NonNullable<Codebook['edge']>[string]
  | NonNullable<Codebook['ego']>;
type OwnerDefinition = EntityDefinition | NonNullable<Codebook['interview']>;
type Attribute = NonNullable<EntityDefinition['variables']>[string];
type DynamicAttribute = NonNullable<
  OwnerDefinition['dynamicAttributes']
>[string];

const optionsOf = (attribute: Attribute) =>
  'options' in attribute
    ? Object.fromEntries(
        (attribute.options ?? []).map((option) => [
          String(option.value),
          option,
        ]),
      )
    : {};

/** What is different in an attribute that both versions have. */
const attributeDetail = (
  before: Attribute,
  after: Attribute,
  intl: IntlShape,
) => {
  if (before.type !== after.type) {
    return [intl.formatMessage(messages.attributeType)];
  }
  const options = differences(optionsOf(before), optionsOf(after)).map(
    ({ id, kind }) => intl.formatMessage(messages.options, { kind, value: id }),
  );
  const others = ['name', ...(options.length > 0 ? ['options'] : [])];
  const settingsOf = (attribute: Attribute) =>
    Object.fromEntries(
      Object.entries(attribute).filter(([key]) => !others.includes(key)),
    );
  return isEqual(settingsOf(before), settingsOf(after))
    ? options
    : [...options, intl.formatMessage(messages.settings)];
};

const dynamicAttributeDetail = (
  before: DynamicAttribute,
  after: DynamicAttribute,
  intl: IntlShape,
) => {
  if (before.type !== after.type) {
    return [intl.formatMessage(messages.attributeType)];
  }
  return isEqual(omit(before, ['name']), omit(after, ['name']))
    ? []
    : [intl.formatMessage(messages.settings)];
};

/** The attributes that store answers. The interview has only dynamic ones. */
const variablesOf = (definition: OwnerDefinition | undefined) =>
  definition !== undefined && 'variables' in definition
    ? definition.variables
    : undefined;

const ownerChanges = (
  owner: OwnerRef,
  { kind, before, after }: Omit<Difference<OwnerDefinition>, 'id'>,
  affected: ReadonlySet<string>,
  intl: IntlShape,
): ProtocolChange[] => {
  const nameOf = (definition: OwnerDefinition | undefined) =>
    definition !== undefined && 'name' in definition
      ? definition.name
      : undefined;
  const typeName = nameOf(after) ?? nameOf(before) ?? '';
  const entity = {
    id: `type:${owner.type ?? owner.entity}`,
    area: 'codebook',
    label:
      owner.type === undefined
        ? intl.formatMessage(messages[owner.entity])
        : typeName,
    what: intl.formatMessage(
      {
        node: messages.nodeType,
        edge: messages.edgeType,
        ego: messages.participant,
        interview: messages.codebookSection,
      }[owner.entity],
    ),
    place:
      after === undefined ? null : ({ page: 'codebook', link: owner } as const),
  } as const;

  if (kind !== 'edited' && owner.type !== undefined) {
    const count = Object.keys(variablesOf(after ?? before) ?? {}).length;
    return [
      change({
        ...entity,
        kind,
        detail:
          count === 0
            ? []
            : [intl.formatMessage(messages.attributeCount, { count })],
        affectsData: affected.has(owner.type),
      }),
    ];
  }

  const names = { entity: owner.entity, type: typeName };
  const attributes = differences(variablesOf(before), variablesOf(after)).map(
    ({ id, kind: attributeKind, before: old, after: current }) =>
      change({
        id: `attribute:${id}`,
        area: 'codebook',
        kind: attributeKind,
        label: current?.name ?? old?.name ?? id,
        what: intl.formatMessage(messages.attribute, names),
        ...renamed(old?.name, current?.name),
        detail: old && current ? attributeDetail(old, current, intl) : [],
        affectsData: affected.has(id),
        place: current
          ? { page: 'codebook', link: { ...owner, attribute: id } }
          : null,
      }),
  );
  const dynamic = differences(
    before?.dynamicAttributes,
    after?.dynamicAttributes,
  ).map(({ id, kind: attributeKind, before: old, after: current }) =>
    change({
      id: `dynamicAttribute:${id}`,
      area: 'codebook',
      kind: attributeKind,
      label: current?.name ?? old?.name ?? id,
      what: intl.formatMessage(messages.dynamicAttribute, names),
      ...renamed(old?.name, current?.name),
      detail: old && current ? dynamicAttributeDetail(old, current, intl) : [],
      affectsData: affected.has(id),
      place: current
        ? { page: 'codebook', link: { ...owner, attribute: id } }
        : null,
    }),
  );
  const settingsOf = (definition: OwnerDefinition | undefined) =>
    Object.fromEntries(
      Object.entries(definition ?? {}).filter(
        ([key]) => !['name', 'variables', 'dynamicAttributes'].includes(key),
      ),
    );
  const hasOtherSettings = !isEqual(settingsOf(before), settingsOf(after));
  const rename = renamed(nameOf(before), nameOf(after));
  return [
    ...(hasOtherSettings || 'after' in rename
      ? [
          change({
            ...entity,
            kind: 'edited',
            ...rename,
            detail: hasOtherSettings
              ? [intl.formatMessage(messages.settings)]
              : [],
          }),
        ]
      : []),
    ...attributes,
    ...dynamic,
  ];
};

const codebookChanges = ({ from, to, intl }: Comparison): ProtocolChange[] => {
  const before = from.codebook;
  const after = to.codebook;
  const affected = new Set(
    shapeChanges(before, after).map((each) => {
      switch (each.kind) {
        case 'typeRemoved':
          return each.typeId;
        case 'layoutRemoved':
          return each.layoutId;
        case 'attributeRemoved':
        case 'attributeTypeChanged':
        case 'optionRemoved':
        default:
          return each.attributeId;
      }
    }),
  );
  return [
    ...differences<EntityDefinition>(before.node, after.node).flatMap(
      ({ id, ...difference }) =>
        ownerChanges({ entity: 'node', type: id }, difference, affected, intl),
    ),
    ...differences<EntityDefinition>(before.edge, after.edge).flatMap(
      ({ id, ...difference }) =>
        ownerChanges({ entity: 'edge', type: id }, difference, affected, intl),
    ),
    ...(['ego', 'interview'] as const).flatMap((entity) =>
      ownerChanges(
        { entity },
        {
          kind: 'edited',
          before: before[entity] ?? {},
          after: after[entity] ?? {},
        },
        affected,
        intl,
      ),
    ),
    ...differences(before.layouts, after.layouts).map(
      ({ id, kind, before: old, after: current }) =>
        change({
          id: `layout:${id}`,
          area: 'codebook',
          kind,
          label: current?.name ?? old?.name ?? id,
          what: intl.formatMessage(messages.layout),
          ...renamed(old?.name, current?.name),
          affectsData: affected.has(id),
          place: current ? { page: 'codebook' } : null,
        }),
    ),
  ];
};

const resourceChanges = ({ from, to, intl }: Comparison): ProtocolChange[] =>
  differences(from.assetManifest, to.assetManifest).map(
    ({ id, kind, before, after }) =>
      change({
        id: `resource:${id}`,
        area: 'resources',
        kind,
        label: after?.name ?? before?.name ?? id,
        what: intl.formatMessage(messages.resource),
        ...renamed(before?.name, after?.name),
        detail:
          before &&
          after &&
          !isEqual(omit(before, ['name']), omit(after, ['name']))
            ? [intl.formatMessage(messages.settings)]
            : [],
        place: after ? { page: 'resources', resourceId: id } : null,
      }),
  );

const localesById = (locales: readonly string[]) =>
  Object.fromEntries(locales.map((locale) => [locale, locale]));

const languageChanges = ({ from, to, intl }: Comparison): ProtocolChange[] => {
  const place = { page: 'languages' } as const;
  const before = from.localization;
  const after = to.localization;
  const nameOf = (locale: string | undefined) =>
    locale === undefined ? null : getLocaleMetadata(locale, intl.locale).label;
  const languages = differences(
    localesById(before.locales),
    localesById(after.locales),
  ).map(({ id, kind }) =>
    change({
      id: `language:${id}`,
      area: 'languages',
      kind,
      label: nameOf(id) ?? id,
      what: intl.formatMessage(messages.language),
      place,
    }),
  );
  const settings = (['defaultLocale', 'fallbackLocale'] as const).flatMap(
    (key) =>
      before[key] === after[key]
        ? []
        : [
            change({
              id: `setting:${key}`,
              area: 'languages',
              kind: 'edited',
              label: intl.formatMessage(
                key === 'defaultLocale'
                  ? messages.defaultLanguage
                  : messages.fallbackLanguage,
              ),
              what: intl.formatMessage(messages.protocolSetting),
              before: nameOf(before[key]),
              after: nameOf(after[key]),
              place,
            }),
          ],
  );
  const wording = isEqual(from.interfaceText, to.interfaceText)
    ? []
    : [
        change({
          id: 'setting:interfaceText',
          area: 'languages',
          kind: 'edited',
          label: intl.formatMessage(messages.interfaceText),
          what: intl.formatMessage(messages.protocolSetting),
          detail: [intl.formatMessage(messages.settings)],
          place,
        }),
      ];
  return [...languages, ...settings, ...wording];
};

const detailChanges = ({ from, to, intl }: Comparison): ProtocolChange[] => {
  const what = intl.formatMessage(messages.protocolSetting);
  const texts = (['name', 'description'] as const).flatMap((key) =>
    (from[key] ?? '') === (to[key] ?? '')
      ? []
      : [
          change({
            id: `setting:${key}`,
            area: 'details',
            kind: 'edited',
            label: intl.formatMessage(messages[key]),
            what,
            before: from[key] || null,
            after: to[key] || null,
            place: { page: 'details', part: 'name' },
          }),
        ],
  );
  return isEqual(from.experiments ?? {}, to.experiments ?? {})
    ? texts
    : [
        ...texts,
        change({
          id: 'setting:experiments',
          area: 'details',
          kind: 'edited',
          label: intl.formatMessage(messages.experiments),
          what,
          detail: [intl.formatMessage(messages.settings)],
          place: { page: 'details', part: 'experiments' },
        }),
      ];
};

/**
 * What is different in `to`. Everything is matched by id, and a stage that was
 * moved, its skip logic and its other settings are separate changes.
 */
export const compareProtocols = (comparison: Comparison): ProtocolChange[] => [
  ...pathChanges(comparison),
  ...stageChanges(comparison),
  ...codebookChanges(comparison),
  ...resourceChanges(comparison),
  ...languageChanges(comparison),
  ...detailChanges(comparison),
];
