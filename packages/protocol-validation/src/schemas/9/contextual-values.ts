import {
  type MessageFormatElement,
  parse,
  TYPE,
} from '@formatjs/icu-messageformat-parser';

import {
  type DynamicValueArgument,
  MISSING_CASE,
} from '../../localization/dynamicValueMessages.ts';
import type { LocaleTag } from '../../localization/localeTag.ts';
import {
  isPluralCategory,
  pluralCategoriesOf,
  pluralCountExamples,
} from '../../localization/pluralCounts.ts';
import { isContextualName } from './dynamic-value-names.ts';
import type { LocalizedString } from './localized-string.ts';
import type { VariableType } from './variables/types.ts';

// Contextual values: the values that Network Canvas supplies where a piece of
// built-in wording is shown (the stage's node type, the minimum number of
// nodes, a family member's name, whether that person is the participant).
// Built-in wording names each one by the argument name that Network Canvas's
// catalogs use (`{count}`, `{isYou, select, …}`), and each wording binds its
// argument names to the values defined here (`ContextualBinding`). They are
// one kind of dynamic value (`kind: 'contextual'`): offered, accepted and
// shown only in the wording that binds them, where Network Canvas supplies
// them.

/**
 * What kind of value Network Canvas supplies, in the codebook's vocabulary of
 * types. A `text` value may be a list (the names of several people), which is
 * shown as one list and read as text.
 */
export type ContextualValueType = Extract<
  VariableType,
  'text' | 'number' | 'boolean' | 'categorical'
>;

/** One contextual value, as every wording that binds it uses it. */
export type ContextualValueDefinition = Readonly<{
  type: ContextualValueType;
  /** The value, as the end of "This wording must show …". */
  description: string;
  /**
   * For a Boolean value, a description of when it is `true` and when it is
   * `false`; for a categorical value, of each case it can have and of
   * `other`, a value that is none of the cases a wording gives. Each is the
   * end of "This wording must show … where …".
   */
  cases?: Readonly<Record<string, string>>;
}>;

const BOOLEAN = 'boolean';

const participant = (who: string) =>
  ({
    type: BOOLEAN,
    description: `whether ${who} is the participant`,
    cases: {
      true: `${who} is the participant`,
      false: `${who} is not the participant`,
    },
  }) as const;

const yesNo = (description: string, isTrue: string, isFalse: string) =>
  ({
    type: BOOLEAN,
    description,
    cases: { true: isTrue, false: isFalse },
  }) as const;

const text = (description: string) => ({ type: 'text', description }) as const;

const number = (description: string) =>
  ({ type: 'number', description }) as const;

/**
 * Every contextual value that Network Canvas supplies, by id. The id is the
 * value's own; a wording names it by the argument name that its binding gives
 * it.
 */
