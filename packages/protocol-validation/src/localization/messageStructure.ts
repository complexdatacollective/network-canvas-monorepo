import {
  type MessageFormatElement,
  parse,
  TYPE,
} from '@formatjs/icu-messageformat-parser';

import { BOOLEAN_CASES } from '../schemas/9/dynamic-value-names.ts';
import { isBlankText } from './blankText.ts';

/**
 * A message as an editor holds it: runs of text, the values it shows, and
 * switches that choose a version of the text by a value. Text is held as the
 * reader sees it, without ICU quoting; `printMessageStructure` adds the
 * quoting back.
 */
export type MessageNode =
  | Readonly<{ kind: 'text'; text: string }>
  | Readonly<{ kind: 'argument'; name: string }>
  /** `#` inside a plural: the number the plural is on. */
  | Readonly<{ kind: 'count' }>
  | MessageSwitch;

export type MessageSwitch = Readonly<{
  kind: 'switch';
  argument: string;
  type: 'select' | 'plural';
  /** A plural's offset, which `#` shows the number less. */
  offset?: number;
  /** In the message's own order; `other` is always among them. */
  versions: readonly MessageVersion[];
}>;

export type MessageVersion = Readonly<{
  /** A select case, a plural category, or an exact number such as `=0`. */
  key: string;
  nodes: readonly MessageNode[];
}>;

/** What a message holds that an editor cannot show as text and switches. */
export type MessageStructureProblem = Readonly<{
  kind: 'unreadable' | 'unsupported';
  /** The value the unsupported syntax is on, where there is one. */
  argument?: string;
}>;

const PARSE_OPTIONS = { ignoreTag: true };

const nodesOf = (
  elements: readonly MessageFormatElement[],
): MessageNode[] | MessageStructureProblem => {
  const nodes: MessageNode[] = [];
  const pushText = (text: string) => {
    const last = nodes.at(-1);
    if (last?.kind === 'text') {
      nodes[nodes.length - 1] = { kind: 'text', text: last.text + text };
    } else if (text !== '') {
      nodes.push({ kind: 'text', text });
    }
  };

  for (const element of elements) {
    switch (element.type) {
      case TYPE.literal:
        pushText(element.value);
        break;
      case TYPE.argument:
        nodes.push({ kind: 'argument', name: element.value });
        break;
      case TYPE.pound:
        nodes.push({ kind: 'count' });
        break;
      case TYPE.select:
      case TYPE.plural: {
        if (element.type === TYPE.plural && element.pluralType !== 'cardinal') {
          return { kind: 'unsupported', argument: element.value };
        }
        const versions: MessageVersion[] = [];
        for (const [key, option] of Object.entries(element.options)) {
          const inner = nodesOf(option.value);
          if (!Array.isArray(inner)) return inner;
          versions.push({ key, nodes: inner });
        }
        nodes.push({
          kind: 'switch',
          argument: element.value,
          type: element.type === TYPE.select ? 'select' : 'plural',
          ...(element.type === TYPE.plural &&
            element.offset !== 0 && { offset: element.offset }),
          versions,
        });
        break;
      }
      case TYPE.number:
      case TYPE.date:
      case TYPE.time:
      case TYPE.tag:
      default:
        // Number, date and time formats, and tags, which protocol text never
        // parses (tags stay text).
        return {
          kind: 'unsupported',
          ...('value' in element &&
            typeof element.value === 'string' && { argument: element.value }),
        };
    }
  }
  return nodes;
};

/**
 * A message's text, values and switches, or what stops an editor showing it:
 * a message that is not valid ICU, or one that uses syntax other than
 * arguments, `select` and cardinal `plural` (a number or date format, an
 * ordinal plural).
 */
export const messageStructure = (
  message: string,
): Readonly<{ nodes: readonly MessageNode[] }> | MessageStructureProblem => {
  let elements: MessageFormatElement[];
  try {
    elements = parse(message, PARSE_OPTIONS);
  } catch (error) {
    if (error instanceof SyntaxError) return { kind: 'unreadable' };
    throw error;
  }
  const nodes = nodesOf(elements);
  return Array.isArray(nodes) ? { nodes } : nodes;
};

const isSpecial = (char: string, inPlural: boolean) =>
  char === '{' || char === '}' || (inPlural && char === '#');

/**
 * Text as ICU reads it literally. A run of braces (and, inside a plural, `#`)
 * is quoted as one, since quoting each separately would put a closing and an
 * opening apostrophe side by side, which ICU reads as an apostrophe. Outside a
 * run an apostrophe is doubled only where ICU would start a quote with it.
 */
const escapeText = (
  text: string,
  inPlural: boolean,
  /** What the message prints next, which an apostrophe at the end meets. */
  following = '',
): string => {
  let message = '';
  let index = 0;
  while (index < text.length) {
    const char = text.charAt(index);
    if (isSpecial(char, inPlural)) {
      message += "'";
      while (index < text.length) {
        const runChar = text.charAt(index);
        if (runChar === "'") message += "''";
        else if (isSpecial(runChar, inPlural)) message += runChar;
        else break;
        index += 1;
      }
      message += "'";
      continue;
    }
    if (char === "'") {
      const next = index + 1 < text.length ? text.charAt(index + 1) : following;
      const startsQuote =
        next === "'" ||
        next === '<' ||
        next === '>' ||
        isSpecial(next, inPlural);
      message += startsQuote ? "''" : "'";
    } else {
      message += char;
    }
    index += 1;
  }
  return message;
};

