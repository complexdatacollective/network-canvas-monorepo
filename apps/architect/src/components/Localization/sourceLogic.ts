import {
  type ContentLogic,
  type ContentNode,
  type ContentNodes,
  emptiedSelectVersions,
  FALSE_CASE,
  isBlankMarkdown,
  isBlankText,
  type LocaleTag,
  logicVersions,
  type MessageNode,
  type MessageSwitch,
  type MessageVersion,
  messageStructure,
  pluralCategoriesOf,
  printContentDocument,
  printMessageStructure,
  type ProtocolLocalizationWarning,
  readContentDocument,
  TRUE_CASE,
} from '@codaco/protocol-validation';
import { boundedCache } from '@codaco/shared-consts';

/**
 * A translation and the logic of the text that it translates (its source:
 * the text in the protocol's default language).
 *
 * The rules of logic are shared by every language, and each language's text
 * has its own logic built on them. A translation starts from the source's
 * logic: the same rules and versions, each version empty and waiting for its
 * translation (`startingTranslation`). When the source's logic gains a
 * version, the translation lacks it (validation's `missing-version`), and
 * the version is shown empty in the translation's logic
 * (`withMissingVersions`) until it is translated. A translation needs
 * translating while it lacks a version, or leaves one empty that the source
 * has words in (`hasUntranslatedVersion`).
 */

/** A version that the translation's logic lacks, as validation names it. */
export type MissingVersion = Extract<
  ProtocolLocalizationWarning,
  { code: 'missing-version' }
>['versions'][number];

const OTHER = 'other';
const YES_NO_KEYS: readonly string[] = [TRUE_CASE, FALSE_CASE];

const nodesOf = (message: string): readonly MessageNode[] | undefined => {
  const structure = messageStructure(message);
  return 'nodes' in structure ? structure.nodes : undefined;
};

const isSwitch = (node: MessageNode): node is MessageSwitch =>
  node.kind === 'switch';

/** Whether nodes show something of their own: words or a value. */
const hasOwnWords = (nodes: readonly MessageNode[]) =>
  nodes.some((node) =>
    node.kind === 'text'
      ? !isBlankMarkdown(node.text)
      : node.kind === 'argument' || node.kind === 'count',
  );

/** Whether nodes show something, in any version of any logic inside them. */
const hasWords = (nodes: readonly MessageNode[]): boolean =>
  hasOwnWords(nodes) ||
  nodes.some(
    (node) =>
      node.kind === 'switch' &&
      node.versions.some((version) => hasWords(version.nodes)),
  );

/** Every switch in `nodes`, outer switches before the switches inside them. */
const switchesIn = (nodes: readonly MessageNode[]): MessageSwitch[] =>
  nodes.flatMap((node) =>
    isSwitch(node)
      ? [node, ...node.versions.flatMap((version) => switchesIn(version.nodes))]
      : [],
  );

/** Whether a message contains logic, at any depth. */
const containsLogic = (nodes: readonly MessageNode[]) => nodes.some(isSwitch);

/**
 * The keys of a plural's versions in `locale`: the exact numbers that the
 * source gives (`=0`), then each plural category of the language, `other`
 * last. A plural always has `other`, even in a language such as Polish whose
 * `other` only fractions reach, so it is added where the language's
 * categories leave it out.
 */
const pluralKeys = (node: MessageSwitch, locale: LocaleTag): string[] => [
  ...node.versions.map(({ key }) => key).filter((key) => key.startsWith('=')),
  ...pluralCategoriesOf(locale).filter((category) => category !== OTHER),
  OTHER,
];

/**
 * A switch with every word taken out: its versions contain only the logic
 * inside them, and a plural has a version for each plural category of
 * `locale`.
 */
