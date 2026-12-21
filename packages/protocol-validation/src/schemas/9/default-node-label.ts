import type { LocaleTag } from '../../localization/localeTag.ts';
import type { Conditions } from './conditions.ts';
import type { Label } from './dynamic-attributes.ts';
import {
  type DynamicValueName,
  dynamicValueNameFor,
} from './dynamic-value-names.ts';
import { rewriteDynamicValueReferences } from './dynamic-values.ts';
import type { Functions } from './functions.ts';
import { heldTranslations, type LocalizedString } from './localized-string.ts';
import type { SuppliedWordingCatalogues } from './supplied-stage-setting.ts';
import {
  type LanguageChange,
  type SuppliedTextIn,
  suppliedNameWordingFor,
  suppliedTextAfterLanguageChange,
} from './supplied-text.ts';

/**
 * The starting Label: the text that every new node type, and every node type
 * that the 8→9 migration creates, is given as its Label, which the researcher
 * then edits as any other dynamic attribute. It is one line of text with
 * inline logic:
 *
 * > If Find attribute (name) has an answer, show it; else if Find attribute
 * > (label) has an answer, show it; otherwise `Node {Node number}`.
 *
 * It names no attribute, so it never needs updating as attributes are
 * created, renamed or deleted. Its wording is Network Canvas's: the
 * interview's message `interview.runtime.defaultNodeLabel`
 * (`DEFAULT_NODE_LABEL_WORDING`), in each language that Network Canvas
 * supplies (`defaultNodeLabelWording`). It is copied into the node type when
 * the type is created (`withDefaultNodeLabel`), and the node type owns it from
 * then on: a later change to Network Canvas's wording does not reach it.
 *
 * Its wording names what it shows by five arguments of its own (`hasName`,
 * `name`, `hasLabel`, `label`, `number`), so that translators read it as
 * any other message. Each is bound to a fixed definition here
 * (`DEFAULT_NODE_LABEL`): two conditions and three uses of functions with
 * fixed ids, which are copied into the node type's own conditions and
 * functions with it. `defaultNodeLabelText` writes the wording with the
 * names of those definitions, as any text of a node type names its own.
 */

const FIND_NAME_FUNCTION = '5ead36f2-d87a-4c92-8a4b-4f3ddd9ba7a9';
const FIND_LABEL_FUNCTION = '1fdce1b9-755c-4e44-8766-5fdab4358d52';
const NODE_NUMBER_FUNCTION = 'c3d1f0a4-6a3e-4b8e-9d52-2f7e8a1b0c6d';
const NAME_CONDITION = '2f8fb62e-c5d3-4d41-9a63-81824f89a0c6';
const LABEL_CONDITION = 'b27f13a1-9d95-439c-b264-496862833946';
const NAME_RULE = 'b0ee20b4-aecc-4ef7-a29b-7d74015764cf';
const LABEL_RULE = '7a177bee-d650-4c2b-a359-0d49c4da18b7';

/**
 * The interview message that words the starting Label, and its English
 * wording, which creators of node types that have no catalogues to hand (the
 * 8→9 migration, which records every protocol in English, and test
 * protocols) copy. The interview's English catalogue holds the same text.
 */
export const DEFAULT_NODE_LABEL_WORDING = {
  id: 'interview.runtime.defaultNodeLabel',
  en: '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Node {number}}}}}',
} as const;

/** The arguments that the wording of the starting Label uses. */
export type DefaultNodeLabelArgument =
  | 'hasName'
  | 'name'
  | 'hasLabel'
  | 'label'
  | 'number';

/** The fixed definitions that the starting Label reads. */
export type DefaultNodeLabelDefinitions = Readonly<{
  conditions: Conditions;
  functions: Functions;
}>;
/**
 * The fixed definitions of the starting Label: the conditions "Find
 * attribute (name) has an answer" and "Find attribute (label) has an
 * answer", the uses of Find attribute that they compare, and Node number;
 * and the name by which a protocol's text names each of the arguments that
 * its wording uses (`argumentNames`).
 */
