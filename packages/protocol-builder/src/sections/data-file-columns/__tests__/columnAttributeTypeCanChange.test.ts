import { describe, expect, it } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';

import type { CodebookSubject } from '../../../codebook/editing.ts';
import { protocolContextFromSections } from '../../../protocol-context.ts';
import {
  fixtureProtocolSections,
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../../testing/protocolFixture.ts';
import { testId, testVariableId } from '../../../testing/testId.ts';
import {
  type ColumnMappingPlace,
  columnAttributeTypeCanChange,
} from '../useColumnMapping.ts';

const PERSON_TYPE = fixtureTypeId('node', 'person');
const PERSON: CodebookSubject = { entity: 'node', type: PERSON_TYPE };
const OWNER = { entity: 'node', typeName: 'person' } as const;
const NAME = fixtureVariableId(OWNER, 'name');
const AGE = fixtureVariableId(OWNER, 'age');
const RELATIONSHIP = fixtureVariableId(OWNER, 'relationship_to_ego');
const CONTACT_TYPE = fixtureVariableId(OWNER, 'contactType');

/** The fixture's roster stage, which maps `name` and `age` of its file. */
const ROSTER = fixtureStageId('name-generator-roster-1');
const ROSTER_FILE = 'roster_data';
/** The fixture's Name Generator, which has no side panels. */
const NAME_GENERATOR = fixtureStageId('name-generator-1');
const OTHER_FILE = 'other_file';
const PANEL_A = testId('panel a');
const PANEL_B = testId('panel b');

/**
 * Attributes as the 8→9 migration creates them for the columns that the
 * codebook does not declare: named after the column's heading, of the type
 * inferred from its values, and with nothing else.
 */
const SCHOOL = testVariableId('migrated school');
const NICKNAME = testVariableId('migrated nickname');
const LABEL_COUNT = testVariableId('migrated label count');
const SECRET = testVariableId('unused secret');

const PERSON_SECTION = sectionId({ kind: 'codebookNode', typeId: PERSON_TYPE });
const ROSTER_SECTION = sectionId({ kind: 'stage', stageId: ROSTER });
const NAME_GENERATOR_SECTION = sectionId({
  kind: 'stage',
  stageId: NAME_GENERATOR,
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const recordOf = (value: unknown): Record<string, unknown> =>
  isRecord(value) ? value : {};

const listOf = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];

type Change = (section: SectionDoc) => SectionDoc;
const unchanged: Change = (section) => section;

/** A side panel of the Name Generator that lists `file`. */
const panel = (
  id: string,
  file: string,
  mapping: readonly Readonly<{ column: string; variable: string }>[],
) => ({
  id,
  title: { 'en-US': 'People from a file' },
  dataSource: file,
  columnMapping: mapping,
});

/**
 * The fixture protocol with the migrated attributes and an encrypted
 * attribute that nothing uses, and the roster stage mapping its `school`,
 * `nickname` and `label_count` columns to the migrated attributes and
 * showing `school` on the roster's cards. `changes` change the person type,
 * the roster stage and the Name Generator further.
 */
const protocolWith = (
  changes: Partial<
    Readonly<{ person: Change; roster: Change; nameGenerator: Change }>
  > = {},
) => {
  const {
    person: changePerson = unchanged,
    roster: changeRoster = unchanged,
    nameGenerator: changeNameGenerator = unchanged,
  } = changes;
  const sections: Record<string, SectionDoc> = { ...fixtureProtocolSections() };
  const person = sections[PERSON_SECTION] ?? {};
  sections[PERSON_SECTION] = changePerson({
    ...person,
    variables: {
      ...recordOf(person.variables),
      [SCHOOL]: { name: 'school', type: 'text' },
      [NICKNAME]: { name: 'nickname', type: 'text' },
      [LABEL_COUNT]: { name: 'label_count', type: 'number' },
      [SECRET]: { name: 'secret', type: 'text', encrypted: true },
    },
  });
  const stage = sections[ROSTER_SECTION] ?? {};
  const cardOptions = recordOf(stage.cardOptions);
  sections[ROSTER_SECTION] = changeRoster({
    ...stage,
    columnMapping: [
      ...listOf(stage.columnMapping),
      { column: 'school', variable: SCHOOL },
      { column: 'nickname', variable: NICKNAME },
      { column: 'label_count', variable: LABEL_COUNT },
    ],
    cardOptions: {
      ...cardOptions,
      additionalProperties: [
        ...listOf(cardOptions.additionalProperties),
        {
          id: testId('card-school'),
          label: { 'en-US': 'School' },
          variable: SCHOOL,
        },
      ],
    },
  });
  sections[NAME_GENERATOR_SECTION] = changeNameGenerator(
    sections[NAME_GENERATOR_SECTION] ?? {},
  );
  const context = protocolContextFromSections(sections);
  // A stage or node type that the schema refuses would be left out of the
  // protocol, and its uses with it, so each test would pass for the wrong
  // reason.
  const stageIds = context.orderedStages.map(({ id }) => id);
  expect(stageIds).toContain(ROSTER);
  expect(stageIds).toContain(NAME_GENERATOR);
  expect(context.codebook.node?.[PERSON_TYPE]?.variables?.[SCHOOL]).toEqual({
    name: 'school',
    type: 'text',
  });
  return context;
};

const ROSTER_MAPPING: ColumnMappingPlace = {
  stageId: ROSTER,
  owner: { kind: 'stage' },
  resourceId: ROSTER_FILE,
};

const panelMapping = (
  panelId: string | undefined,
  resourceId: string,
): ColumnMappingPlace => ({
  stageId: NAME_GENERATOR,
  owner: { kind: 'panel', panelId },
  resourceId,
});

/** The Name Generator with `panels`. */
const withPanels =
  (...panels: readonly unknown[]): Change =>
  (stage) => ({ ...stage, panels });

describe('columnAttributeTypeCanChange', () => {
  it('offers to change the type of an attribute that only the stage’s column mapping and roster settings use', () => {
    const canChange = columnAttributeTypeCanChange(
      protocolWith(),
      PERSON,
      ROSTER_MAPPING,
    );
    // Created by the migration, mapped and shown on the roster's cards.
    expect(canChange(SCHOOL, 'school')).toBe(true);
    // Mapped, and used by the roster's card, sort and search settings.
    expect(canChange(AGE, 'age')).toBe(true);
  });

  it('gives the same answer each time the protocol is read', () => {
    const answers = () => {
      const canChange = columnAttributeTypeCanChange(
        protocolWith(),
        PERSON,
        ROSTER_MAPPING,
      );
      return [SCHOOL, AGE, NAME, NICKNAME].map((id) => canChange(id, 'x'));
    };
    expect(answers()).toEqual(answers());
  });

  it('does not offer it for an attribute that a form asks', () => {
    const canChange = columnAttributeTypeCanChange(
      protocolWith(),
      PERSON,
      ROSTER_MAPPING,
    );
    // Asked by a name generator's form, and mapped by the roster.
    expect(canChange(NAME, 'name')).toBe(false);
    // Asked by an alter form, and mapped by nothing.
    expect(canChange(RELATIONSHIP, 'relationship')).toBe(false);
  });

  it('does not offer it for an attribute that the starting Label finds, or would find as a Text attribute', () => {
    const canChange = columnAttributeTypeCanChange(
      protocolWith(),
      PERSON,
      ROSTER_MAPPING,
    );
    // The starting Label shows "nickname" when `name` has no answer.
    expect(canChange(NICKNAME, 'nickname')).toBe(false);
    // As a Text attribute, "label_count" would be found by the "label"
    // search, and could become what the nodes are called.
    expect(canChange(LABEL_COUNT, 'label_count')).toBe(false);
  });

  it('offers it for those attributes when the node type’s own Label finds no attribute', () => {
    const canChange = columnAttributeTypeCanChange(
      protocolWith({
        person: (section) => ({ ...section, label: { 'en-US': 'A person' } }),
      }),
      PERSON,
      ROSTER_MAPPING,
    );
    expect(canChange(NICKNAME, 'nickname')).toBe(true);
    expect(canChange(LABEL_COUNT, 'label_count')).toBe(true);
  });

  it('does not offer it for an attribute that a stage’s Find attribute finds', () => {
    const canChange = columnAttributeTypeCanChange(
      protocolWith({
        person: (section) => ({ ...section, label: { 'en-US': 'A person' } }),
        nameGenerator: (stage) => ({
          ...stage,
          functions: {
            [testId('find school')]: {
              function: 'findAttribute',
              about: 'node',
              search: { pattern: '^sch' },
            },
          },
        }),
      }),
      PERSON,
      ROSTER_MAPPING,
    );
    expect(canChange(SCHOOL, 'school')).toBe(false);
    expect(canChange(NICKNAME, 'nickname')).toBe(true);
  });

  it('offers it where another stage maps the same column of the same data file to the attribute', () => {
    const protocol = protocolWith({
      nameGenerator: withPanels(
        panel(PANEL_A, ROSTER_FILE, [{ column: 'school', variable: SCHOOL }]),
      ),
    });
    expect(
      columnAttributeTypeCanChange(
        protocol,
        PERSON,
        ROSTER_MAPPING,
      )(SCHOOL, 'school'),
    ).toBe(true);
    expect(
      columnAttributeTypeCanChange(
        protocol,
        PERSON,
        panelMapping(PANEL_A, ROSTER_FILE),
      )(SCHOOL, 'school'),
    ).toBe(true);
    // A mapping being made of another column of the file to the attribute.
    expect(
      columnAttributeTypeCanChange(
        protocol,
        PERSON,
        panelMapping(PANEL_A, ROSTER_FILE),
      )(SCHOOL, 'nickname'),
    ).toBe(false);
    // Outside a stage editor, both stages' mappings are other mappings.
    const outside = columnAttributeTypeCanChange(protocol, PERSON, {
      stageId: undefined,
      owner: { kind: 'stage' },
      resourceId: ROSTER_FILE,
    });
    expect(outside(SCHOOL, 'school')).toBe(true);
    expect(outside(SCHOOL, 'nickname')).toBe(false);
  });

  it('does not offer it where another stage maps a column of another data file to the attribute', () => {
    const protocol = protocolWith({
      nameGenerator: withPanels(
        panel(PANEL_A, OTHER_FILE, [{ column: 'school', variable: SCHOOL }]),
      ),
    });
    expect(
      columnAttributeTypeCanChange(
        protocol,
        PERSON,
        ROSTER_MAPPING,
      )(SCHOOL, 'school'),
    ).toBe(false);
    expect(
      columnAttributeTypeCanChange(
        protocol,
        PERSON,
        ROSTER_MAPPING,
      )(AGE, 'age'),
    ).toBe(true);
  });

  it('does not offer it in one side panel where another panel of the stage maps a column of another data file to the attribute', () => {
    const notes = testVariableId('panel notes');
    const protocol = protocolWith({
      person: (section) => ({
        ...section,
        variables: {
          ...recordOf(section.variables),
          [notes]: { name: 'notes', type: 'text' },
        },
      }),
      nameGenerator: withPanels(
        panel(PANEL_A, ROSTER_FILE, [{ column: 'email', variable: notes }]),
        panel(PANEL_B, OTHER_FILE, [{ column: 'notes', variable: notes }]),
      ),
    });
    expect(
      columnAttributeTypeCanChange(
        protocol,
        PERSON,
        panelMapping(PANEL_A, ROSTER_FILE),
      )(notes, 'email'),
    ).toBe(false);
    expect(
      columnAttributeTypeCanChange(
        protocol,
        PERSON,
        panelMapping(PANEL_B, OTHER_FILE),
      )(notes, 'notes'),
    ).toBe(false);
    // A panel that has not been saved yet is neither of them.
    expect(
      columnAttributeTypeCanChange(
        protocol,
        PERSON,
        panelMapping(undefined, ROSTER_FILE),
      )(notes, 'email'),
    ).toBe(false);
  });

  it('does not offer it for an attribute that the stage’s own skip logic uses', () => {
    const canChange = columnAttributeTypeCanChange(
      protocolWith({
        roster: (stage) => ({
          ...stage,
          skipLogic: {
            action: 'SHOW',
            filter: {
              rules: [
                {
                  id: testId('rule-school'),
                  type: 'node',
                  options: {
                    type: PERSON_TYPE,
                    attribute: SCHOOL,
                    operator: 'CONTAINS',
                    value: 'Am',
                  },
                },
              ],
            },
          },
        }),
      }),
      PERSON,
      ROSTER_MAPPING,
    );
    // A text operator, which a number attribute would not accept.
    expect(canChange(SCHOOL, 'school')).toBe(false);
    expect(canChange(AGE, 'age')).toBe(true);
  });

  it('does not offer it for a type that a column cannot be given, or for an encrypted attribute', () => {
    const canChange = columnAttributeTypeCanChange(
      protocolWith(),
      PERSON,
      ROSTER_MAPPING,
    );
    expect(canChange(CONTACT_TYPE, 'contactType')).toBe(false);
    expect(canChange(SECRET, 'secret')).toBe(false);
  });
});
