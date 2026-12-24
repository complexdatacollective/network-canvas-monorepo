import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { optionLabelText } from '@codaco/fresco-ui/OptionLabel';
import {
  dynamicAttributeEntries,
  nodeLabelNameMessages,
} from '@codaco/protocol-builder/codebook/components/DynamicAttributeList';
import {
  getValidationLabel,
  isValidationWithListValue,
  isValidationWithNumberValue,
  isValidationWithPatternValue,
} from '@codaco/protocol-builder/codebook/variableValidation';
import { declaredTranslationText } from '@codaco/protocol-builder/localization/localizedText';
import {
  codebookDefinitionsOf,
  type ColorReference,
  type CurrentProtocol,
  definitionKeysIn,
  dynamicAttributeValueNames,
  getLayoutsOfNodeType,
  LABEL_DEFINITION_KEY,
  type NodeDefinition,
  type NodeShapeReference,
  type Variable,
} from '@codaco/protocol-validation';
import type { RootState } from '~/ducks/store';
import { getDynamicAttributeUses } from '~/selectors/codebook/dynamicAttributes';
import { getEdgeIndex, getNodeIndex } from '~/selectors/indexes';
import { getProtocol } from '~/selectors/protocol';

import type { EntityRef } from './codebookLinks';
import {
  describeDefinition,
  egoName,
  getDefinitionAttributes,
  getEntityProperties,
  type LayoutWithUsage,
  makeGetEntityWithUsage,
  makeGetLayoutsWithUsage,
  type UsageMeta,
} from './helpers';

const messages = defineMessages({
  ruleWithNumber: {
    id: 'architect.codebook.validation.ruleWithNumber',
    defaultMessage: '{rule}: {value, number}',
    description:
      'One validation rule of an attribute on the Codebook page of Architect, with the number that it takes. rule is the name of the rule, for example “Minimum value”; value is the number.',
  },
  ruleWithAttribute: {
    id: 'architect.codebook.validation.ruleWithAttribute',
    defaultMessage: '{rule}: {attribute}',
    description:
      'One validation rule of an attribute on the Codebook page of Architect that compares it with another attribute. rule is the name of the rule, for example “Greater than attribute”; attribute is the name of the other attribute.',
  },
  ruleWithPattern: {
    id: 'architect.codebook.validation.ruleWithPattern',
    defaultMessage: '{rule}: {pattern}',
    description:
      'One validation rule of an attribute on the Codebook page of Architect that an answer must match. rule is the name of the rule; pattern is the regular expression, which is not translated.',
  },
  labelUse: {
    id: 'architect.codebook.usage.shownOnNodes',
    defaultMessage: 'Shown on every node of this type',
    description:
      'Says where the label of a node type is used, in the “Used in” column of the Codebook page of Architect. The label is the dynamic attribute that labels each node of the type during the interview.',
  },
});

export type AttributeRow = Readonly<{
  id: string;
  name: string;
  type: Variable['type'];
  /** What a participant can choose from, as plain strings. */
  options: readonly string[];
  /** Each validation rule, in words. */
  validation: readonly string[];
  inUse: boolean;
  usage: readonly UsageMeta[];
}>;

export type DynamicAttributeRow = Readonly<{
  /** The dynamic attribute's id, or `LABEL_DEFINITION_KEY`. */
  id: string;
  isLabel: boolean;
  name: string;
  description?: string;
  /** The names of the attributes that its value is made from. */
  madeFrom: readonly string[];
  inUse: boolean;
  usage: readonly UsageMeta[];
}>;

/** The participant, or one node type or edge type, with its attributes. */
export type TypeSection = Readonly<{
  kind: 'type';
  key: string;
  subject: EntityRef;
  name: string;
  color?: ColorReference;
  shape?: NodeShapeReference;
  customShapes?: NodeDefinition['customShapes'];
  inUse: boolean;
  usage: readonly UsageMeta[];
  attributes: readonly AttributeRow[];
  dynamicAttributes: readonly DynamicAttributeRow[];
  /** The layouts that nodes of this type have positions in. */
  layouts: readonly Readonly<{ id: string; name: string }>[];
}>;

export type LayoutSection = Readonly<{
  kind: 'layout';
  key: string;
  name: string;
  inUse: boolean;
  layout: LayoutWithUsage;
}>;

export type CodebookSection = TypeSection | LayoutSection;

export const typeSectionKey = ({ entity, type }: EntityRef) =>
  type === undefined ? entity : `${entity}-${type}`;

