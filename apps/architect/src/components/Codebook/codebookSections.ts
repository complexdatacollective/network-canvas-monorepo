import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { optionLabelText } from '@codaco/fresco-ui/OptionLabel';
import { codebookOwnerOf } from '@codaco/protocol-builder/codebook/codebookOwners';
import {
  dynamicAttributeEntries,
  nodeLabelNameMessages,
} from '@codaco/protocol-builder/codebook/components/DynamicAttributeList';
import { definitionSummary } from '@codaco/protocol-builder/codebook/dynamicAttributes/describeDefinition';
import {
  getValidationLabel,
  isValidationWithListValue,
  isValidationWithNumberValue,
  isValidationWithPatternValue,
} from '@codaco/protocol-builder/codebook/variableValidation';
import { declaredTranslationText } from '@codaco/protocol-builder/localization/localizedText';
import {
  type ColorReference,
  type CodebookDynamicAttribute,
  type CurrentProtocol,
  type DynamicAttributeType,
  type NodeDefinition,
  type NodeShapeReference,
  type Variable,
} from '@codaco/protocol-validation';
import { readOwnProperty } from '@codaco/shared-consts';
import type { RootState } from '~/ducks/store';
import { getDynamicAttributeUses } from '~/selectors/codebook/dynamicAttributes';
import { getEdgeIndex, getNodeIndex } from '~/selectors/indexes';
import { getProtocol } from '~/selectors/protocol';

import type { EntityRef, OwnerRef } from './codebookLinks';
import {
  describeDynamicAttributeUses,
  egoName,
  getEntityProperties,
  interviewName,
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
  layouts: {
    id: 'architect.codebook.layouts.heading',
    defaultMessage: 'Layouts',
    description:
      'Name of the section of the Codebook page of Architect that lists all of the layouts of the protocol, in the table and in the list of sections beside it. A layout is a named set of node positions that participants create on a Sociogram or a Network Composer. Read by the researcher who designs the protocol.',
  },
  labelUse: {
    id: 'architect.codebook.usage.shownOnNodes',
    defaultMessage: 'Shown on every node of this type',
    description:
      'Says where the label of a node type is used, in the “Used in” column of the Codebook page of Architect. The label is the text shown on each node of the type during the interview.',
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
  id: string;
  name: string;
  type: DynamicAttributeType;
  description?: string;
  /** The options of one of type Categorical, as plain strings. */
  options: readonly string[];
  /** The options that a search found, where it found nothing else in the row. */
  matchedOptions?: readonly string[];
  /** What its value is, in words, where that can be said. */
  value?: string;
  inUse: boolean;
  usage: readonly UsageMeta[];
}>;

/** The Label of a node type, which is not one of its attributes. */
export type LabelRow = Readonly<{
  name: string;
  description: string;
  usage: readonly UsageMeta[];
}>;

/**
 * The participant, or one node type or edge type, with its attributes; or the
 * interview, which has only dynamic attributes.
 */
export type TypeSection = Readonly<{
  kind: 'type';
  key: string;
  subject: OwnerRef;
  name: string;
  color?: ColorReference;
  shape?: NodeShapeReference;
  customShapes?: NodeDefinition['customShapes'];
  inUse: boolean;
  usage: readonly UsageMeta[];
  /** Only a node type has one. */
  label?: LabelRow;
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

export const typeSectionKey = ({ entity, type }: OwnerRef) =>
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
  variable: Variable | CodebookDynamicAttribute,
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

const labelRow = (intl: IntlShape): LabelRow => ({
  name: intl.formatMessage(nodeLabelNameMessages.labelName),
  description: intl.formatMessage(nodeLabelNameMessages.labelDescription),
  usage: [{ label: intl.formatMessage(messages.labelUse) }],
});

const dynamicAttributeRows = (
  state: RootState,
  { codebook, localization }: CurrentProtocol,
  owner: OwnerRef,
  intl: IntlShape,
): DynamicAttributeRow[] => {
  const uses = getDynamicAttributeUses(state);
  const stored = codebookOwnerOf(codebook, owner);
  return dynamicAttributeEntries(stored, intl.locale).flatMap(
    (entry): DynamicAttributeRow[] => {
      const definition = readOwnProperty(stored?.dynamicAttributes, entry.id);
      if (definition === undefined) return [];
      const value = definitionSummary(intl, definition, {
        codebook,
        owner,
        localization,
      });
      const places = uses.get(entry.id) ?? [];
      return [
        {
          ...entry,
          options: optionLabels(definition, localization),
          ...(value === undefined ? {} : { value }),
          inUse: places.length > 0,
          usage: describeDynamicAttributeUses(places, codebook, intl),
        },
      ];
    },
  );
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
  state: RootState,
  protocol: CurrentProtocol,
  subject: EntityRef,
  use: Readonly<{ inUse: boolean; usage: readonly UsageMeta[] }> | undefined,
  intl: IntlShape,
): TypeSection => {
  const properties = getEntityProperties(state, subject, intl);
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
    protocol,
    subject,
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
    ...(subject.entity === 'node' ? { label: labelRow(intl) } : {}),
    attributes,
    dynamicAttributes,
  };
};

const INTERVIEW: OwnerRef = { entity: 'interview' };

/** The interview, which every protocol has, whether or not it has any. */
const interviewSection = (
  state: RootState,
  protocol: CurrentProtocol,
  intl: IntlShape,
): TypeSection => {
  const dynamicAttributes = dynamicAttributeRows(
    state,
    protocol,
    INTERVIEW,
    intl,
  );
  return {
    kind: 'type',
    key: typeSectionKey(INTERVIEW),
    subject: INTERVIEW,
    name: interviewName(intl),
    inUse: true,
    usage: placesAmong(dynamicAttributes.flatMap(({ usage }) => usage)),
    attributes: [],
    dynamicAttributes,
  };
};

const buildCodebookSections = (
  state: RootState,
  protocol: CurrentProtocol,
  intl: IntlShape,
): CodebookSection[] => {
  const nodeUse = makeGetEntityWithUsage(getNodeIndex(state), {}, intl)(state);
  const edgeUse = makeGetEntityWithUsage(getEdgeIndex(state), {}, intl)(state);
  const layouts = makeGetLayoutsWithUsage(intl)(state).toSorted((a, b) =>
    a.name.localeCompare(b.name, intl.locale),
  );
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
    interviewSection(state, protocol, intl),
    {
      kind: 'layouts',
      key: LAYOUTS_KEY,
      name: intl.formatMessage(messages.layouts),
      layouts,
    },
  ];
};