export const DEFAULT_NODE_LABEL: DefaultNodeLabelDefinitions &
  Readonly<{
    argumentNames: Readonly<Record<DefaultNodeLabelArgument, DynamicValueName>>;
  }> = {
  conditions: {
    [NAME_CONDITION]: {
      about: 'node',
      rules: [
        {
          type: 'function',
          id: NAME_RULE,
          options: { function: FIND_NAME_FUNCTION, operator: 'EXISTS' },
        },
      ],
    },
    [LABEL_CONDITION]: {
      about: 'node',
      rules: [
        {
          type: 'function',
          id: LABEL_RULE,
          options: { function: FIND_LABEL_FUNCTION, operator: 'EXISTS' },
        },
      ],
    },
  },
  functions: {
    [FIND_NAME_FUNCTION]: {
      function: 'findAttribute',
      about: 'node',
      search: { text: 'name' },
    },
    [FIND_LABEL_FUNCTION]: {
      function: 'findAttribute',
      about: 'node',
      search: { text: 'label' },
    },
    [NODE_NUMBER_FUNCTION]: { function: 'nodeNumber', about: 'node' },
  },
  argumentNames: {
    hasName: dynamicValueNameFor({
      kind: 'condition',
      conditionId: NAME_CONDITION,
    }),
    name: dynamicValueNameFor({ kind: 'function', id: FIND_NAME_FUNCTION }),
    hasLabel: dynamicValueNameFor({
      kind: 'condition',
      conditionId: LABEL_CONDITION,
    }),
    label: dynamicValueNameFor({ kind: 'function', id: FIND_LABEL_FUNCTION }),
    number: dynamicValueNameFor({ kind: 'function', id: NODE_NUMBER_FUNCTION }),
  },
};

/** The fixed definitions of the starting Label, newly made each time. */
const defaultDefinitions = (): DefaultNodeLabelDefinitions =>
  structuredClone({
    conditions: DEFAULT_NODE_LABEL.conditions,
    functions: DEFAULT_NODE_LABEL.functions,
  });

const isDefaultNodeLabelArgument = (
  name: string,
): name is DefaultNodeLabelArgument =>
  Object.hasOwn(DEFAULT_NODE_LABEL.argumentNames, name);

/**
 * A wording of the starting Label with its five arguments named as a
 * protocol's text names the definitions that they are bound to
 * (`DEFAULT_NODE_LABEL.argumentNames`): `{hasName, select, true {{name}} …}`
 * becomes `{condition_<id>, select, true {{function_<id>}} …}`. Every other
 * part of the message is kept as it is written. A message that does not
 * parse is returned as it was.
 */
export const defaultNodeLabelText = (message: string): string =>
  rewriteDynamicValueReferences(message, {
    name: (name) =>
      isDefaultNodeLabelArgument(name)
        ? DEFAULT_NODE_LABEL.argumentNames[name]
        : undefined,
  });

/**
 * Network Canvas's wording of the starting Label in each of `locales` that
 * it has wording for, as the interview's catalogues hold it: the language
 * itself, or for a regional variant that has none of its own, the supplied
 * language that it belongs to (`suppliedNameWordingFor`), as British English
 * is given the English wording. A language that Network Canvas does not
 * supply has none: the researcher writes the Label in it.
 */
export const defaultNodeLabelWording = (
  catalogues: SuppliedWordingCatalogues,
  locales: readonly LocaleTag[],
): Readonly<Record<LocaleTag, string>> => {
  const table: Record<LocaleTag, string> = {};
  for (const [language, catalogue] of Object.entries(catalogues)) {
    const message = catalogue[DEFAULT_NODE_LABEL_WORDING.id];
    if (message !== undefined) table[language] = message;
  }
  return Object.fromEntries(
    locales.flatMap((locale) => {
      const message = suppliedNameWordingFor(table, locale);
      return message === undefined ? [] : [[locale, message] as const];
    }),
  );
};

/**
 * The starting Label in English, for a creator of node types that has no
 * catalogues to hand and writes a protocol in English (`locale`, `en` unless
 * given).
 */
export const englishNodeLabelWording = (
  locale: LocaleTag = 'en',
): Readonly<Record<LocaleTag, string>> => ({
  [locale]: DEFAULT_NODE_LABEL_WORDING.en,
});

/**
 * The starting Label (see the top of this module): `wording`, the starting
 * Label's wording in each language (`defaultNodeLabelWording`), written with
 * the names of the fixed definitions (`defaultNodeLabelText`), and those
 * definitions.
 */