export const layoutSectionKey = (id: string) => `layout-${id}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const describeRule = (
  rule: string,
  value: unknown,
  variables: Readonly<Record<string, { name: string }>>,
  intl: IntlShape,
): string => {
  const name = getValidationLabel(rule, intl);
  if (isValidationWithNumberValue(rule) && typeof value === 'number') {
    return intl.formatMessage(messages.ruleWithNumber, { rule: name, value });
  }
  if (isValidationWithListValue(rule) && typeof value === 'string') {
    return intl.formatMessage(messages.ruleWithAttribute, {
      rule: name,
      attribute: variables[value]?.name ?? value,
    });
  }
  if (isValidationWithPatternValue(rule) && isRecord(value)) {
    return intl.formatMessage(messages.ruleWithPattern, {
      rule: name,
      pattern: typeof value.regex === 'string' ? value.regex : '',
    });
  }
  return name;
};

const optionLabels = (
  variable: Variable,
  localization: CurrentProtocol['localization'],
): string[] =>
  'options' in variable && Array.isArray(variable.options)
    ? variable.options.map(
        ({ label, value }) =>
          optionLabelText(declaredTranslationText(label, localization)) ||
          String(value),
      )
    : [];

const validationRules = (
  variable: Variable,
  variables: Readonly<Record<string, { name: string }>>,
  intl: IntlShape,
): string[] =>
  Object.entries(
    'validation' in variable && isRecord(variable.validation)
      ? variable.validation
      : {},
  ).flatMap(([rule, value]) =>
    // A rule that is stored as switched off is not one.
    value === false || value === undefined
      ? []
      : [describeRule(rule, value, variables, intl)],
  );

const dynamicAttributeRows = (
  state: RootState,
  subject: EntityRef,
  definition: unknown,
  intl: IntlShape,
): DynamicAttributeRow[] => {
  const uses = getDynamicAttributeUses(state);
  const definitions = codebookDefinitionsOf(definition);
  const entries = dynamicAttributeEntries(definition, intl.locale);
  const names = new Map(entries.map(({ id, name }) => [id, name]));
  const attributesOf = getDefinitionAttributes(state);

  const madeFrom = (key: string): string[] => {
    const shown = definitionKeysIn(
      dynamicAttributeValueNames(definitions[key]),
      {
        self: subject.entity,
        functions: isRecord(definition) ? definition.functions : undefined,
      },
    ).flatMap((shownKey) => names.get(shownKey) ?? []);
    return [
      ...new Set([
        ...(attributesOf.get(`${typeSectionKey(subject)}\u0000${key}`) ?? []),
        ...shown,
      ]),
    ].toSorted((a, b) => a.localeCompare(b, intl.locale));
  };

  return [
    ...(subject.entity === 'node'
      ? [
          {
            id: LABEL_DEFINITION_KEY,
            isLabel: true,
            name: intl.formatMessage(nodeLabelNameMessages.labelName),
            description: intl.formatMessage(
              nodeLabelNameMessages.labelDescription,
            ),
            madeFrom: madeFrom(LABEL_DEFINITION_KEY),
            inUse: true,
            usage: [{ label: intl.formatMessage(messages.labelUse) }],
          },
        ]
      : []),
    ...entries.map(({ id, name, description }): DynamicAttributeRow => {
      const use = uses.get(id);
      const places = use?.places;
      const others = new Set(places?.dynamicAttributes);
      return {
        id,
        isLabel: false,
        name,
        ...(description === undefined ? {} : { description }),
        madeFrom: madeFrom(id),
        inUse: use?.inUse ?? true,
        usage: [
          ...(places?.stages.map(({ id: stageId, label }) => ({
            id: stageId,
            label,
          })) ?? []),
          ...(places?.label
            ? [
                {
                  label: describeDefinition(
                    subject.entity,
                    definition,
                    LABEL_DEFINITION_KEY,
                    intl,
                  ),
                },
              ]
            : []),
          ...entries
            .filter((other) => others.has(other.name))
            .map((other) => ({
              label: describeDefinition(
                subject.entity,
                definition,
                other.id,
                intl,
              ),
            })),
        ],
      };
    }),
  ];
};

/** The stages among `usages`, each once, in the order they are first named. */
export const stagesAmong = (usages: readonly UsageMeta[]): UsageMeta[] => [
  ...new Map(
    usages.flatMap((usage) =>
      usage.id === undefined ? [] : [[usage.id, usage] as const],
    ),
  ).values(),
];

const typeSection = (
  state: RootState,
  protocol: CurrentProtocol,
  subject: EntityRef,
  use: Readonly<{ inUse: boolean; usage: readonly UsageMeta[] }> | undefined,
  intl: IntlShape,
): TypeSection => {
  const properties = getEntityProperties(state, subject, intl);
  const definition = properties?.definition;
  const variables = properties?.variables ?? {};
  const attributes = Object.values(variables)
    .map((variable): AttributeRow => ({
      id: variable.id,
      name: variable.name,
      type: variable.type,
      options: optionLabels(variable, protocol.localization),
      validation: validationRules(variable, variables, intl),
      inUse: variable.inUse,
      usage: variable.usage ?? [],
    }))
    .toSorted((a, b) => a.name.localeCompare(b.name, intl.locale));
  const dynamicAttributes = dynamicAttributeRows(
    state,
    subject,
    definition,
    intl,
  );
  return {
    kind: 'type',
    key: typeSectionKey(subject),
    subject,
    name: properties?.name ?? subject.type ?? egoName(intl),
    ...(properties?.color === undefined ? {} : { color: properties.color }),
    ...(properties?.shape === undefined ? {} : { shape: properties.shape }),
    ...(properties?.customShapes === undefined
      ? {}
      : { customShapes: properties.customShapes }),
    // The participant is part of every protocol, whatever uses it.
    inUse: use?.inUse ?? true,
    usage:
      use?.usage ??
      stagesAmong(
        [...attributes, ...dynamicAttributes].flatMap(({ usage }) => usage),
      ),
    attributes,
    dynamicAttributes,
    layouts:
      subject.entity === 'node'
        ? getLayoutsOfNodeType(protocol, subject.type).map((id) => ({
            id,
            name: protocol.codebook.layouts?.[id]?.name ?? id,
          }))
        : [],
  };
};

const buildCodebookSections = (
  state: RootState,
  protocol: CurrentProtocol,
  intl: IntlShape,
): CodebookSection[] => {
  const nodeUse = makeGetEntityWithUsage(getNodeIndex(state), {}, intl)(state);
  const edgeUse = makeGetEntityWithUsage(getEdgeIndex(state), {}, intl)(state);
  return [
    typeSection(state, protocol, { entity: 'ego' }, undefined, intl),
    ...Object.keys(protocol.codebook.node ?? {}).map((type) =>
      typeSection(
        state,
        protocol,
        { entity: 'node', type },
        nodeUse(undefined, type),
        intl,
      ),
    ),
    ...Object.keys(protocol.codebook.edge ?? {}).map((type) =>
      typeSection(
        state,
        protocol,
        { entity: 'edge', type },
        edgeUse(undefined, type),
        intl,
      ),
    ),
    ...makeGetLayoutsWithUsage(intl)(state).map((layout): LayoutSection => ({
      kind: 'layout',
      key: layoutSectionKey(layout.id),
      name: layout.name,
      inUse: layout.inUse,
      layout,
    })),
  ];
};

const NO_SECTIONS: readonly CodebookSection[] = [];

/**
 * Creates a selector for the Codebook page's sections, in the order that the
 * page lists them: the participant, the node types, the edge types and the
 * layouts. Worked out once for each state of the protocol.
 */
export const makeGetCodebookSections = (intl: IntlShape) => {
  let last:
    | Readonly<{
        protocol: CurrentProtocol;
        sections: readonly CodebookSection[];
      }>
    | undefined;
  return (state: RootState): readonly CodebookSection[] => {
    const protocol = getProtocol(state);
    if (!protocol) return NO_SECTIONS;
    if (last?.protocol !== protocol) {
      last = {
        protocol,
        sections: buildCodebookSections(state, protocol, intl),
      };
    }
    return last.sections;
  };
};

/** What the search box and "Show unused only" ask for. */
export type CodebookFilter = Readonly<{ search: string; unusedOnly: boolean }>;

/**
 * The sections that match the page's filters, each narrowed to its matching
 * attributes.
 *
 * A search matches the name of a type or a layout, the name of an attribute
 * or a dynamic attribute, and the label of an option, ignoring case. A type
 * whose own name matches keeps all of its attributes, so that a search for a
 * type finds the type with its contents. "Show unused only" keeps the
 * attributes, types and layouts that nothing uses, and a type that is used
 * where one of its attributes is not.
 */
export const filterCodebookSections = (
  sections: readonly CodebookSection[],
  { search, unusedOnly }: CodebookFilter,
  locale?: string,
): CodebookSection[] => {
  const term = search.trim().toLocaleLowerCase(locale);
  if (term === '' && !unusedOnly) return [...sections];
  const matches = (value: string) =>
    value.toLocaleLowerCase(locale).includes(term);

  return sections.flatMap((section): CodebookSection[] => {
    const nameMatches = matches(section.name);
    const listedItself = nameMatches && !(unusedOnly && section.inUse);
    if (section.kind === 'layout') return listedItself ? [section] : [];

    const listed = (row: AttributeRow | DynamicAttributeRow) =>
      !(unusedOnly && row.inUse) &&
      (nameMatches ||
        matches(row.name) ||
        ('options' in row && row.options.some(matches)));
    const attributes = section.attributes.filter(listed);
    const dynamicAttributes = section.dynamicAttributes.filter(listed);
    return listedItself || attributes.length + dynamicAttributes.length > 0
      ? [{ ...section, attributes, dynamicAttributes }]
      : [];
  });
};

/** How many of a type's attributes, dynamic ones included, nothing uses. */
export const unusedAttributeCount = ({
  attributes,
  dynamicAttributes,
}: TypeSection): number =>
  [...attributes, ...dynamicAttributes].filter(({ inUse }) => !inUse).length;
