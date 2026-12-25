import type { FramingId } from '@codaco/protocol-validation';
import type { VariableValue } from '@codaco/shared-consts';
import { readOwnProperty } from '@codaco/shared-consts';

import type { ContentFormat } from '../../localization/contentFormat';
import { formatPersonLabel, labelFamily, type PersonLabel } from './kinship';
import {
  partnersOf,
  primaryParentsOf,
  siblingsOf,
  type Family,
  type Person,
} from './model';
import type { PedigreeWords } from './pedigreeWords';

/**
 * How a number among the words is written and how words are compared: in the
 * language of the wording they are made from, which is the protocol's.
 */
type LabelFormat = Pick<ContentFormat, 'locale' | 'formatNumber'>;

/**
 * How a qualifier relates the person to the relative who tells them apart,
 * in the order they are tried: their partner (current or former), their
 * child, their parent, their sibling.
 */
type Qualifier = 'partnerOf' | 'parentOf' | 'childOf' | 'siblingOf';
const QUALIFIERS: readonly Qualifier[] = [
  'partnerOf',
  'parentOf',
  'childOf',
  'siblingOf',
];

/** How the qualifying relative is related to the person, as `generatedLabelOf`
 * names it. */
const QUALIFIER_RELATION: Record<
  Qualifier,
  'partner' | 'parent' | 'child' | 'sibling'
> = {
  partnerOf: 'partner',
  parentOf: 'parent',
  childOf: 'child',
  siblingOf: 'sibling',
};

/** The people a qualifier can name for a person. */
function relativesFor(
  family: Family,
  personId: string,
  qualifier: Qualifier,
): string[] {
  switch (qualifier) {
    case 'partnerOf':
      return partnersOf(family, personId);
    case 'parentOf':
      return family.people
        .filter((person) =>
          primaryParentsOf(family, person.id).includes(personId),
        )
        .map((person) => person.id);
    case 'childOf':
      return primaryParentsOf(family, personId);
    case 'siblingOf':
      return siblingsOf(family, personId);
    default: {
      const unhandled: never = qualifier;
      throw new Error('Unhandled qualifier', { cause: unhandled });
    }
  }
}

const NO_KIND_TERMS = {
  parent: 'parent',
  child: 'child',
  sibling: 'sibling',
} as const;

/**
 * The words for a parent, child or sibling being added whose kind is not yet
 * chosen: the word for the relation, naming no kind, as the participant's
 * own ("Parent"), or else as the relative of the person they are added to
 * ("Mother's parent"), whom `anchorText` names: their name, or their words.
 */
export function labelOfNoKind(
  relation: keyof typeof NO_KIND_TERMS,
  anchor: Person,
  anchorText: string,
  words: PedigreeWords,
): string {
  const term = NO_KIND_TERMS[relation];
  return formatPersonLabel(
    anchor.isEgo
      ? { type: 'term', term }
      : {
          type: 'relativeOf',
          anchors: [
            {
              ownerId: anchor.id,
              owner: { type: 'name', name: anchorText },
              term,
            },
          ],
        },
    words,
  );
}

/** A soft hyphen: where a long kinship word may break inside a symbol. */
const SOFT_HYPHEN = /\u00AD/g;

/** Kinship words carry soft hyphens for the canvas; saved text, and what a
 * screen reader reads out, does not. */
export const withoutSoftHyphens = (text: string) =>
  text.replace(SOFT_HYPHEN, '');

/** Words are compared as a participant would read them, without case in
 * the language they are written in rather than the device's. */
const comparableIn = (locale: string) => (text: string) =>
  withoutSoftHyphens(text).trim().toLocaleLowerCase(locale);

/**
 * The words that stand in for a name, by person id, for everyone whose name
 * the stage cannot read: "You" (`words.you`) for the participant, and a kinship
 * word for anyone else. They have soft hyphens where a long word may break
 * inside a symbol. Someone who has a name that is locked, or that can never be
 * read, is given words too, though none are saved for them (`wordsToSave`).
 *
 * Each kinship word is in the framing's words. The words are distinct from one
 * another and from every typed name, compared without case or surrounding
 * space. Where several people would share a word, or a word matches a typed
 * name, each is told apart by one relative (as in "Aunt (partner of Tom)"):
 * their partner, then a child, then a parent, then a sibling, the first that
 * separates the whole group. Named relatives and the participant are tried
 * before any relative known only by a kinship word, and a relative is used only
 * when no one else in the group shares them. When no relative separates them,
 * they are numbered in the order they were added ("Sister 1", "Sister 2").
 */