const outlineSwitch = (
  node: MessageSwitch,
  locale: LocaleTag,
): MessageSwitch => {
  const outlineOf = (version: MessageVersion | undefined): MessageNode[] =>
    (version?.nodes ?? [])
      .filter(isSwitch)
      .map((inner) => outlineSwitch(inner, locale));
  const versionAt = (key: string) =>
    node.versions.find((version) => version.key === key);
  const versions: MessageVersion[] =
    node.type === 'plural'
      ? pluralKeys(node, locale).map((key) => ({
          key,
          nodes: outlineOf(versionAt(key) ?? versionAt(OTHER)),
        }))
      : node.versions.map((version) => ({
          key: version.key,
          nodes: outlineOf(version),
        }));
  return { ...node, versions };
};

const outlineContent = (
  nodes: ContentNodes,
  locale: LocaleTag,
): ContentNode[] =>
  nodes.flatMap((node): ContentNode[] => {
    switch (node.kind) {
      case 'field':
        return [node];
      case 'logic':
        return [{ kind: 'logic', logic: outlineLogic(node.logic, locale) }];
      case 'markdown':
      default:
        return [];
    }
  });

/** A conditional section with every word taken out (see `outlineSwitch`). */
const outlineLogic = (logic: ContentLogic, locale: LocaleTag): ContentLogic => {
  const outline = (nodes: ContentNodes) => outlineContent(nodes, locale);
  switch (logic.kind) {
    case 'conditions':
      return {
        ...logic,
        versions: logic.versions.map((version) => ({
          ...version,
          content: outline(version.content),
        })),
        otherwise: outline(logic.otherwise),
      };
    case 'answers':
      return {
        ...logic,
        ...(logic.missing === undefined
          ? {}
          : { missing: outline(logic.missing) }),
        versions: logic.versions.map((version) => ({
          ...version,
          content: outline(version.content),
        })),
        other: outline(logic.other),
      };
    case 'number':
    default: {
      const { counted } = logic;
      return {
        ...logic,
        ...(logic.missing === undefined
          ? {}
          : { missing: outline(logic.missing) }),
        counted: {
          versions: pluralCategoriesOf(locale)
            .filter((category) => category !== OTHER)
            .map((category) => ({
              category,
              content: outline(
                counted.versions.find(
                  (version) => version.category === category,
                )?.content ?? counted.other,
              ),
            })),
          other: outline(counted.other),
        },
      };
    }
  }
};

const hasConditionalSection = (nodes: ContentNodes): boolean =>
  nodes.some((node) => node.kind === 'logic');

/**
 * The translation into `locale` that the source text `source` starts from:
 * the source's logic, with the same rules and versions, each version empty
 * and waiting for its translation, and a number's versions for the plural
 * categories of `locale`. Words outside the logic are left out. Undefined
 * when the source contains no logic.
 *
 * In text of several lines (`multiLine`), the logic is the source's conditional
 * sections, and a form's fields stay where the source places them. A switch
 * inside a paragraph of such text is left out, as on its own it would read as
 * a conditional section.
 */
export const startingTranslation = (
  source: string,
  locale: LocaleTag,
  multiLine: boolean,
): string | undefined => {
  if (multiLine) {
    const reading = readContentDocument(source);
    if (reading.problems.length > 0) return undefined;
    const outline = outlineContent(reading.nodes, locale);
    return hasConditionalSection(outline)
      ? printContentDocument(outline)
      : undefined;
  }
  const nodes = nodesOf(source);
  if (nodes === undefined || !containsLogic(nodes)) return undefined;
  return printMessageStructure(
    nodes.filter(isSwitch).map((node) => outlineSwitch(node, locale)),
  );
};

/**
 * Whether content shows words: a run of markdown with words in it, at any
 * depth of its conditional text, or a conditional section with such content in any
 * version. A form's fields are not words.
 */
const contentHasWords = (nodes: ContentNodes): boolean =>
  nodes.some((node) => {
    switch (node.kind) {
      case 'markdown':
        return hasWords(node.nodes);
      case 'logic':
        return logicVersions(node.logic).some(({ content }) =>
          contentHasWords(content),
        );
      case 'field':
      default:
        return false;
    }
  });