const printNodes = (
  nodes: readonly MessageNode[],
  inPlural: boolean,
  /** What follows the nodes: the brace closing a version, or nothing. */
  end: string,
): string => {
  let message = '';
  for (const [index, node] of nodes.entries()) {
    switch (node.kind) {
      case 'text': {
        const next = nodes[index + 1];
        const following =
          next === undefined
            ? end
            : next.kind === 'count'
              ? inPlural
                ? '#'
                : "'"
              : next.kind === 'text'
                ? next.text.charAt(0)
                : '{';
        message += escapeText(node.text, inPlural, following);
        break;
      }
      case 'argument':
        message += `{${node.name}}`;
        break;
      case 'count':
        // Outside a plural `#` is only text.
        message += inPlural ? '#' : escapeText('#', false);
        break;
      case 'switch': {
        const plural = node.type === 'plural';
        const offset =
          plural && node.offset !== undefined && node.offset !== 0
            ? ` offset:${node.offset}`
            : '';
        // ICU reads `#` as the number only directly in a plural's versions:
        // in a select's, even one inside a plural, it is text.
        const arms = node.versions
          .map(
            (version) =>
              `${version.key} {${printNodes(version.nodes, plural, '}')}}`,
          )
          .join(' ');
        message += `{${node.argument}, ${node.type},${offset} ${arms}}`;
        break;
      }
    }
  }
  return message;
};

/** The message `nodes` describe, with its text quoted for ICU. */
export const printMessageStructure = (nodes: readonly MessageNode[]): string =>
  printNodes(nodes, false, '');

/**
 * `nodes` with each node, at any depth, replaced by what `map` gives for it. A
 * switch that `map` gives keeps its place, and its versions are then mapped in
 * the same way, so `map` only decides about the node itself.
 */
export const flatMapMessageNodes = (
  nodes: readonly MessageNode[],
  map: (node: MessageNode) => readonly MessageNode[],
): MessageNode[] =>
  nodes.flatMap((node) =>
    map(node).map((given) =>
      given.kind === 'switch'
        ? {
            ...given,
            versions: given.versions.map((version) => ({
              key: version.key,
              nodes: flatMapMessageNodes(version.nodes, map),
            })),
          }
        : given,
    ),
  );

/** A version that a select gives in one message and not in another. */
export type MissingSelectVersion = Readonly<{
  /** The name that the select chooses its version by. */
  argument: string;
  /** The case key of the version. */
  key: string;
}>;

/** What the selects of a message give: case keys by name, and If chains. */
type SelectsOfMessage = Readonly<{
  /** The case keys that the selects on each name give, at any depth. */
  keys: Map<string, Set<string>>;
  /**
   * The names of each If chain: a select on a Boolean value whose `other`
   * version is only another such select (else if), and so on.
   */
  chains: Set<string>[];
}>;

/**
 * Whether `node` is a select on a Boolean value (a condition or a Boolean
 * attribute), whose versions are If… (`true`), If not… (`false`) and
 * Otherwise (`other`).
 */
const isYesNoSelect = (node: MessageNode | undefined): node is MessageSwitch =>
  node?.kind === 'switch' &&
  node.type === 'select' &&
  node.versions.every(
    ({ key }) => key === 'other' || BOOLEAN_CASES.includes(key),
  );

/** The select that is the whole of `version`, an else if, if there is one. */
const elseIfOf = (
  version: MessageVersion | undefined,
): MessageSwitch | undefined => {
  if (version?.nodes.length !== 1) return undefined;
  const [only] = version.nodes;
  return isYesNoSelect(only) ? only : undefined;
};

const selectsIn = (
  nodes: readonly MessageNode[],
  found: SelectsOfMessage = { keys: new Map(), chains: [] },
  chain?: Set<string>,
): SelectsOfMessage => {
  for (const node of nodes) {
    if (node.kind !== 'switch') continue;
    if (node.type === 'select') {
      const given = found.keys.get(node.argument) ?? new Set<string>();
      for (const version of node.versions) given.add(version.key);
      found.keys.set(node.argument, given);
    }
    let links: Set<string> | undefined;
    if (isYesNoSelect(node)) {
      links = chain ?? new Set<string>();
      if (chain === undefined) found.chains.push(links);
      links.add(node.argument);
    }
    const otherwise = node.versions.find(({ key }) => key === 'other');
    for (const version of node.versions) {
      selectsIn(
        version.nodes,
        found,
        version === otherwise && elseIfOf(version) !== undefined
          ? links
          : undefined,
      );
    }
  }
  return found;
};

/** The If… or If not… key that a select's versions give, if only one. */
const onlyYesNoKey = (keys: ReadonlySet<string>): string | undefined => {
  const given = BOOLEAN_CASES.filter((key) => keys.has(key));
  return given.length === 1 ? given[0] : undefined;
};