export const defaultNodeLabel = (
  wording: Readonly<Record<LocaleTag, string>>,
): Readonly<{ label: LocalizedString }> & DefaultNodeLabelDefinitions => ({
  label: Object.fromEntries(
    Object.entries(wording).map(([locale, message]) => [
      locale,
      defaultNodeLabelText(message),
    ]),
  ),
  ...defaultDefinitions(),
});

/**
 * `definition` with the starting Label (`defaultNodeLabel(wording)`) as its
 * Label, and the fixed definitions that it reads added to its own conditions
 * and functions. What every creator of a node type writes a node type's
 * Label with. `wording` is the English wording unless given
 * (`englishNodeLabelWording`), for creators that have no catalogues to hand
 * and write a protocol in English.
 */
export const withDefaultNodeLabel = <D extends object>(
  definition: D,
  wording: Readonly<Record<LocaleTag, string>> = englishNodeLabelWording(),
): Omit<D, 'label' | 'conditions' | 'functions'> &
  Readonly<{ label: LocalizedString }> &
  DefaultNodeLabelDefinitions => {
  const { label, conditions, functions } = defaultNodeLabel(wording);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a node type being created has its own conditions and functions, where it has any, as `Conditions` and `Functions`.
  const own = definition as Readonly<{
    conditions?: Conditions;
    functions?: Functions;
  }>;
  return {
    ...definition,
    label,
    conditions: { ...own.conditions, ...conditions },
    functions: { ...own.functions, ...functions },
  };
};

/**
 * A node type's label after a change to the protocol's languages, with the
 * conditions and functions that it then reads, or `undefined` where nothing
 * changes. Each language the protocol did not have gains the starting Label
 * as Network Canvas words it there (`catalogues`), where the Label has no
 * translation in it, even where the researcher has reworded the Label in
 * another language; the starting Label in a language whose tag was corrected
 * becomes the starting Label in the corrected language
 * (`suppliedTextAfterLanguageChange`). No translation is overwritten. Where
 * the Label then contains the starting Label in any language, the fixed
 * definitions that it reads are added to the node type's own, keeping any
 * that the node type already has.
 */
export const nodeLabelAfterLanguageChange = (
  definition: NodeLabelOwner,
  catalogues: SuppliedWordingCatalogues,
  change: LanguageChange,
):
  | (Readonly<{ label: LocalizedString }> & DefaultNodeLabelDefinitions)
  | undefined => {
  const supplied: SuppliedTextIn = (locale) => {
    const message = defaultNodeLabelWording(catalogues, [locale])[locale];
    return message === undefined ? undefined : defaultNodeLabelText(message);
  };
  const held = heldTranslations(definition.label);
  const label = suppliedTextAfterLanguageChange(held, supplied, change);
  const own = {
    conditions: definition.conditions ?? {},
    functions: definition.functions ?? {},
  };
  const readsStartingLabel = Object.entries(label).some(
    ([locale, text]) => text === supplied(locale),
  );
  const fixed = readsStartingLabel
    ? defaultDefinitions()
    : { conditions: {}, functions: {} };
  const conditions = { ...fixed.conditions, ...own.conditions };
  const functions = { ...fixed.functions, ...own.functions };
  const unchanged =
    Object.keys(label).length === Object.keys(held).length &&
    Object.entries(label).every(([locale, text]) => held[locale] === text) &&
    Object.keys(conditions).length === Object.keys(own.conditions).length &&
    Object.keys(functions).length === Object.keys(own.functions).length;
  return unchanged ? undefined : { label, conditions, functions };
};

/** What of a node type its Label is read from. */
type NodeLabelOwner = Readonly<{
  label?: Label | undefined;
  conditions?: Conditions | undefined;
  functions?: Functions | undefined;
}>;

/**
 * What labels the nodes of a node type: its Label's text in each language,
 * and the node type's own conditions and functions, which it reads. The one
 * lookup that every reader of a node's Label uses. A node type read
 * leniently, as one that the codebook does not describe, has no text.
 */
export type NodeLabelDefinition = Readonly<{
  text: LocalizedString;
  conditions: Conditions;
  functions: Functions;
}>;

/** The Label of a node type (see `NodeLabelDefinition`). */
export const nodeLabelDefinition = (
  nodeDefinition: NodeLabelOwner,
): NodeLabelDefinition => ({
  text: heldTranslations(nodeDefinition.label),
  conditions: nodeDefinition.conditions ?? {},
  functions: nodeDefinition.functions ?? {},
});
