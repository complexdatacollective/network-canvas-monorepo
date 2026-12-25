import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { getEntityAttributeReferenceDescriptor } from '../../schemas/9/entity-attribute-reference.ts';
import { CurrentProtocolSchema } from '../../schemas/index.ts';

// Count every meta-tagged node reachable by the same traversal the extractor uses.
const countTagged = (
  schema: z.ZodType,
  seen = new Set<z.ZodType>(),
): number => {
  if (seen.has(schema)) return 0;
  seen.add(schema);
  let count = getEntityAttributeReferenceDescriptor(schema) ? 1 : 0;
  const countChild = (child: unknown): number =>
    child instanceof z.ZodType ? countTagged(child, seen) : 0;
  if (
    schema instanceof z.ZodOptional ||
    schema instanceof z.ZodNullable ||
    schema instanceof z.ZodDefault
  ) {
    count += countChild(schema.unwrap());
  } else if (schema instanceof z.ZodPipe) {
    // Mirror the extractor: a pipe is peeled to its input side, so tags in a
    // pipe's narrowing output union are intentionally not counted.
    count += countChild(schema.in);
  } else if (schema instanceof z.ZodObject) {
    for (const child of Object.values(schema.shape)) {
      count += countChild(child);
    }
  } else if (schema instanceof z.ZodArray) {
    count += countChild(schema.element);
  } else if (schema instanceof z.ZodRecord) {
    count += countChild(schema.valueType);
  } else if (schema instanceof z.ZodUnion) {
    for (const opt of schema.options) count += countChild(opt);
  }
  return count;
};

// Update this number deliberately when adding/removing a tagged field.
// Merged total: main's NetworkComposer reference fields, plus the pedigree's
// person attributes (name, gender identity, sex assigned at birth, ego) and
// relationship attributes (kind, gestational carrier, current partner) and
// completeness attribute (relatives not recorded) and each nomination
// prompt's boolean `variable` — and NarrativePedigree diseases[].attribute,
// plus the two node shape-mapping `variable` fields (discrete and breakpoints arms), plus
// #1392's existence-unchecked shared sort rule `property` (SortRuleSchema,
// reached by every prompt-level sort order), the roster's stage-level sort
// rule `property` (RosterSortOrderSchema) and its three card, sort and search
// fields (cardOptions.additionalProperties[].variable,
// sortOptions.sortableProperties[].variable, searchOptions.matchProperties[]),
// each an attribute that a column is mapped to, plus the column mapping's
// `variable` (ColumnMappingSchema, shared by NameGeneratorRoster stages and
// data-file panels, so counted once).
// It counts the Sociogram prompt highlight's per-type entry `variable`
// (`highlightAttributeSchema`, the boolean a tap writes for that node type).
// The per-prompt Sociogram highlight it replaced is no longer counted: that
// was one tag instance, the `variable` of `sociogramHighlightSchema`'s loose
// input shape (`highlightVariableReference`; the two narrowed union branches
// behind its transform reused the same instance and were never counted), so
// the total is unchanged.
// The Sociogram, Narrative preset and Network Composer layout fields name a
// layout (`layoutReference`), not an attribute, so they are not counted.
// It counts the typed sort rule `property` (NodeTypeSortRuleSchema, a sort
// key of the node type its rule names), reached by Sociogram prompts; the
// shared sort rule stays in use by the bins.
// A Narrative highlight entry's per-type `variable` (`highlightAttributeSchema`
// without the writer usage, since a Narrative only shows it) replaced the
// preset highlight's single `variable`, so the total is unchanged.
// The value is verified against the runtime count computed below.
const EXPECTED_TAGGED_FIELD_COUNT = 41;

// Every slot an interface owns outright, and every slot whose OPTION SET it
// owns, and every slot whose option LIST a stage manages. All drive
// protocol-level rules and Architect's pickers/option editors, so adding a
// structural slot without listing it here — or listing one that no longer
// exists — fails.
const EXPECTED_EXCLUSIVE_SLOTS = [
  'familyPedigree.completeness.relativesNotRecordedAttribute',
  'familyPedigree.edgeConfiguration.currentPartnerAttribute',
  'familyPedigree.edgeConfiguration.gestationalCarrierAttribute',
  'familyPedigree.edgeConfiguration.kindAttribute',
  'familyPedigree.nodeConfiguration.egoAttribute',
  'familyPedigree.nodeConfiguration.relationshipToParticipantAttribute',
];

const EXPECTED_OWNED_OPTION_SETS = [
  'pedigreeRelationship',
  'pedigreeRelationshipToParticipant',
  'pedigreeRelativesNotRecorded',
  'pedigreeSexAssignedAtBirth',
];

const EXPECTED_STAGE_MANAGED_OPTION_OWNERS = [
  'the kinship words each option takes',
];