export function wordsForUnnamed(
  family: Family,
  framing: FramingId,
  format: LabelFormat,
  words: PedigreeWords,
): Map<string, string> {
  const participant = family.people.find((person) => person.isEgo);
  return new Map([
    ...(participant !== undefined && participant.name === undefined
      ? [[participant.id, words.you] as const]
      : []),
    ...buildLabels(family, framing, format, words),
  ]);
}

/**
 * Of `unnamed` (`wordsForUnnamed`), the words that leaving the stage saves as
 * names, without soft hyphens: none for someone who has a name that the stage
 * cannot read, which is kept as it is. Words that were saved on an earlier
 * visit are not a name (the stage's `generatedLabels` record), so they are
 * saved again as they are now.
 */
export function wordsToSave(
  family: Family,
  unnamed: ReadonlyMap<string, string>,
): Map<string, string> {
  return new Map(
    [...unnamed]
      .filter(([id]) => family.byId.get(id)?.hasUnreadableName !== true)
      .map(([id, text]) => [id, withoutSoftHyphens(text)]),
  );
}

/**
 * Which of the words to save (`wordsToSave`) each person already has as
 * their name, and which must be written. Someone already has theirs when their
 * name attribute reads as the very same text: as stored, or as decrypted
 * (`decryptedNames`, by person id) when it is encrypted. Their stored value is
 * kept as it is, so that it is not written, and encrypted, again.
 */
export function labelWrites(
  family: Family,
  labels: ReadonlyMap<string, string>,
  nameAttribute: string,
  decryptedNames: ReadonlyMap<string, string>,
): { held: Map<string, VariableValue>; toWrite: Map<string, string> } {
  const held = new Map<string, VariableValue>();
  const toWrite = new Map<string, string>();
  for (const [personId, label] of labels) {
    const person = family.byId.get(personId);
    if (!person) continue;
    const stored = readOwnProperty(person.attributes, nameAttribute);
    const text =
      typeof stored === 'string' ? stored : decryptedNames.get(personId);
    if (stored !== undefined && text === label) held.set(personId, stored);
    else toWrite.set(personId, label);
  }
  return { held, toWrite };
}

/** The kinship words, with their soft hyphens, of every relative without a
 * name the stage can read. */
function buildLabels(
  family: Family,
  framing: FramingId,
  format: LabelFormat,
  words: PedigreeWords,
): Map<string, string> {
  const kinshipLabels = labelFamily(family, framing);
  const unnamed = family.people.filter(
    (person) => !person.isEgo && person.name === undefined,
  );
  const baseLabels = new Map<string, PersonLabel>();
  for (const person of unnamed) {
    baseLabels.set(
      person.id,
      kinshipLabels.get(person.id) ?? { type: 'unconnected' },
    );
  }

  // Someone described through a relative ("Isaac’s grandfather") is
  // described through the nearest whose final label is a name or a plain
  // kinship word, and that depends on whether the relative ends up qualified
  // or numbered, so the labels are worked out again until each one's
  // relatives are settled. Each round settles everyone one step further from
  // the participant.
  let labels = new Map<string, string>();
  for (let round = 0; round <= unnamed.length; round++) {
    const settled = labels;
    const baseTexts = new Map(
      unnamed.map((person) => [
        person.id,
        formatPersonLabel(baseLabels.get(person.id)!, words, (ownerId) =>
          settled.get(ownerId),
        ),
      ]),
    );
    const next = resolveLabels(
      family,
      unnamed,
      baseLabels,
      baseTexts,
      format,
      words,
    );
    const unchanged =
      next.size === labels.size &&
      [...next].every(([id, label]) => labels.get(id) === label);
    labels = next;
    if (unchanged) break;
  }
  return labels;
}

/** How people who share a text are told apart. */
type Distinguishing = Readonly<{
  /** The texts of everyone else, as `comparable` gives them. */
  used: ReadonlySet<string>;
  comparable: (text: string) => string;
}>;

/** Where a relative comes among those who could tell someone apart. */
const qualifierRank = (relative: Person) => {
  if (relative.name !== undefined) return 0;
  return relative.isEgo ? 1 : 2;
};

/**
 * A text of their own for each of `members`, who share one, each told apart
 * by one relative of the same kind (`QUALIFIERS`): the first kind that
 * separates them all, or undefined where none does. Named relatives are tried
 * first, then the participant, then relatives without a name, each in the
 * order they were added. `qualified` gives the text of a member told apart by a
 * relative, or undefined where the relative cannot be referred to.
 */