/** Whether content contains logic: a conditional section, or conditional text. */
const contentHasLogic = (nodes: ContentNodes): boolean =>
  nodes.some(
    (node) =>
      node.kind === 'logic' ||
      (node.kind === 'markdown' && containsLogic(node.nodes)),
  );

/**
 * Whether `message` is logic with nothing written in it: a translation that
 * started from its source's logic (`startingTranslation`) and was given no
 * words, which is no translation at all. In text of several lines
 * (`multiLine`), a form's fields are not words, so a form's starting
 * translation, which keeps them, counts as unwritten too.
 */
export const isUnwrittenLogic = (
  message: string,
  multiLine: boolean,
): boolean => {
  if (!message.includes('{')) return false;
  if (multiLine) {
    const reading = readContentDocument(message);
    return (
      reading.problems.length === 0 &&
      contentHasLogic(reading.nodes) &&
      !contentHasWords(reading.nodes)
    );
  }
  const nodes = nodesOf(message);
  return nodes !== undefined && containsLogic(nodes) && !hasWords(nodes);
};

/** Whether `message` is one piece of logic, with nothing around it. */
export const isWholeLogic = (message: string): boolean => {
  const nodes = nodesOf(message)?.filter(
    (node) => !(node.kind === 'text' && isBlankText(node.text)),
  );
  return nodes?.length === 1 && nodes[0]?.kind === 'switch';
};

// ---------------------------------------------------------------------------
// Versions that a translation lacks
// ---------------------------------------------------------------------------

/**
 * Whether `node` chooses by a yes-or-no value (a condition or a Boolean
 * attribute): If… (`true`), If not… (`false`) and Otherwise (`other`). As
 * validation reads it.
 */
const isYesNoSelect = (node: MessageNode | undefined): node is MessageSwitch =>
  node?.kind === 'switch' &&
  node.type === 'select' &&
  node.versions.every(({ key }) => key === OTHER || YES_NO_KEYS.includes(key));

/** The select that is the whole Otherwise of `node` (else if), if any. */
const elseIfOf = (node: MessageSwitch): MessageSwitch | undefined => {
  const otherwise = node.versions.find(({ key }) => key === OTHER);
  if (otherwise?.nodes.length !== 1) return undefined;
  const [only] = otherwise.nodes;
  return isYesNoSelect(only) ? only : undefined;
};

/**
 * The values that each If chain of `nodes` chooses by, in order: a select on
 * a yes-or-no value, then the select that is its Otherwise, and so on.
 */
const chainsIn = (nodes: readonly MessageNode[]): string[][] => {
  const chains: string[][] = [];
  const inChain = new Set<MessageSwitch>();
  for (const node of switchesIn(nodes)) {
    if (inChain.has(node) || !isYesNoSelect(node)) continue;
    const chain: string[] = [];
    for (
      let link: MessageSwitch | undefined = node;
      link !== undefined;
      link = elseIfOf(link)
    ) {
      inChain.add(link);
      chain.push(link.argument);
    }
    chains.push(chain);
  }
  return chains;
};

/** `versions` with `added` put before Otherwise, or last when it has none. */
const withVersion = (
  versions: readonly MessageVersion[],
  added: MessageVersion,
): MessageVersion[] => {
  const at = versions.findIndex(({ key }) => key === OTHER);
  return at === -1
    ? [...versions, added]
    : [...versions.slice(0, at), added, ...versions.slice(at)];
};

/** Every select on `argument` in `nodes` given the empty version `key`. */
const withCaseOn = (
  nodes: readonly MessageNode[],
  argument: string,
  key: string,
): MessageNode[] =>
  nodes.map((node) => {
    if (!isSwitch(node)) return node;
    const versions = node.versions.map((version) => ({
      ...version,
      nodes: withCaseOn(version.nodes, argument, key),
    }));
    return node.argument === argument &&
      node.type === 'select' &&
      !versions.some((version) => version.key === key)
      ? { ...node, versions: withVersion(versions, { key, nodes: [] }) }
      : { ...node, versions };
  });