export const CONTEXTUAL_VALUES = {
  // Stages.
  nodeType: text('the name of the node type'),
  minimumNodes: number('the minimum number of nodes'),
  maximumNodes: number('the maximum number of nodes'),
  stageName: text('the name of the stage'),
  conditionName: text('the name of the condition'),
  focusedPersonName: text('the name of the person in focus'),

  // Interface text.
  minimumCharacters: number('the minimum number of characters'),
  maximumCharacters: number('the maximum number of characters'),
  minimumValue: text('the minimum value'),
  maximumValue: text('the maximum value'),
  earliestDate: text('the earliest date'),
  latestDate: text('the latest date'),
  minimumSelected: number('the minimum number of selected options'),
  maximumSelected: number('the maximum number of selected options'),
  otherQuestionHasLabel: yesNo(
    'whether the other question has a label',
    'the other question has a label',
    'the other question has no label',
  ),
  otherQuestionLabel: text('the label of the other question'),

  // The default Label (`default-node-label.ts`).
  nodeHasName: yesNo(
    'whether the node has a name',
    'the node has a name',
    'the node has no name',
  ),
  nodeName: text('the name of the node'),
  nodeHasLabel: yesNo(
    'whether the node has a label',
    'the node has a label',
    'the node has no label',
  ),
  nodeLabel: text('the label of the node'),
  nodeNumber: number('the number of the node'),

  // The two edges in opposite directions that one line of a Network Composer
  // shows.
  sourceNodeLabel: text('the label of the node that the edge starts at'),
  targetNodeLabel: text('the label of the node that the edge points to'),
  firstNodeLabel: text('the label of one of the two nodes'),
  secondNodeLabel: text('the label of the other node'),

  // The Family Pedigree.
  personIsParticipant: participant('the person'),
  firstIsParticipant: participant('the first person'),
  parentIsParticipant: participant('the parent'),
  childIsParticipant: participant('the child'),
  partnerIsParticipant: participant('the partner'),
  anchorIsParticipant: participant('the person they are added to'),
  otherParentIsParticipant: participant('the other parent'),
  aboutOnePerson: yesNo(
    'whether it is about one person',
    'it is about one person',
    'it is about more than one person',
  ),
  partnershipIsCurrent: yesNo(
    'whether the partnership is current',
    'the partnership is current',
    'the partnership has ended',
  ),
  personHasName: yesNo(
    'whether the person has a name',
    'the person has a name',
    'the person has no name',
  ),
  othersWouldBeRemoved: yesNo(
    'whether other people would be removed too',
    'other people would be removed too',
    'nobody else would be removed',
  ),
  surrogateRecorded: yesNo(
    'whether a surrogate is recorded',
    'a surrogate is recorded',
    'no surrogate is recorded',
  ),
  whoIsParticipant: {
    type: 'categorical',
    description: 'who the participant is',
    cases: {
      personIsYou: 'the participant is the person',
      twinIsYou: 'the participant is the twin',
      parentIsYou: 'the participant is the parent',
      childIsYou: 'the participant is the child',
      carrierIsYou: 'the participant carried the pregnancy',
      coParentIsYou: 'the participant is the other parent',
      includesYou: 'the participant is one of the parents',
      you: 'the participant is the person',
      this: 'the person is the one being edited',
      other: 'the participant is someone else',
    },
  },
  relation: {
    type: 'categorical',
    description: 'the relation of the person being added or edited',
    cases: {
      edit: 'the person is being edited',
      parent: 'a parent is being added',
      sibling: 'a sibling is being added',
      partner: 'a partner is being added',
      formerPartner: 'a former partner is being added',
      owner: 'the label names the person whose relative this is',
      other: 'a child is being added',
    },
  },
  sharedParents: {
    type: 'categorical',
    description: 'the parent that the siblings share',
    cases: {
      eggParent: 'the siblings share the egg parent',
      spermParent: 'the siblings share the sperm parent',
      other: 'the siblings share another parent',
    },
  },
  parentWording: {
    type: 'categorical',
    description: 'the words used for parents',
    cases: {
      gamete: 'parents are called egg and sperm parents',
      other: 'parents are called mothers and fathers',
    },
  },
  eggOrSpermParent: {
    type: 'categorical',
    description: 'whether it is the egg parent or the sperm parent',
    cases: {
      egg: 'it is the egg parent',
      other: 'it is the sperm parent',
    },
  },
  relativeKind: {
    type: 'categorical',
    description: 'the kind of relative',
  },
  numberOfPeople: number('the number of people'),
  numberOfAnswers: number('the number of unavailable answers'),
  personName: text('the person’s name'),
  firstPersonName: text('the first person’s name'),
  secondPersonName: text('the second person’s name'),
  peopleNames: text('the names of the people'),
  parentName: text('the parent’s name'),
  childName: text('the child’s name'),
  childrenNames: text('the names of the children'),
  partnerName: text('the partner’s name'),
  twinName: text('the twin’s name'),
  carrierName: text('the name of the person who carried the pregnancy'),
  coParentName: text('the other parent’s name'),
  anchorName: text('the name of the person they are added to'),
  ownerName: text('the name of the person whose relative the label describes'),
  standInLabel: text('the label of the stand-in parent'),
  parentsChosen: text('the parents chosen'),
  relationshipWord: text('the word for the relationship'),
  parentKind: text('the kind of parent'),
  sexAtBirth: text('the sex assigned at birth'),
  unavailableAnswers: text('the unavailable answers'),
  unavailableAnswer: text('the unavailable answer'),
} as const satisfies Readonly<Record<string, ContextualValueDefinition>>;

export type ContextualValueId = keyof typeof CONTEXTUAL_VALUES;

const definitionOf = (id: ContextualValueId): ContextualValueDefinition =>
  CONTEXTUAL_VALUES[id];

/**
 * The versions of a wording that must show a value. Each entry lists cases
 * of the wording's Boolean and categorical contextual values (`true` or
 * `false`; a case, or `other`), and a version for all of them must show the
 * value: `[{ isYou: 'false' }]` is every version about someone else. An
 * entry listing none is every version (`EVERY_VERSION`).
 */
export type RequiredPlacements = readonly Readonly<Record<string, string>>[];

