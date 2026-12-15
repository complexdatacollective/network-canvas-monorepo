import { describe, expect, it } from 'vitest';

import { withFinishStage } from '../../../__tests__/finishStage.ts';
import {
  MigrationContentRefusedError,
  MigrationResultInvalidError,
} from '../../../migration/errors.ts';
import { migrateProtocol } from '../../../migration/migrate-protocol.ts';
import { createBaseProtocol } from '../../../utils/test-utils.ts';
import validateProtocol from '../../../validation/validate-protocol.ts';
import { asSchema8Protocol } from './schema-8-protocol.ts';

// Built from code points so that no such character sits in this source.
const bell = String.fromCharCode(0x7);
const control = String.fromCharCode(0x1);
const loneSurrogate = String.fromCharCode(0xd800);
const nonCharacter = String.fromCharCode(0xffff);

type Protocol = ReturnType<typeof createBaseProtocol>;

/** The base protocol, changed by `edit`, as schema 8 stored it. */
const schema8 = (edit: (protocol: Protocol) => void = () => undefined) => {
  const protocol = createBaseProtocol();
  edit(protocol);
  return asSchema8Protocol(protocol);
};

const migrate = (document: unknown) => migrateProtocol(document, 9);

type Named = { readonly name: string; readonly variables?: object };

const variableNames = (owner: { readonly variables?: object } | undefined) =>
  Object.values(owner?.variables ?? {}).map(({ name }: Named) => name);

/**
 * Every name in a codebook: each type's name with its attributes' names, and
 * the ego's attributes' names. The migration gives each type and attribute a
 * new id, so they are found by name.
 */
const codebookNames = ({ codebook }: ReturnType<typeof migrate>) => ({
  node: Object.values(codebook.node ?? {}).map((type: Named) => [
    type.name,
    variableNames(type),
  ]),
  edge: Object.values(codebook.edge ?? {}).map((type: Named) => [
    type.name,
    variableNames(type),
  ]),
  ego: variableNames(codebook.ego),
  layouts: Object.values(codebook.layouts ?? {}).map(
    (layout: Named) => layout.name,
  ),
});

const refusalOf = (document: unknown): unknown => {
  try {
    migrateProtocol(document, 9);
  } catch (error) {
    return error;
  }
  return undefined;
};

/** What refuses `protocol` as schema 9, even while it is being written. */
const draftIssues = async (protocol: unknown) => {
  const result = await validateProtocol(protocol, { draft: true });
  return result.success ? [] : result.error.issues;
};

/** A valid schema 9 protocol named `name`. */
const named = (name: string) =>
  withFinishStage({ ...createBaseProtocol(), name });

describe("a schema 9 protocol's name", () => {
  it('may be in any script, and may contain a tab', async () => {
    expect(await draftIssues(named('Étude des réseaux'))).toEqual([]);
    expect(await draftIssues(named('Wave\t2'))).toEqual([]);
  });

  it.each([
    ['a control character', `Friendship${bell} study`],
    ['a lone surrogate', `Friendship${loneSurrogate} study`],
    ['U+FFFF', `Friendship study${nonCharacter}`],
  ])('may not contain %s', async (_description, name) => {
    expect(await draftIssues(named(name))).toEqual([
      expect.objectContaining({
        path: ['name'],
        message:
          'A protocol name cannot contain a character that a GraphML file cannot store: a control character other than a tab or a line break, a lone surrogate, U+FFFE or U+FFFF',
      }),
    ]);
  });

  it('may not be empty', async () => {
    expect(await draftIssues(named(''))).toEqual([
      expect.objectContaining({
        path: ['name'],
        message: 'A protocol name cannot be empty',
      }),
    ]);
  });
});