function throughRelatives(
  members: readonly Person[],
  {
    family,
    used,
    comparable,
    qualified,
  }: Distinguishing &
    Readonly<{
      family: Family;
      qualified: (
        memberId: string,
        relative: Person,
        qualifier: Qualifier,
      ) => string | undefined;
    }>,
): Map<string, string> | undefined {
  const memberIds = new Set(members.map((member) => member.id));
  const through = (qualifier: Qualifier): Map<string, string> | undefined => {
    const relativesOf = new Map(
      members.map((member) => [
        member.id,
        relativesFor(family, member.id, qualifier),
      ]),
    );
    const taken = new Set(used);
    const told = new Map<string, string>();
    for (const member of members) {
      // A relative tells this member apart only when no one else in the
      // group has them in the same way; nor are members named after each
      // other.
      const text = (relativesOf.get(member.id) ?? [])
        .filter(
          (relativeId) =>
            !memberIds.has(relativeId) &&
            members.every(
              (other) =>
                other.id === member.id ||
                !(relativesOf.get(other.id) ?? []).includes(relativeId),
            ),
        )
        .flatMap((relativeId) => family.byId.get(relativeId) ?? [])
        .toSorted((a, b) => qualifierRank(a) - qualifierRank(b))
        .map((relative) => qualified(member.id, relative, qualifier))
        .find(
          (candidate) =>
            candidate !== undefined && !taken.has(comparable(candidate)),
        );
      if (text === undefined) return undefined;
      taken.add(comparable(text));
      told.set(member.id, text);
    }
    return told;
  };

  for (const qualifier of QUALIFIERS) {
    const told = through(qualifier);
    if (told !== undefined) return told;
  }
  return undefined;
}

/**
 * A text of their own for each of `members`, who share one (`textOf`), by
 * number in the order they were added, leaving out a number that would give a
 * text that someone else has.
 */
function byNumber(
  members: readonly Person[],
  {
    used,
    comparable,
    textOf,
    format,
  }: Distinguishing &
    Readonly<{
      textOf: (memberId: string) => string;
      format: LabelFormat;
    }>,
): Map<string, string> {
  const told = new Map<string, string>();
  let number = 1;
  for (const member of members) {
    let text: string;
    do {
      text = `${textOf(member.id)} ${format.formatNumber(number++)}`;
    } while (used.has(comparable(text)));
    told.set(member.id, text);
  }
  return told;
}

/** The words for the unnamed people, distinct from each other and from every
 * typed name, from their kinship words and those words' texts. */
function resolveLabels(
  family: Family,
  unnamed: readonly Person[],
  baseLabels: ReadonlyMap<string, PersonLabel>,
  baseTexts: ReadonlyMap<string, string>,
  format: LabelFormat,
  words: PedigreeWords,
): Map<string, string> {
  const comparable = comparableIn(format.locale);
  // Every name typed, and any name the participant's own person was given
  // elsewhere in the interview.
  const used = new Set<string>();
  for (const person of family.people) {
    if (person.name !== undefined) used.add(comparable(person.name));
  }
  const typedNames = new Set(used);

  const groups = new Map<string, Person[]>();
  for (const person of unnamed) {
    const key = comparable(baseTexts.get(person.id) ?? '');
    groups.set(key, [...(groups.get(key) ?? []), person]);
  }

  const result = new Map<string, string>();
  const colliding: Person[][] = [];
  for (const [key, members] of groups) {
    if (members.length === 1 && !typedNames.has(key)) {
      const [only] = members;
      if (only) result.set(only.id, baseTexts.get(only.id) ?? '');
      used.add(key);
    } else {
      colliding.push(members);
    }
  }

  // An unnamed relative can tell someone apart by their kinship word only
  // when that word is theirs alone and is a plain kinship word, rather than
  // one described through somebody else.
  const kinWordOf = (personId: string): string | undefined => {
    const label = baseLabels.get(personId);
    if (label?.type !== 'term') return undefined;
    const key = comparable(baseTexts.get(personId) ?? '');
    return groups.get(key)?.length === 1 && !typedNames.has(key)
      ? baseTexts.get(personId)
      : undefined;
  };

  const isCurrentPartnership = (a: string, b: string) =>
    family.links.some(
      (link) =>
        link.kind === 'partner' &&
        link.isCurrentPartner &&
        ((link.source === a && link.target === b) ||
          (link.source === b && link.target === a)),
    );

  /** The qualified label for a person through one relative, if they can be
   * referred to at this stage of the search. */
  const qualified = (
    personId: string,
    relative: Person,
    qualifier: Qualifier,
    allowKinWords: boolean,
  ): string | undefined => {
    const term = baseTexts.get(personId) ?? '';
    // A partnership that has ended is named as one.
    const relation =
      qualifier === 'partnerOf' && !isCurrentPartnership(personId, relative.id)
        ? 'formerPartner'
        : QUALIFIER_RELATION[qualifier];
    if (relative.isEgo) {
      return words.text(words.wording.generatedLabelOf, {
        relation,
        isYou: true,
        term,
        name: '',
      });
    }
    const name =
      relative.name?.trim() ??
      (allowKinWords ? kinWordOf(relative.id) : undefined);
    if (name === undefined) return undefined;
    return words.text(words.wording.generatedLabelOf, {
      relation,
      isYou: false,
      term,
      name,
    });
  };

  for (const members of colliding) {
    const through = (allowKinWords: boolean) =>
      throughRelatives(members, {
        family,
        used,
        comparable,
        qualified: (personId, relative, qualifier) =>
          qualified(personId, relative, qualifier, allowKinWords),
      });
    const labels =
      through(false) ??
      through(true) ??
      byNumber(members, {
        used,
        comparable,
        textOf: (personId) => baseTexts.get(personId) ?? '',
        format,
      });
    for (const [id, label] of labels) {
      used.add(comparable(label));
      result.set(id, label);
    }
  }

  return result;
}