/** Required in every version of the wording. */
export const EVERY_VERSION: RequiredPlacements = [{}];

/** How one argument name of a wording is bound. */
export type ContextualBindingEntry = Readonly<{
  value: ContextualValueId;
  /**
   * For a categorical value: the cases that this wording distinguishes, some
   * of the value's own. Any other value is `other`.
   */
  cases?: readonly string[];
  /** The versions of the wording that must show the value. */
  required?: RequiredPlacements;
}>;

/** A wording's binding: its argument names, each with its contextual value. */
export type ContextualBinding = Readonly<
  Record<string, ContextualBindingEntry>
>;

/**
 * What a place that shows built-in wording supplies, by argument name. A
 * value given as `undefined` is not known there, as one that is not given.
 */
export type ContextualValues = Readonly<
  Record<string, string | number | boolean | readonly string[] | undefined>
>;

/** The value that a contextual value of each type is supplied as. */
type SuppliedValue<T extends ContextualValueType> = T extends 'number'
  ? number
  : T extends 'boolean'
    ? boolean
    : T extends 'categorical'
      ? string
      : string | readonly string[];

/**
 * The values that a binding takes, by argument name, typed by each value's
 * type: a place that shows the wording supplies those that it has.
 */
export type ContextualValuesOf<B extends ContextualBinding> = Readonly<{
  [Name in keyof B]?: SuppliedValue<
    (typeof CONTEXTUAL_VALUES)[B[Name]['value']]['type']
  >;
}>;

declare const BINDING: unique symbol;

/**
 * Built-in wording, typed with its binding, so that a place that shows it can
 * supply only the values that the binding takes, each of its type
 * (`ContextualValuesOf`). The binding is a type alone: the text is the
 * wording's translations.
 */
export type BoundWording<B extends ContextualBinding> = LocalizedString &
  Readonly<{ [BINDING]?: B }>;

/** The cases of a Boolean or categorical entry, besides `other`. */
const casesOf = (entry: ContextualBindingEntry): readonly string[] => {
  const { type } = definitionOf(entry.value);
  if (type === 'boolean') return ['true', 'false'];
  if (type === 'categorical') return entry.cases ?? [];
  return [];
};

/**
 * A binding, checked as its module loads: every argument name must be one
 * that a contextual value can have (`isContextualName`), a categorical entry
 * must name its cases (each one of the value's own, when the value lists
 * them), and each required placement must name a Boolean or categorical
 * entry of the binding, with one of its cases.
 */
export const contextualBinding = <const B extends ContextualBinding>(
  binding: B,
): B => {
  for (const [name, entry] of Object.entries(binding)) {
    if (!isContextualName(name)) {
      throw new Error(
        `"${name}" cannot name a contextual value: it must be one camelCase word that is not an interview attribute.`,
      );
    }
    const definition = definitionOf(entry.value);
    if (definition.type === 'categorical') {
      if (entry.cases === undefined) {
        throw new Error(`"${name}" must list the cases that it distinguishes.`);
      }
      const known = definition.cases;
      const unknown = entry.cases.find(
        (key) => known !== undefined && !Object.hasOwn(known, key),
      );
      if (unknown !== undefined) {
        throw new Error(`"${unknown}" is not a case of "${entry.value}".`);
      }
    }
    for (const placement of entry.required ?? []) {
      for (const [chooser, key] of Object.entries(placement)) {
        const by = binding[chooser];
        const cases = by === undefined ? [] : casesOf(by);
        const categorical =
          by !== undefined &&
          definitionOf(by.value).type === 'categorical' &&
          key === 'other';
        if (!cases.includes(key) && !categorical) {
          throw new Error(
            `"${name}" is required where "${chooser}" is "${key}", which is not one of its cases.`,
          );
        }
      }
    }
  }
  return binding;
};

const UNSHOWABLE =
  'It chooses which version of the wording is shown. Give the wording a version for each case.';

/**
 * How the message checker reads a bound name, given the case keys that the
 * text gives a version for in its selects on it: its description, its cases,
 * whether it is a number, whether it can be missing (only a text value,
 * which can be empty), and, for a Boolean or categorical value, that it is
 * not shown as words. Or the first case key the text gives that the value
 * does not have.
 */