/** A new link of an If chain: its version empty, then `otherwise`. */
const chainLink = (
  argument: string,
  key: string,
  otherwise: readonly MessageNode[],
): MessageSwitch => ({
  kind: 'switch',
  argument,
  type: 'select',
  versions: [
    { key, nodes: [] },
    { key: OTHER, nodes: otherwise },
  ],
});

/**
 * `nodes` with a new link in the If chain whose values are `chain`: after
 * the link on `after`, or first in the chain when `after` is undefined.
 */
const withChainLink = (
  nodes: readonly MessageNode[],
  chain: ReadonlySet<string>,
  after: string | undefined,
  link: Readonly<{ argument: string; key: string }>,
): MessageNode[] => {
  let placed = false;
  const place = (level: readonly MessageNode[]): MessageNode[] =>
    level.map((node) => {
      if (placed || !isSwitch(node)) return node;
      if (isYesNoSelect(node) && chain.has(node.argument)) {
        if (after === undefined) {
          placed = true;
          return chainLink(link.argument, link.key, [node]);
        }
        if (node.argument === after) {
          placed = true;
          return {
            ...node,
            versions: node.versions.map((version) =>
              version.key === OTHER
                ? {
                    ...version,
                    nodes: [chainLink(link.argument, link.key, version.nodes)],
                  }
                : version,
            ),
          };
        }
      }
      return {
        ...node,
        versions: node.versions.map((version) => ({
          ...version,
          nodes: place(version.nodes),
        })),
      };
    });
  return place(nodes);
};

/**
 * `translation` with each version that it lacks of its source's logic
 * (`missing`, as validation finds them) put in, empty: a case of a select
 * that the translation also chooses by, or a link of an If chain that it
 * shares with the source, placed after the link that comes before it in the
 * source. It is how the translation is shown and edited until the version is
 * translated. A message that cannot be read is returned as it is.
 */
export const withMissingVersions = (
  source: string,
  translation: string,
  missing: readonly MissingVersion[],
): string => {
  if (missing.length === 0) return translation;
  const sourceNodes = nodesOf(source);
  let nodes = nodesOf(translation);
  if (sourceNodes === undefined || nodes === undefined) return translation;
  const sourceChains = chainsIn(sourceNodes);
  for (const { argument, key } of missing) {
    if (switchesIn(nodes).some((node) => node.argument === argument)) {
      nodes = withCaseOn(nodes, argument, key);
      continue;
    }
    const sourceChain = sourceChains.find((chain) => chain.includes(argument));
    if (sourceChain === undefined) continue;
    const shared = chainsIn(nodes).find((chain) =>
      chain.some((name) => sourceChain.includes(name)),
    );
    if (shared === undefined) continue;
    const before = sourceChain
      .slice(0, sourceChain.indexOf(argument))
      .findLast((name) => shared.includes(name));
    nodes = withChainLink(nodes, new Set(shared), before, { argument, key });
  }
  return printMessageStructure(nodes);
};

const SEPARATOR = '\u{0}';

const cachedLeavesVersionEmpty = boundedCache(500, (pair: string) => {
  const at = pair.indexOf(SEPARATOR);
  return (
    emptiedSelectVersions(pair.slice(0, at), pair.slice(at + 1)).length > 0
  );
});

/**
 * Whether a translation still needs translating although it is written: it
 * lacks a version of its source's logic (`missing`), or leaves one empty
 * that the source has words in (`emptiedSelectVersions`, which validation
 * reports for stored text as `untranslated-version`).
 */
export const hasUntranslatedVersion = (
  source: string,
  translation: string,
  missing: readonly MissingVersion[],
): boolean =>
  missing.length > 0 ||
  (source.includes('{') &&
    translation.includes('{') &&
    cachedLeavesVersionEmpty(`${source}${SEPARATOR}${translation}`));
