import { describe, expect, it } from 'vitest';

import {
  MigrationResourceError,
  migrateProtocol,
} from '@codaco/protocol-validation';
import schema8Protocol from '@codaco/protocols/e2e/release-smoke-schema8/protocol.json';
import { ensureError } from '@codaco/shared-consts';

import { readMessage } from '../../testing/i18n.ts';
import { describeMigrationFailure } from '../describeMigrationFailure.ts';

/**
 * The failure this exists for: two attributes on one entity carry the SAME
 * name. Schema 8 rejects that, `migrateProtocol` re-validates and throws, and
 * the researcher used to see only "Protocol migration failed." — an instrument
 * that will not open, with no way forward.
 *
 * Exactly the same name, not two spellings of one: the schema compares names
 * exactly (see `findDuplicateName`, which documents why it must not fold), so
 * `name` and `NAME` are two different attributes and a protocol holding both
 * opens normally.
 */
const duplicateNameError = new Error(
  'Migration resulted in invalid protocol: Duplicate attribute name "Gender" at codebook.node.abc.variables',
);

const protocolWithCollision = {
  codebook: {
    node: {
      abc: {
        name: 'Person',
        variables: {
          v1: { name: 'Gender', type: 'text' },
          v2: { name: 'Gender', type: 'text' },
        },
      },
    },
  },
};