export const contextualArgument = (
  entry: ContextualBindingEntry,
  caseKeys: readonly string[],
): DynamicValueArgument | Readonly<{ wrong: string }> => {
  const definition = definitionOf(entry.value);
  const allowed = casesOf(entry);
  const wrong = caseKeys.find((key) => !allowed.includes(key));
  if (wrong !== undefined) return { wrong };
  const given = allowed.filter((key) => caseKeys.includes(key));
  const chooses =
    definition.type === 'boolean' || definition.type === 'categorical';
  return {
    description: definition.description,
    cases: given,
    numeric: definition.type === 'number',
    optional: definition.type === 'text',
    ...(definition.type === 'boolean' &&
      given.length === allowed.length && { exhaustive: true }),
    ...(chooses && { unshowable: UNSHOWABLE }),
  };
};

/** The words for one case of a bound Boolean or categorical value. */
const caseDescription = (
  entry: ContextualBindingEntry | undefined,
  key: string,
): string | undefined => {
  if (entry === undefined) return undefined;
  const { cases } = definitionOf(entry.value);
  return cases !== undefined && Object.hasOwn(cases, key)
    ? cases[key]
    : undefined;
};

/** A value that a version of a wording must show and does not. */
export type MissingContextualValue = Readonly<{
  /** The argument name. */
  name: string;
  /** The placement that requires it (see `RequiredPlacements`). */
  where: Readonly<Record<string, string>>;
}>;

/**
 * One way through a message: one version at each choice. `recorded` gives,
 * for each bound Boolean, categorical or number value that a choice on the
 * way chose by, the values (cases, or plural categories) that the version
 * taken stands for; `missing` the bound values whose `missing` version it
 * took; `shown` the names it shows.
 */
type Path = Readonly<{
  recorded: ReadonlyMap<string, ReadonlySet<string>>;
  missing: ReadonlySet<string>;
  shown: ReadonlySet<string>;
}>;

const NO_PATH: Path = {
  recorded: new Map(),
  missing: new Set(),
  shown: new Set(),
};

/**
 * `path` once a choice by `name` takes a version that stands for `values`, or
 * undefined where no value the path can still have is among them: a version
 * that the value can never choose there (`true` after a select gave a
 * version for `false`, or a plural category that no whole number selects).
 */
const narrowed = (
  path: Path,
  name: string,
  values: ReadonlySet<string>,
): Path | undefined => {
  const before = path.recorded.get(name);
  const left =
    before === undefined
      ? values
      : new Set([...values].filter((value) => before.has(value)));
  if (left.size === 0) return undefined;
  const recorded = new Map(path.recorded);
  recorded.set(name, left);
  return { ...path, recorded };
};

const showing = (path: Path, name: string): Path => ({
  ...path,
  shown: new Set([...path.shown, name]),
});

const parsedMessage = (message: string): MessageFormatElement[] | undefined => {
  try {
    return parse(message, { ignoreTag: true });
  } catch {
    return undefined;
  }
};

/**
 * Every way through `elements`, starting from `from`: a select or plural
 * takes each of its versions in turn. A select on a bound Boolean or
 * categorical value records the cases each version stands for (its own key,
 * or for `other` every case not given and `other`); a plural on a bound
 * number records its category (for `other`, every category of `locale` not
 * given). A choice by anything else (the researcher's logic) records
 * nothing. A value that Network Canvas always supplies never takes its
 * `missing` version.
 */
const pathsThrough = (
  elements: readonly MessageFormatElement[],
  from: readonly Path[],
  binding: ContextualBinding,
  locale: LocaleTag,
  plural: string | undefined,
): readonly Path[] =>
  elements.reduce<readonly Path[]>((paths, element) => {
    switch (element.type) {
      case TYPE.argument:
        return paths.map((path) => showing(path, element.value));
      case TYPE.pound:
        return plural === undefined
          ? paths
          : paths.map((path) => showing(path, plural));
      case TYPE.select: {
        const entry = Object.hasOwn(binding, element.value)
          ? binding[element.value]
          : undefined;
        const allowed = entry === undefined ? [] : casesOf(entry);
        const optional =
          entry === undefined || definitionOf(entry.value).type === 'text';
        const keys = Object.keys(element.options);
        return Object.entries(element.options).flatMap(([key, option]) => {
          if (key === MISSING_CASE && !optional) return [];
          const entered = paths.flatMap((path): Path[] => {
            if (key === MISSING_CASE) {
              return [
                {
                  ...path,
                  missing: new Set([...path.missing, element.value]),
                },
              ];
            }
            if (entry === undefined || allowed.length === 0) return [path];
            const values =
              key === 'other'
                ? new Set([
                    ...allowed.filter((each) => !keys.includes(each)),
                    ...(definitionOf(entry.value).type === 'categorical'
                      ? ['other']
                      : []),
                  ])
                : new Set([key]);
            const next = narrowed(path, element.value, values);
            return next === undefined ? [] : [next];
          });
          return pathsThrough(option.value, entered, binding, locale, plural);
        });
      }
      case TYPE.plural: {
        const entry = Object.hasOwn(binding, element.value)
          ? binding[element.value]
          : undefined;
        const bound =
          entry !== undefined && definitionOf(entry.value).type === 'number';
        const keys = Object.keys(element.options);
        return Object.entries(element.options).flatMap(([key, option]) => {
          const categories = new Set(
            key === 'other'
              ? pluralCategoriesOf(locale).filter(
                  (category) =>
                    category === 'other' || !keys.includes(category),
                )
              : [key],
          );
          const entered = bound
            ? paths.flatMap((path) => {
                const next = narrowed(path, element.value, categories);
                return next === undefined ? [] : [next];
              })
            : paths;
          return pathsThrough(
            option.value,
            entered,
            binding,
            locale,
            element.value,
          );
        });
      }
      case TYPE.literal:
      case TYPE.number:
      case TYPE.date:
      case TYPE.time:
      case TYPE.tag:
      default:
        return paths;
    }
  }, from);

