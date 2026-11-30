import { dynamicValueNamesIn } from '../localization/dynamicValueMessages.ts';
import {
  type DynamicAttributeOwner,
  dynamicAttributesShownBy,
  LABEL_DEFINITION_KEY,
} from '../schemas/9/dynamic-attributes.ts';
import {
  dynamicValueNameFor,
  parseDynamicValueName,
} from '../schemas/9/dynamic-value-names.ts';
import { isOwnTextOf, type TextPlace } from './textPlace.ts';

type TextHit = Readonly<{
  place: TextPlace;
  value: Readonly<Record<string, string>>;
}>;

/**
 * The key, among the owner's definitions, of the definition that `name`
 * names: for a codebook entity type (`owner.self`), its own Label
 * (`<self>_label`) or dynamic attribute (`<self>_dynamic_<id>`); for a stage
 * (LEGACY(W3-E)), its own dynamic attribute (`dynamic_<id>`).
 */
const definitionKeyOf = (
  name: string,
  owner: DynamicAttributeOwner | undefined,
): string | undefined => {
  const parsed = parseDynamicValueName(name);
  if (parsed?.kind === 'dynamicAttribute') {
    return parsed.role === owner?.self ? parsed.id : undefined;
  }
  return parsed?.kind === 'label' &&
    owner?.self !== undefined &&
    parsed.role === owner.self
    ? LABEL_DEFINITION_KEY
    : undefined;
};

/** The name by which the owner's text names its definition `key`. */
const nameOfDefinition = (
  key: string,
  owner: DynamicAttributeOwner | undefined,
): string => {
  const self = owner?.self;
  if (self === undefined) {
    return dynamicValueNameFor({ kind: 'dynamicAttribute', id: key });
  }
  return key === LABEL_DEFINITION_KEY && self !== 'ego' && self !== 'edge'
    ? dynamicValueNameFor({ kind: 'label', role: self })
    : dynamicValueNameFor({ kind: 'dynamicAttribute', role: self, id: key });
};

/**
 * The value names that the text of the owner at `owner` uses, in any
 * language: every one of its localized strings (`hits`, as
 * `collectLocalizedStrings` finds them) except the wording of its own dynamic
 * attributes (`isOwnTextOf`), and the dynamic attributes of `dynamicAttributes`
 * (the owner's) that the wording of those it names shows, directly or through
 * others (`dynamicAttributesShownBy`). What counts a dynamic attribute as used, both
 * for the check that refuses an unused one and for the save that leaves one
 * out.
 *
 * `definitionOwner` says how the owner's text names its definitions: by the
 * role of a codebook entity type (`<self>_dynamic_<id>`, `<self>_label`), or,
 * absent, as a stage's (LEGACY(W3-E): `dynamic_<id>`). The definitions shown
 * through others are added by the names that the owner's text would use.
 */
export const ownTextNames = (
  hits: readonly TextHit[],
  owner: readonly (string | number)[],
  dynamicAttributes: Readonly<Record<string, unknown>> = {},
  definitionOwner?: DynamicAttributeOwner,
): Set<string> => {
  const names = new Set<string>();
  for (const hit of hits) {
    if (!isOwnTextOf(hit.place, owner)) continue;
    for (const message of Object.values(hit.value)) {
      for (const name of dynamicValueNamesIn(message)) names.add(name);
    }
  }
  // A dynamic attribute that the wording of one the text shows shows is
  // shown too, through it.
  for (const name of names) {
    const key = definitionKeyOf(name, definitionOwner);
    if (key === undefined) continue;
    for (const id of dynamicAttributesShownBy(
      key,
      dynamicAttributes,
      definitionOwner,
    )) {
      names.add(nameOfDefinition(id, definitionOwner));
    }
  }
  return names;
};
