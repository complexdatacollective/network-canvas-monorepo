import type {
  LocaleTag,
  LocalizationDeclaration,
} from '../../localization/localeTag.ts';
import { resolveLocalizedString } from '../../localization/resolveLocalizedString.ts';
import type { Conditions } from './conditions.ts';
import { DEFAULT_LABEL, type Label } from './dynamic-attributes.ts';
import {
  type DynamicValueName,
  dynamicValueNameFor,
} from './dynamic-value-names.ts';
import { rewriteDynamicValueReferences } from './dynamic-values.ts';
import type { Functions } from './functions.ts';
import { heldTranslations, type LocalizedString } from './localized-string.ts';
import { suppliedWordingFrom } from './protocol-wording.ts';
import type { SuppliedWordingCatalogues } from './supplied-stage-setting.ts';

export { isDefaultNodeLabel } from './dynamic-attributes.ts';

/**
 * The default Label: how a node type that uses it (`label: 'default'`, see
 * `isDefaultNodeLabel`) labels each of its nodes. It is one line of text with
 * inline logic:
 *
 * > If Find attribute (name) has an answer, show it; else if Find attribute
 * > (label) has an answer, show it; otherwise `Node {Node number}`.
 *
 * It names no attribute, so it never needs updating as attributes are
 * created, renamed or deleted. Its text is Network Canvas's wording: the
 * interface text `defaultNodeLabel` (in the `messages` group), worded by the
 * interview's message `interview.runtime.defaultNodeLabel`, which a protocol
 * stores only where its author rewords it (`interfaceText.messages`), and
 * must word in its default language where Network Canvas supplies no wording
 * there. Nothing of it is stored on a node type.
 *
 * Its wording names what it shows by five arguments of its own (`hasName`,
 * `name`, `hasLabel`, `label`, `number`), so that translators read it as
 * any other message. Each is bound to a fixed definition here
 * (`DEFAULT_NODE_LABEL`): two conditions and three uses of functions with
 * fixed ids, which every node type that uses the default Label reads.
 * `defaultNodeLabelText` writes the wording with the names of those
 * definitions, as any text of a node type names its own, so that the
 * default is read as any other Label is.
 */

const FIND_NAME_FUNCTION = '5ead36f2-d87a-4c92-8a4b-4f3ddd9ba7a9';
const FIND_LABEL_FUNCTION = '1fdce1b9-755c-4e44-8766-5fdab4358d52';
const NODE_NUMBER_FUNCTION = 'c3d1f0a4-6a3e-4b8e-9d52-2f7e8a1b0c6d';
const NAME_CONDITION = '2f8fb62e-c5d3-4d41-9a63-81824f89a0c6';
const LABEL_CONDITION = 'b27f13a1-9d95-439c-b264-496862833946';
const NAME_RULE = 'b0ee20b4-aecc-4ef7-a29b-7d74015764cf';
const LABEL_RULE = '7a177bee-d650-4c2b-a359-0d49c4da18b7';

/** The interface text that words the default Label, and its group. */
export const DEFAULT_NODE_LABEL_INTERFACE_TEXT = {
  group: 'messages',
  key: 'defaultNodeLabel',
} as const;

/** The arguments that the wording of the default Label uses. */
export type DefaultNodeLabelArgument =
  | 'hasName'
  | 'name'
  | 'hasLabel'
  | 'label'
  | 'number';

/** The fixed definitions that the default Label reads. */
export type DefaultNodeLabelDefinitions = Readonly<{
  conditions: Conditions;
  functions: Functions;
}>;

/**
 * The fixed definitions of the default Label: the conditions "Find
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

/** The fixed definitions of the default Label, newly made each time. */
const defaultDefinitions = (): DefaultNodeLabelDefinitions =>
  structuredClone({
    conditions: DEFAULT_NODE_LABEL.conditions,
    functions: DEFAULT_NODE_LABEL.functions,
  });

/**
 * `definition` with the default Label (`label: 'default'`). Nothing else is
 * changed: the conditions and functions that its own Label read stay until
 * a save leaves out those that nothing uses (`withoutUnusedTextDefinitions`).
 * What every creator of a node type, and the 8→9 migration, writes a node
 * type's Label with.
 */
export const withDefaultNodeLabel = <D extends object>(
  definition: D,
): Omit<D, 'label'> & Readonly<{ label: typeof DEFAULT_LABEL }> => ({
  ...definition,
  label: DEFAULT_LABEL,
});

/**
 * The value names that the default Label reads: the names of its fixed
 * definitions (`DEFAULT_NODE_LABEL`). What a plan of what a node's Label
 * reads, or a check of what is used, counts for a node type that uses it.
 */
export const defaultNodeLabelValueNames = (): readonly DynamicValueName[] =>
  Object.values(DEFAULT_NODE_LABEL.argumentNames);

const isDefaultNodeLabelArgument = (
  name: string,
): name is DefaultNodeLabelArgument =>
  Object.hasOwn(DEFAULT_NODE_LABEL.argumentNames, name);

/**
 * A wording of the default Label (Network Canvas's, or a protocol's
 * rewording) with its five arguments named as a protocol's text names the
 * definitions that they are bound to (`DEFAULT_NODE_LABEL.argumentNames`):
 * `{hasName, select, true {{name}} …}` becomes
 * `{condition_<id>, select, true {{function_<id>}} …}`. Every other part of
 * the message is kept as it is written. A message that does not parse is
 * returned as it was.
 */