/**
 * The versions that the logic of `source` gives and the logic of
 * `translation` lacks:
 * - for each name that a select in both messages chooses by, each case key
 *   that a select on it in `source` gives and none in `translation` does. An
 *   If… that the translation writes as If not… on the same value (or the
 *   reverse) lacks nothing;
 * - for each If chain of `source` that shares a value with an If chain of
 *   `translation`, each value of the source's chain that the translation
 *   does not choose by: a version that the source's logic gained (else if),
 *   with the source's key on it.
 *
 * Each language's text may branch where its own grammar needs to, so a name
 * that only `source` chooses by, outside such a chain, is not compared, and
 * neither are plural categories, which differ between languages. A message
 * that cannot be read lacks nothing.
 */
export const missingSelectVersions = (
  source: string,
  translation: string,
): readonly MissingSelectVersion[] => {
  if (!source.includes('{') || !translation.includes('{')) return [];
  const sourceStructure = messageStructure(source);
  const translationStructure = messageStructure(translation);
  if (!('nodes' in sourceStructure) || !('nodes' in translationStructure)) {
    return [];
  }
  const given = selectsIn(translationStructure.nodes);
  const wanted = selectsIn(sourceStructure.nodes);
  const missing: MissingSelectVersion[] = [];
  for (const [argument, keys] of wanted.keys) {
    const translated = given.keys.get(argument);
    if (translated === undefined) {
      const inSharedChain = wanted.chains.some(
        (chain) =>
          chain.has(argument) &&
          given.chains.some((other) =>
            [...other].some((name) => chain.has(name)),
          ),
      );
      const key = BOOLEAN_CASES.find((candidate) => keys.has(candidate));
      if (inSharedChain && key !== undefined) missing.push({ argument, key });
      continue;
    }
    const inverted =
      onlyYesNoKey(keys) !== undefined &&
      onlyYesNoKey(translated) !== undefined;
    for (const key of keys) {
      if (translated.has(key)) continue;
      if (inverted && BOOLEAN_CASES.includes(key)) continue;
      missing.push({ argument, key });
    }
  }
  return missing;
};

/** Whether nodes show nothing: only blank words. */
const isBlankNodes = (nodes: readonly MessageNode[]): boolean =>
  nodes.every((node) => node.kind === 'text' && isBlankText(node.text));

/**
 * Whether nodes show something: words or a value, in themselves or in any
 * version of any logic inside them.
 */
const hasWords = (nodes: readonly MessageNode[]): boolean =>
  nodes.some((node) =>
    node.kind === 'text'
      ? !isBlankText(node.text)
      : node.kind === 'argument' ||
        node.kind === 'count' ||
        node.versions.some((version) => hasWords(version.nodes)),
  );

/** Every switch in `nodes`, outer switches before the switches inside them. */
const switchesIn = (nodes: readonly MessageNode[]): MessageSwitch[] =>
  nodes.flatMap((node) =>
    node.kind === 'switch'
      ? [node, ...node.versions.flatMap((version) => switchesIn(version.nodes))]
      : [],
  );

/**
 * The version of the source's switch `source` that a translation's version
 * `key` translates: the version with the same key or, for a plural category
 * that the source's language does not give, the source's `other`, which
 * stands for every category it does not give. Undefined for a version that
 * only the translation has.
 */
const sourceVersionFor = (
  source: MessageSwitch,
  key: string,
): MessageVersion | undefined =>
  source.versions.find((version) => version.key === key) ??
  (source.type === 'plural' && !key.startsWith('=')
    ? source.versions.find((version) => version.key === 'other')
    : undefined);

/**
 * The versions of the logic of `translation` that it leaves empty while the
 * version of `source` that each translates has words (`sourceVersionFor`),
 * in a switch that both messages choose by in the same way. A translation
 * starts from its source's logic with each version empty, waiting for its
 * translation; until a version is written, the text needs translating. A
 * version that the source leaves empty too, or that only the translation
 * has, is the translation's own choice, and is not counted. A message that
 * cannot be read leaves nothing empty.
 */
export const emptiedSelectVersions = (
  source: string,
  translation: string,
): readonly MissingSelectVersion[] => {
  if (!source.includes('{') || !translation.includes('{')) return [];
  const sourceStructure = messageStructure(source);
  const translationStructure = messageStructure(translation);
  if (!('nodes' in sourceStructure) || !('nodes' in translationStructure)) {
    return [];
  }
  const sourceSwitches = switchesIn(sourceStructure.nodes);
  return switchesIn(translationStructure.nodes).flatMap((node) => {
    const matching = sourceSwitches.filter(
      (each) => each.argument === node.argument && each.type === node.type,
    );
    return node.versions.flatMap(({ key, nodes }) =>
      isBlankNodes(nodes) &&
      matching.some((each) => {
        const sourceVersion = sourceVersionFor(each, key);
        return sourceVersion !== undefined && hasWords(sourceVersion.nodes);
      })
        ? [{ argument: node.argument, key }]
        : [],
    );
  });
};