describe('the migration from schema 8 to schema 9', () => {
  it('removes characters that XML cannot store from every name that GraphML files contain', () => {
    const migrated = migrate(
      schema8((protocol) => {
        protocol.name = `Friend${bell}ship study${nonCharacter}`;
        protocol.codebook.node.person.name = `Per${control}son`;
        protocol.codebook.node.person.variables.age.name = `A${loneSurrogate}ge`;
        protocol.codebook.edge.knows.name = `Kno${bell}ws`;
        protocol.codebook.edge.knows.variables.duration.name = `Dura${control}tion`;
        protocol.codebook.ego.variables.egoAge.name = `Ego${bell}Age`;
        protocol.codebook.layouts.layoutPosition.name = `Layout${control}_Position`;
      }),
    );

    expect(migrated.name).toBe('Friendship study');
    expect(codebookNames(migrated)).toEqual({
      node: [
        ['Person', ['Name', 'Age', 'Category', 'Relationship_Strength']],
        ['Colleague', ['Name', 'Department']],
      ],
      edge: [
        ['Knows', ['Closeness', 'Duration']],
        ['Collaborates', ['Frequency']],
      ],
      ego: ['EgoName', 'EgoAge'],
      layouts: ['Layout_Position'],
    });
  });

  it('changes nothing else in a name', () => {
    const migrated = migrate(
      schema8((protocol) => {
        protocol.name = `  Étude\tdes réseaux${bell} `;
      }),
    );

    expect(migrated.name).toBe('  Étude\tdes réseaux ');
  });

  it("leaves a protocol's name empty when it had nothing else, and refuses it there", () => {
    const refusal = refusalOf(
      schema8((protocol) => {
        protocol.name = `${bell}${control}`;
      }),
    );

    expect(refusal).toBeInstanceOf(MigrationContentRefusedError);
    expect(
      refusal instanceof MigrationContentRefusedError ? refusal.problems : [],
    ).toEqual([
      {
        path: ['name'],
        place: "The protocol's name",
        message: 'A protocol name cannot be empty',
      },
    ]);
  });

  it.each([
    [
      'a node type',
      (protocol: Protocol) => {
        protocol.codebook.node.person.name = bell;
      },
      'Node type with no name',
    ],
    [
      'an attribute',
      (protocol: Protocol) => {
        protocol.codebook.edge.knows.variables.duration.name = control;
      },
      'Edge type “Knows”, an attribute with no name',
    ],
  ])(
    'leaves the name of %s empty when it had nothing else, and refuses it there',
    (_description, edit, place) => {
      const refusal = refusalOf(schema8(edit));

      expect(refusal).toBeInstanceOf(MigrationContentRefusedError);
      expect(
        refusal instanceof MigrationContentRefusedError ? refusal.problems : [],
      ).toEqual([expect.objectContaining({ place })]);
    },
  );

  // Two names that differed only by an invisible character would be the
  // same name. The migration does not rename either: the protocol is refused,
  // as it is when it already had two attributes with one name.
  it('refuses two attributes of one type whose names become the same', () => {
    const refusal = refusalOf(
      schema8((protocol) => {
        protocol.codebook.node.person.variables.age.name = `Name${bell}`;
      }),
    );

    expect(refusal).toBeInstanceOf(MigrationResultInvalidError);
    expect(refusal).not.toBeInstanceOf(MigrationContentRefusedError);
    expect(
      refusal instanceof MigrationResultInvalidError ? refusal.issues : [],
    ).toEqual([
      expect.objectContaining({ message: 'Duplicate attribute name "Name"' }),
    ]);
  });

  it('refuses two types whose names become the same', () => {
    const refusal = refusalOf(
      schema8((protocol) => {
        protocol.codebook.edge.knows.name = `Person${control}`;
      }),
    );

    expect(refusal).toBeInstanceOf(MigrationResultInvalidError);
    expect(
      refusal instanceof MigrationResultInvalidError ? refusal.issues : [],
    ).toEqual([
      expect.objectContaining({
        message:
          'Two node or edge types are called "Person". Each type needs a name of its own.',
      }),
    ]);
  });

  it('keeps attributes of different types that now share a name', () => {
    const migrated = migrate(
      schema8((protocol) => {
        protocol.codebook.node.colleague.variables.department.name = `Age${bell}`;
      }),
    );

    expect(codebookNames(migrated).node).toEqual([
      ['Person', ['Name', 'Age', 'Category', 'Relationship_Strength']],
      ['Colleague', ['Name', 'Age']],
    ]);
  });
});
