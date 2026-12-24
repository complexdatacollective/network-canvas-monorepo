import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { optionLabelText } from '@codaco/fresco-ui/OptionLabel';
import { dynamicAttributeUsesOf } from '@codaco/protocol-builder-core/derived/dynamicAttributes';
import {
  edgeIndexOf,
  nodeIndexOf,
} from '@codaco/protocol-builder-core/derived/indexes';
import { memoizeByProtocol } from '@codaco/protocol-builder-core/derived/memoizeByProtocol';
import {
  type IsUsedMap,
  variableUsageOf,
} from '@codaco/protocol-builder-core/derived/usage';
import {
  type ColorReference,
  type CurrentProtocol,
  LABEL_DEFINITION_KEY,
  type NodeDefinition,
  type NodeShapeReference,
  type Variable,
} from '@codaco/protocol-validation';

import {
  dynamicAttributeEntries,
  nodeLabelNameMessages,
} from '../codebook/components/DynamicAttributeList.tsx';
import {
  getValidationLabel,
  isValidationWithListValue,
  isValidationWithNumberValue,
  isValidationWithPatternValue,
} from '../codebook/variableValidation.ts';
import type { EntityRef } from '../display/codebookLinks.ts';
import {
  describeDefinition,
  egoName,
  entityPropertiesOf,
  entityWithUsageOf,
  layoutsWithUsageOf,
  type LayoutWithUsage,
  type UsageMeta,
} from '../display/codebookUsage.ts';
import { declaredTranslationText } from '../localization/localizedText.ts';

const messages = defineMessages({
  ruleWithNumber: {
    id: 'protocolBuilder.codebook.validation.ruleWithNumber',
    defaultMessage: '{rule}: {value, number}',
    description:
      'One validation rule of an attribute on the Codebook page, with the number that it takes. rule is the name of the rule, for example “Minimum value”; value is the number.',
  },
  ruleWithAttribute: {
    id: 'protocolBuilder.codebook.validation.ruleWithAttribute',
    defaultMessage: '{rule}: {attribute}',
    description:
      'One validation rule of an attribute on the Codebook page that compares it with another attribute. rule is the name of the rule, for example “Greater than attribute”; attribute is the name of the other attribute.',
  },
  ruleWithPattern: {
    id: 'protocolBuilder.codebook.validation.ruleWithPattern',
    defaultMessage: '{rule}: {pattern}',
    description:
      'One validation rule of an attribute on the Codebook page that an answer must match. rule is the name of the rule; pattern is the regular expression, which is not translated.',
  },
  layouts: {
    id: 'protocolBuilder.codebook.layouts.heading',
    defaultMessage: 'Layouts',
    description:
      'Name of the section of the Codebook page that lists all of the layouts of the protocol, in the table and in the list of sections beside it. A layout is a named set of node positions that participants create on a Sociogram or a Network Composer. Read by the researcher who designs the protocol.',
  },
  labelUse: {
    id: 'protocolBuilder.codebook.usage.shownOnNodes',
    defaultMessage: 'Shown on every node of this type',
    description:
      'Says where the label of a node type is used, in the “Used in” column of the Codebook page. The label is the dynamic attribute that labels each node of the type during the interview.',
  },
});

export type AttributeRow = Readonly<{
  id: string;
  name: string;
  type: Variable['type'];
  /** What a participant can choose from, as plain strings. */
  options: readonly string[];
  /** The options that a search found, where it found nothing else in the row. */
  matchedOptions?: readonly string[];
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
}>;

/** All of the layouts, each with what uses it. */
export type LayoutsSection = Readonly<{
  kind: 'layouts';
  key: string;
  name: string;
  layouts: readonly LayoutWithUsage[];
}>;

export type CodebookSection = TypeSection | LayoutsSection;

export const typeSectionKey = ({ entity, type }: EntityRef) =>
  type === undefined ? entity : `${entity}-${type}`;