describe('describeMigrationFailure', () => {
  it('names the attribute and where it lives', () => {
    const { title, message } = describeMigrationFailure(
      duplicateNameError,
      protocolWithCollision,
    );

    expect(readMessage(title)).toBe('Two attributes share a name');
    expect(readMessage(message)).toContain('"Gender"');
    expect(readMessage(message)).toContain('"Person"');
  });

  it('names the attribute of a protocol that the migration itself refuses', () => {
    const protocol = structuredClone(schema8Protocol);
    const twice = {
      ...protocol,
      schemaVersion: 8 as const,
      codebook: {
        ...protocol.codebook,
        ego: {
          variables: {
            v1: { name: 'Gender', type: 'text' },
            v2: { name: 'Gender', type: 'text' },
          },
        },
      },
    };
    let error = new Error('Not refused');
    try {
      migrateProtocol(twice, 9, {
        dataFileColumns: {},
        suppliedAssetIds: Object.keys(protocol.assetManifest ?? {}),
      });
    } catch (thrown) {
      error = ensureError(thrown);
    }
    expect(readMessage(describeMigrationFailure(error, twice).message)).toMatch(
      /^Two attributes on the interviewee are both named "Gender"/,
    );
  });

  it('tells the researcher what to actually do', () => {
    const { message } = describeMigrationFailure(
      duplicateNameError,
      protocolWithCollision,
    );

    expect(readMessage(message)).toMatch(/rename one of them/i);
    // Never the bare sentence the researcher used to get.
    expect(readMessage(message)).not.toBe('Protocol migration failed.');
  });

  it('finds a collision on the interviewee', () => {
    const { message } = describeMigrationFailure(duplicateNameError, {
      codebook: {
        ego: {
          variables: {
            v1: { name: 'Gender', type: 'text' },
            v2: { name: 'Gender', type: 'text' },
          },
        },
      },
    });

    expect(readMessage(message)).toContain('the interviewee');
  });

  // The regression this pins: folding here would send the researcher looking
  // at entries the schema never objected to. `GENDER` is not part of the pair.
  it('does not point at names the schema treats as different', () => {
    const { message } = describeMigrationFailure(duplicateNameError, {
      codebook: {
        node: {
          abc: {
            name: 'Person',
            variables: {
              v1: { name: 'GENDER', type: 'text' },
              v2: { name: 'gender', type: 'text' },
            },
          },
        },
      },
    });

    // No entity is named, because no entity holds two attributes called
    // "Gender" — the case-variants are two different attributes.
    expect(readMessage(message)).not.toContain('"Person"');
    expect(readMessage(message)).toContain('"Gender"');
  });

  it('still names the attribute when the collision cannot be located', () => {
    const { title, message } = describeMigrationFailure(duplicateNameError, {});

    expect(readMessage(title)).toBe('Two attributes share a name');
    expect(readMessage(message)).toContain('"Gender"');
  });

  it('gives actionable guidance and retains the underlying diagnostic separately', () => {
    const { title, message, detail } = describeMigrationFailure(
      new Error('stages.3.prompts must contain at least 1 element'),
      protocolWithCollision,
    );

    expect(readMessage(title)).toBe('Failed to Open Protocol');
    expect(readMessage(message)).toBe(
      'This protocol could not be brought up to date. Open it in the version of Architect that created it, check its settings, and try again.',
    );
    expect(detail).toBe('stages.3.prompts must contain at least 1 element');
  });

  /**
   * A schema 8 protocol, refused as Architect's open path refuses it: by
   * `migrateProtocol`'s own error, described for the researcher.
   */
  const refusalOf = (
    change: (document: Record<string, unknown>) => void,
    notInArchive: readonly string[] = [],
  ) => {
    const document = structuredClone(schema8Protocol) as Record<
      string,
      unknown
    >;
    change(document);
    try {
      // As Architect migrates an archive that contains every file that the
      // protocol's resources list but those `notInArchive`.
      migrateProtocol(document, 9, {
        name: 'Refused',
        suppliedAssetIds: Object.keys(
          (document.assetManifest as Record<string, unknown> | undefined) ?? {},
        ).filter((id) => !notInArchive.includes(id)),
      });
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      return describeMigrationFailure(error, document);
    }
    throw new Error('The protocol was not refused');
  };

  // Network Canvas does not reword a label: it is what a participant chooses
  // between, so the researcher changes it where the protocol was made.
  it('names two options that read the same, and where to tell them apart', () => {
    const { title, message, detail } = refusalOf((document) => {
      const codebook = document.codebook as {
        ego?: { variables?: Record<string, unknown> };
      };
      codebook.ego = {
        ...codebook.ego,
        variables: {
          ...codebook.ego?.variables,
          closeness: {
            name: 'Closeness',
            type: 'categorical',
            options: [
              { label: 'Close', value: 'close' },
              { label: 'close ', value: 'near' },
            ],
          },
        },
      };
    });

    expect(readMessage(title)).toBe('Two options have the same label');
    expect(readMessage(message)).toBe(
      'Options 1 and 2 of the attribute “Closeness” have the same label: “Close” and “close ”. That was allowed when this protocol was made, but participants could not tell them apart. Open this protocol in the version of Architect that created it, give the options different labels, then open it here again.',
    );
    expect(detail).toContain('"Closeness"');
  });

  it('names a stage whose name is too long, and where to shorten it', () => {
    const name =
      'A welcome to everyone who takes part in this study today, and thanks for the hour you are giving us all';
    const { title, message } = refusalOf((document) => {
      const [first] = document.stages as Record<string, unknown>[];
      if (first) first.label = name;
    });

    expect(readMessage(title)).toBe('A stage name is too long');
    expect(readMessage(message)).toBe(
      `The stage name “${name}” is longer than 100 characters. That was allowed when this protocol was made, but a longer name does not fit where stage names are shown. Open this protocol in the version of Architect that created it, shorten the name, then open it here again.`,
    );
  });

  /** The fixture with a roster stage that reads the data file `roster.csv`. */
  const withRoster = (document: Record<string, unknown>) => {
    document.assetManifest = {
      ...(document.assetManifest as Record<string, unknown>),
      roster: {
        id: 'roster',
        type: 'network',
        name: 'roster.csv',
        source: 'roster.csv',
      },
    };
    const codebook = document.codebook as { node: Record<string, unknown> };
    const [type] = Object.keys(codebook.node);
    document.stages = [
      ...(document.stages as unknown[]),
      {
        id: 'roster-stage',
        type: 'NameGeneratorRoster',
        label: 'Classmates',
        subject: { entity: 'node', type },
        dataSource: 'roster',
        prompts: [{ id: 'roster-prompt', text: 'Who?' }],
      },
    ];
  };

  // Architect gives the migration the columns of each data file that it
  // reads; one that it could not find is refused, and the researcher adds it
  // where the protocol was made.
  it('names the stage and the file that is missing, and where to add it', () => {
    const { title, message, detail } = refusalOf(withRoster);

    expect(readMessage(title)).toBe('A file is missing');
    expect(readMessage(message)).toBe(
      "The stage “Classmates” uses the file “roster.csv”, which is not included in this protocol. The protocol cannot be migrated to the current version without this file. In the version of Architect that was used to make the protocol, add the file to the protocol's resources or choose another file, then open the protocol again. Nothing has been changed on this device.",
    );
    expect(detail).toContain('roster.csv');
  });

  // Architect tells the migration which files the archive contains; a file
  // that the protocol's resources list but that no stage uses is refused as
  // well, and the researcher adds it again or removes it where the protocol
  // was made.
  it('names a file that only the resources list, and how to add or remove it', () => {
    const { title, message, detail } = refusalOf(
      (document) => {
        document.assetManifest = {
          ...(document.assetManifest as Record<string, unknown>),
          unused: {
            id: 'unused',
            type: 'image',
            name: 'Spare photo',
            source: 'spare.png',
          },
        };
      },
      ['unused'],
    );
    expect(readMessage(title)).toBe('A file is missing');
    expect(readMessage(message)).toBe(
      "The file “Spare photo” is listed among the protocol's resources, but it is not included in this protocol. The protocol cannot be migrated to the current version without this file. In the version of Architect that was used to make the protocol, add the file again or remove it from the protocol's resources, then open the protocol again. Nothing has been changed on this device.",
    );
    expect(detail).toContain('Spare photo');
  });

  it.each([
    [
      'A data file cannot be read',
      new MigrationResourceError({
        kind: 'unreadable',
        file: 'roster.json',
        place: { kind: 'panel', stage: 'Names', panel: 'Classmates' },
      }),
      'The side panel “Classmates” on the stage “Names” uses the data file “roster.json”, which cannot be read',
    ],
    [
      'The positions in a data file cannot be migrated',
      new MigrationResourceError({
        kind: 'layoutPositionClash',
        file: 'roster.csv',
        layout: 'Seating',
        axis: 'x',
        columns: ['Seating_x', 'seating_x'],
      }),
      'In the data file “roster.csv”, the columns “Seating_x”, “seating_x” all give the x coordinate',
    ],
    [
      'The positions in a data file cannot be migrated',
      new MigrationResourceError({
        kind: 'layoutNameClash',
        name: 'seating',
        idLayout: 'Seating',
        nameLayout: 'seating',
        columns: [{ file: 'roster.csv', columns: ['seating', 'seating_x'] }],
      }),
      'In the data file “roster.csv”, the columns “seating”, “seating_x” give positions in two different layout attributes',
    ],
  ])(
    'describes a data file that cannot be migrated: %s',
    (expectedTitle, error, opening) => {
      const { title, message, detail } = describeMigrationFailure(error, {});

      expect(readMessage(title)).toBe(expectedTitle);
      expect(readMessage(message).startsWith(opening)).toBe(true);
      expect(detail).toBe(error.message);
    },
  );
});