/**
 * Whether the version that `path` takes is one that `where` names: for each
 * name and case it lists, the path stands for that case (a name that no
 * choice on the path chose by stands for every case).
 */
const isWhere = (path: Path, where: Readonly<Record<string, string>>) =>
  Object.entries(where).every(([name, key]) => {
    if (path.missing.has(name)) return false;
    const recorded = path.recorded.get(name);
    return recorded === undefined || recorded.has(key);
  });

/**
 * Whether a number's version needs not show it: one that only one whole
 * number selects in `locale` (English `one` is only 1, so "one item" says the
 * number; Russian `one` is also 21, so its words cannot), or an exact
 * version (`=0`).
 */
const saysTheNumber = (
  recorded: ReadonlySet<string> | undefined,
  locale: LocaleTag,
): boolean => {
  if (recorded === undefined || recorded.size !== 1) return false;
  const [category = ''] = recorded;
  if (category.startsWith('=')) return true;
  return (
    isPluralCategory(category) &&
    pluralCountExamples(locale).get(category)?.length === 1
  );
};

/**
 * Each value that a binding requires (`ContextualBindingEntry.required`) and
 * some version of `message`, written in `locale`, does not show, with the
 * placement that requires it, each once. Every way through the message is
 * read, the researcher's own logic included, so a version that leaves out a
 * required value is found wherever it is. A message that does not parse
 * misses nothing here: its syntax is reported elsewhere.
 */
export const missingContextualValuesOf = (
  message: string,
  binding: ContextualBinding,
  locale: LocaleTag,
): readonly MissingContextualValue[] => {
  const required = Object.entries(binding).filter(
    ([, entry]) => entry.required !== undefined,
  );
  if (required.length === 0) return [];
  const elements = parsedMessage(message);
  if (elements === undefined) return [];
  const paths = pathsThrough(elements, [NO_PATH], binding, locale, undefined);
  const found = new Map<string, MissingContextualValue>();
  for (const path of paths) {
    for (const [name, entry] of required) {
      if (path.shown.has(name) || path.missing.has(name)) continue;
      if (
        definitionOf(entry.value).type === 'number' &&
        saysTheNumber(path.recorded.get(name), locale)
      ) {
        continue;
      }
      for (const where of entry.required ?? []) {
        if (!isWhere(path, where)) continue;
        const key = `${name} ${JSON.stringify(where)}`;
        if (!found.has(key)) found.set(key, { name, where });
      }
    }
  }
  return [...found.values()];
};

/**
 * The problem with the first value that `message` must show and does not
 * (see `missingContextualValuesOf`), as a sentence: "This wording must show
 * the person’s name where the person is not the participant.", or undefined
 * when it shows every one.
 */
export const findMissingContextualValue = (
  message: string,
  binding: ContextualBinding,
  locale: LocaleTag,
): string | undefined => {
  const [first] = missingContextualValuesOf(message, binding, locale);
  if (first === undefined) return undefined;
  const entry = binding[first.name];
  if (entry === undefined) return undefined;
  const cases = Object.entries(first.where).flatMap(([name, key]) => {
    const words = caseDescription(binding[name], key);
    return words === undefined ? [] : [words];
  });
  const where = cases.length === 0 ? '' : ` where ${cases.join(' and ')}`;
  return `This wording must show ${definitionOf(entry.value).description}${where}.`;
};