// The descriptors themselves, by the same traversal as countTagged.
const collectDescriptors = (
  schema: z.ZodType,
  seen = new Set<z.ZodType>(),
): NonNullable<ReturnType<typeof getEntityAttributeReferenceDescriptor>>[] => {
  if (seen.has(schema)) return [];
  seen.add(schema);
  const descriptor = getEntityAttributeReferenceDescriptor(schema);
  const found = descriptor ? [descriptor] : [];
  const fromChild = (child: unknown) =>
    child instanceof z.ZodType ? collectDescriptors(child, seen) : [];
  if (
    schema instanceof z.ZodOptional ||
    schema instanceof z.ZodNullable ||
    schema instanceof z.ZodDefault
  ) {
    found.push(...fromChild(schema.unwrap()));
  } else if (schema instanceof z.ZodPipe) {
    found.push(...fromChild(schema.in));
  } else if (schema instanceof z.ZodObject) {
    for (const child of Object.values(schema.shape)) {
      found.push(...fromChild(child));
    }
  } else if (schema instanceof z.ZodArray) {
    found.push(...fromChild(schema.element));
  } else if (schema instanceof z.ZodRecord) {
    found.push(...fromChild(schema.valueType));
  } else if (schema instanceof z.ZodUnion) {
    for (const opt of schema.options) found.push(...fromChild(opt));
  }
  return found;
};

describe('entity-attribute reference coverage', () => {
  it('has tagged the expected number of reference fields', () => {
    expect(countTagged(CurrentProtocolSchema)).toBe(
      EXPECTED_TAGGED_FIELD_COUNT,
    );
  });

  it('declares exactly the expected interface-owned structural slots', () => {
    const slots = collectDescriptors(CurrentProtocolSchema)
      .map((descriptor) => descriptor.exclusive?.slot)
      .filter((slot): slot is string => slot !== undefined);
    expect([...new Set(slots)].toSorted()).toEqual(EXPECTED_EXCLUSIVE_SLOTS);
  });

  it('gives every exclusive slot a researcher-facing owner description', () => {
    for (const descriptor of collectDescriptors(CurrentProtocolSchema)) {
      if (!descriptor.exclusive) continue;
      expect(descriptor.exclusive.owner.length).toBeGreaterThan(0);
    }
  });

  // `existence: 'unchecked'` buys usage detection at the price of validation:
  // a reference tagged this way can name a variable that does not exist and
  // nothing will say so. It is correct for exactly one thing — a prompt's
  // sort key — and downgrading a real reference to it would silently disable
  // existence checking for that field.
  it('leaves existence checking on for all but the prompt sort key', () => {
    const unchecked = collectDescriptors(CurrentProtocolSchema).filter(
      (descriptor) => descriptor.existence === 'unchecked',
    );
    // The typed sort rule `property` and the shared sort rule `property`.
    // Only the typed sort rule of a stage showing several types admits a magic
    // key, the node type key.
    expect(unchecked.map((descriptor) => descriptor.ignoreValues)).toEqual([
      ['@type'],
      undefined,
    ]);
  });

  // A field that can name a dynamic attribute and does not say so hides that
  // use, so that a dynamic attribute in use could be deleted.
  it('lets a rule and every sort rule name a dynamic attribute, and no other field', () => {
    const subjects = collectDescriptors(CurrentProtocolSchema).flatMap(
      ({ dynamicAttributes, subject }) =>
        dynamicAttributes === true ? [subject] : [],
    );
    expect(subjects).toHaveLength(4);
    expect(subjects).toEqual(
      expect.arrayContaining([
        'filterRule',
        // The sort rules of the bins, and of a roster.
        'stageSubject',
        { sibling: 'type', entity: 'node' },
      ]),
    );
  });

  it('declares exactly the expected interface-owned option sets', () => {
    const sets = collectDescriptors(CurrentProtocolSchema)
      .map((descriptor) => descriptor.ownedOptions)
      .filter((set) => set !== undefined);
    expect([...new Set(sets)].toSorted()).toEqual(EXPECTED_OWNED_OPTION_SETS);
  });

  it('declares exactly the expected stage-managed option lists', () => {
    const owners = collectDescriptors(CurrentProtocolSchema)
      .map((descriptor) => descriptor.stageManagedOptions?.owner)
      .filter((owner): owner is string => owner !== undefined);
    expect([...new Set(owners)].toSorted()).toEqual(
      EXPECTED_STAGE_MANAGED_OPTION_OWNERS,
    );
  });

  // Managing a variable's options is not owning the variable: other stages
  // stay free to write it, so no stage-managed slot may also be exclusive, and
  // none may claim an interface-owned fixed option set.
  it('keeps stage-managed options independent of exclusivity and fixed sets', () => {
    for (const descriptor of collectDescriptors(CurrentProtocolSchema)) {
      if (!descriptor.stageManagedOptions) continue;
      expect(descriptor.exclusive).toBeUndefined();
      expect(descriptor.ownedOptions).toBeUndefined();
    }
  });
});