/** What isolates a value in text of the other direction, which no one typed. */
const ISOLATES = /[\u2066-\u2069]/g;

/** A name as text shows it: without isolates, its spaces closed up. */
const asShown = (text: string) =>
  text.replace(ISOLATES, '').replace(/\s+/g, ' ').trim();

/**
 * The words that name each person, by person id, for wherever only words
 * can tell people apart: what a screen reader reads out for their symbol,
 * and the panel titles, connect hints and confirmations that name them.
 * The participant is "You". Everyone else starts from `spoken`: their node
 * type's Label, or where that is blank their name or the words that stand in
 * for it (`usePedigreeLabels`).
 *
 * A name that is spoken exactly as the participant typed it is never altered
 * or added to, even when two relatives were given the same one. Everyone else
 * who shares their text with someone (two people whose Label shows only
 * initials, or a relative being added, called by the relation chosen) is told
 * apart as unnamed people are: by one relative of the same kind for each
 * (their partner, then a child, then a parent, then a sibling, named by
 * that relative's own text), the first kind that separates them all, or
 * else by number in the order they were added. A text that no one else shares
 * is kept as it is. Nothing here is saved.
 */
export function distinctNames(
  family: Family,
  spoken: ReadonlyMap<string, string>,
  format: LabelFormat,
  words: PedigreeWords,
): Map<string, string> {
  const comparable = (text: string) =>
    comparableIn(format.locale)(text.replace(ISOLATES, ''));
  const labels = new Map(spoken);
  for (const person of family.people) {
    if (person.isEgo) labels.set(person.id, words.you);
  }
  const result = new Map(labels);
  const used = new Set([...labels.values()].map(comparable));
  // The texts that stay as they are, whoever else shares them.
  const kept = new Set<string>();
  const groups = new Map<string, Person[]>();
  for (const person of family.people) {
    const label = labels.get(person.id);
    if (label === undefined) continue;
    const key = comparable(label);
    if (
      person.isEgo ||
      (person.name !== undefined && asShown(label) === asShown(person.name))
    ) {
      kept.add(key);
      continue;
    }
    groups.set(key, [...(groups.get(key) ?? []), person]);
  }

  const qualified = (
    personId: string,
    relative: Person,
    qualifier: Qualifier,
  ): string | undefined => {
    const name = labels.get(relative.id);
    if (name === undefined) return undefined;
    return words.text(words.wording.generatedLabelOf, {
      relation: QUALIFIER_RELATION[qualifier],
      isYou: relative.isEgo,
      term: labels.get(personId) ?? '',
      name: relative.isEgo ? '' : name,
    });
  };

  for (const [key, members] of groups) {
    if (members.length < 2 && !kept.has(key)) continue;
    const told =
      throughRelatives(members, { family, used, comparable, qualified }) ??
      byNumber(members, {
        used,
        comparable,
        textOf: (personId) => labels.get(personId) ?? '',
        format,
      });
    for (const [id, text] of told) {
      used.add(comparable(text));
      result.set(id, text);
    }
  }
  return result;
}