export const defaultNodeLabelText = (message: string): string =>
  rewriteDynamicValueReferences(message, {
    name: (name) =>
      isDefaultNodeLabelArgument(name)
        ? DEFAULT_NODE_LABEL.argumentNames[name]
        : undefined,
  });

const wordingSources = new WeakMap<
  SuppliedWordingCatalogues,
  ReturnType<typeof suppliedWordingFrom>
>();

const wordingFrom = (catalogues: SuppliedWordingCatalogues) => {
  let source = wordingSources.get(catalogues);
  if (source === undefined) {
    source = suppliedWordingFrom(catalogues);
    wordingSources.set(catalogues, source);
  }
  return source;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The protocol's own rewording of the default Label, read leniently. */
const rewordingIn = (interfaceText: unknown): LocalizedString => {
  const { group, key } = DEFAULT_NODE_LABEL_INTERFACE_TEXT;
  const entries = isRecord(interfaceText) ? interfaceText[group] : undefined;
  return heldTranslations(isRecord(entries) ? entries[key] : undefined);
};

/**
 * The wording of the default Label that a participant reading `locale` is
 * shown, written with the names of its fixed definitions
 * (`defaultNodeLabelText`), and the language that it is in: the protocol's
 * own rewording (`interfaceText.messages.defaultNodeLabel`), else Network
 * Canvas's wording (`suppliedWording`, the interview's catalogues), falling
 * back as any text of the protocol does; else Network Canvas's wording in
 * the protocol's fallback language. Undefined where there is none, as there
 * is with no catalogues to hand and no rewording.
 */
export const defaultNodeLabelMessage = ({
  interfaceText,
  localization,
  suppliedWording,
  locale,
}: Readonly<{
  interfaceText: unknown;
  localization: LocalizationDeclaration;
  suppliedWording: SuppliedWordingCatalogues | undefined;
  locale: LocaleTag;
}>): Readonly<{ message: string; locale: LocaleTag }> | undefined => {
  const { group, key } = DEFAULT_NODE_LABEL_INTERFACE_TEXT;
  const shown =
    suppliedWording === undefined
      ? rewordingIn(interfaceText)
      : (wordingFrom(suppliedWording).interfaceTextShown(
          interfaceText,
          group,
          key,
          localization,
        ) ?? rewordingIn(interfaceText));
  if (localization.locales.some((tag) => Object.hasOwn(shown, tag))) {
    const resolved = resolveLocalizedString(shown, localization, [locale]);
    return {
      message: defaultNodeLabelText(resolved.text),
      locale: resolved.locale,
    };
  }
  const { fallbackLocale } = localization;
  if (suppliedWording === undefined || fallbackLocale === undefined) {
    return undefined;
  }
  const supplied = wordingFrom(suppliedWording).interfaceTextShown(
    undefined,
    group,
    key,
    { defaultLocale: fallbackLocale, locales: [fallbackLocale] },
  )?.[fallbackLocale];
  return supplied === undefined
    ? undefined
    : { message: defaultNodeLabelText(supplied), locale: fallbackLocale };
};

/** What of a node type its Label is read from. */
type NodeLabelOwner = Readonly<{
  label?: Label | undefined;
  conditions?: Conditions | undefined;
  functions?: Functions | undefined;
}>;

/**
 * What labels the nodes of a node type: the one lookup that every reader of
 * a node's Label uses.
 * - `default`: the default Label, with the fixed definitions that it reads
 *   (`DEFAULT_NODE_LABEL`); its text is `defaultNodeLabelMessage`'s.
 * - `custom`: the researcher's own Label, its text in each language, and
 *   the node type's own conditions and functions, which it reads.
 */
export type NodeLabelDefinition =
  | (Readonly<{ kind: 'default' }> & DefaultNodeLabelDefinitions)
  | Readonly<{
      kind: 'custom';
      text: LocalizedString;
      conditions: Conditions;
      functions: Functions;
    }>;

/** The Label of a node type (see `NodeLabelDefinition`). */
export const nodeLabelDefinition = (
  nodeDefinition: NodeLabelOwner,
): NodeLabelDefinition => {
  const { label } = nodeDefinition;
  if (label === undefined || label === DEFAULT_LABEL) {
    return { kind: 'default', ...defaultDefinitions() };
  }
  return {
    kind: 'custom',
    text: label,
    conditions: nodeDefinition.conditions ?? {},
    functions: nodeDefinition.functions ?? {},
  };
};

/**
 * A node type's own Label made from the default Label, for a researcher who
 * starts editing it: `messagesByLocale`, the default's wording in each
 * language that has some (as `defaultNodeLabelMessage` gives it, or Network
 * Canvas's own), written with the names of the fixed definitions
 * (`defaultNodeLabelText`), and those definitions, to be added to the node
 * type's own conditions and functions. The wording copied is the wording
 * now: a later change to Network Canvas's wording, or to the protocol's
 * rewording of it, does not reach the copy.
 */
export const customNodeLabelFromDefault = (
  messagesByLocale: Readonly<Record<LocaleTag, string>>,
): Readonly<{ label: LocalizedString }> & DefaultNodeLabelDefinitions => ({
  label: Object.fromEntries(
    Object.entries(messagesByLocale).map(([locale, message]) => [
      locale,
      defaultNodeLabelText(message),
    ]),
  ),
  ...defaultDefinitions(),
});