export const LAYOUTS_KEY = 'layouts';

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
  protocol: CurrentProtocol,
  subject: EntityRef,
  definition: unknown,
  intl: IntlShape,
): DynamicAttributeRow[] => {
  const uses = dynamicAttributeUsesOf(protocol);
  const entries = dynamicAttributeEntries(definition, intl.locale);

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

/** The stages among `usages`, and then the other places, each once. */
const placesAmong = (usages: readonly UsageMeta[]): UsageMeta[] => [
  ...stagesAmong(usages),
  ...[
    ...new Set(
      usages.flatMap(({ id, label }) => (id === undefined ? label : [])),
    ),
  ].map((label) => ({ label })),
];

const typeSection = (
  protocol: CurrentProtocol,
  isUsed: IsUsedMap,
  subject: EntityRef,
  use: Readonly<{ inUse: boolean; usage: readonly UsageMeta[] }> | undefined,
  intl: IntlShape,
): TypeSection => {
  const properties = entityPropertiesOf(protocol, subject, intl, isUsed);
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
    protocol,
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
      placesAmong(
        [...attributes, ...dynamicAttributes].flatMap(({ usage }) => usage),
      ),
    attributes,
    dynamicAttributes,
  };
};

const buildCodebookSections = (
  protocol: CurrentProtocol,
  intl: IntlShape,
): CodebookSection[] => {
  const isUsed = variableUsageOf(protocol);
  const nodeIndex = nodeIndexOf(protocol);
  const edgeIndex = edgeIndexOf(protocol);
  const layouts = layoutsWithUsageOf(protocol, intl).toSorted((a, b) =>
    a.name.localeCompare(b.name, intl.locale),
  );
  return [
    typeSection(protocol, isUsed, { entity: 'ego' }, undefined, intl),
    ...Object.keys(protocol.codebook.node ?? {}).map((type) =>
      typeSection(
        protocol,
        isUsed,
        { entity: 'node', type },
        entityWithUsageOf(protocol, nodeIndex, type, intl),
        intl,
      ),
    ),
    ...Object.keys(protocol.codebook.edge ?? {}).map((type) =>
      typeSection(
        protocol,
        isUsed,
        { entity: 'edge', type },
        entityWithUsageOf(protocol, edgeIndex, type, intl),
        intl,
      ),
    ),
    {
      kind: 'layouts',
      key: LAYOUTS_KEY,
      name: intl.formatMessage(messages.layouts),
      layouts,
    },
  ];
};

/**
 * Creates a function that gives the Codebook page's sections, in the order that
 * the page lists them: the participant, the node types, the edge types and the
 * layouts. Worked out once for each state of the protocol.
 */
export const makeCodebookSectionsOf = (intl: IntlShape) =>
  memoizeByProtocol((protocol): readonly CodebookSection[] =>
    buildCodebookSections(protocol, intl),
  );

/** What the search box and "Show unused only" ask for. */
export type CodebookFilter = Readonly<{ search: string; unusedOnly: boolean }>;

/**
 * The sections that match the page's filters, each narrowed to its matching
 * attributes.
 *
 * A search matches the name of a type or a layout, the name of an attribute
 * or a dynamic attribute, and the label of an option, ignoring case. A type
 * whose own name matches keeps all of its attributes, so that a search for a
 * type finds the type with its contents, and so does the section of layouts. "Show unused only" keeps the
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
    const listed = (row: Readonly<{ name: string; inUse: boolean }>) =>
      !(unusedOnly && row.inUse) && (nameMatches || matches(row.name));
    if (section.kind === 'layouts') {
      const layouts = section.layouts.filter(listed);
      return layouts.length > 0 || (nameMatches && !unusedOnly)
        ? [{ ...section, layouts }]
        : [];
    }

    const listedItself = nameMatches && !(unusedOnly && section.inUse);
    const attributes = section.attributes.flatMap((row): AttributeRow[] => {
      if (listed(row)) return [row];
      const matchedOptions = row.options.filter(matches);
      return matchedOptions.length === 0 || (unusedOnly && row.inUse)
        ? []
        : [{ ...row, matchedOptions }];
    });
    const dynamicAttributes = section.dynamicAttributes.filter(listed);
    return listedItself || attributes.length + dynamicAttributes.length > 0
      ? [{ ...section, attributes, dynamicAttributes }]
      : [];
  });
};

/** What is listed in a section: attributes, dynamic ones included, or layouts. */
export const sectionRows = (
  section: CodebookSection,
): readonly Readonly<{ id: string; name: string; inUse: boolean }>[] =>
  section.kind === 'layouts'
    ? section.layouts
    : [...section.dynamicAttributes, ...section.attributes];

/** How many of the rows of a section nothing uses. */
export const unusedRowCount = (section: CodebookSection): number =>
  sectionRows(section).filter(({ inUse }) => !inUse).length;