const NO_SECTIONS: readonly CodebookSection[] = [];

/**
 * Creates a selector for the Codebook page's sections, in the order that the
 * page lists them: the participant, the node types, the edge types, the
 * interview and the layouts. Worked out once for each state of the protocol.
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
 * type finds the type with its contents, and so does the section of layouts.
 * "Show unused only" keeps the attributes, types and layouts that nothing
 * uses, and a type that is used where one of its attributes is not. The Label
 * of a node type is always used.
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
    const listedRow = <T extends AttributeRow | DynamicAttributeRow>(
      row: T,
    ): T[] => {
      if (listed(row)) return [row];
      const matchedOptions = row.options.filter(matches);
      return matchedOptions.length === 0 || (unusedOnly && row.inUse)
        ? []
        : [{ ...row, matchedOptions }];
    };
    const attributes = section.attributes.flatMap(listedRow);
    const dynamicAttributes = section.dynamicAttributes.flatMap(listedRow);
    const { label, ...rest } = section;
    const labelListed =
      label !== undefined && listed({ name: label.name, inUse: true });
    return listedItself ||
      labelListed ||
      attributes.length + dynamicAttributes.length > 0
      ? [
          {
            ...rest,
            ...(labelListed ? { label } : {}),
            attributes,
            dynamicAttributes,
          },
        ]
      : [];
  });
};

/** What is listed in a section: attributes, dynamic ones included, or layouts. */
export const sectionRows = (
  section: CodebookSection,
): readonly Readonly<{ id: string; name: string; inUse: boolean }>[] =>
  section.kind === 'layouts'
    ? section.layouts
    : [...section.attributes, ...section.dynamicAttributes];

/** How many of the rows of a section nothing uses. */
export const unusedRowCount = (section: CodebookSection): number =>
  sectionRows(section).filter(({ inUse }) => !inUse).length;
