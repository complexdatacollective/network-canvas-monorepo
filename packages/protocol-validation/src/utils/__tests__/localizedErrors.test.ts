import { describe, expect, it } from 'vitest';

import { loadCatalog } from '@codaco/app-i18n/locales';
import { createAppIntl } from '@codaco/app-i18n/messages';

import { protocolValidationCatalogLoaders } from '../../locales/catalogs.ts';
import {
  describeProtocolFileErrorMessage,
  formatValidationContradiction,
  formatValidationRule,
} from '../../messages.ts';
import {
  MigrationResourceError,
  type MigrationResourceProblem,
  MigrationError,
  MigrationNotPossibleError,
  MigrationStepError,
  SchemaVersionDetectionError,
  ValidationError,
  VersionMismatchError,
} from '../../migration/errors.ts';
import { describeProtocolFileError } from '../describeProtocolFileError.ts';
import { NetcanvasInflationLimitError } from '../extractProtocol.ts';
import {
  MalformedNetcanvasError,
  type MalformedNetcanvasReason,
} from '../malformedNetcanvasError.ts';

const en = createAppIntl({ locale: 'en' });
const es = createAppIntl({
  locale: 'es',
  messages: await loadCatalog('es', protocolValidationCatalogLoaders),
});
// Keyed rather than listed, so `satisfies` makes a new union member a compile
// error here instead of a silently uncovered reason: the table below claims to
// describe every one of them.
const malformedReasons = Object.keys({
  'not-an-archive': true,
  'missing-protocol': true,
  'unreadable-protocol-json': true,
  'unreadable-entry': true,
  'missing-asset': true,
  'invalid-asset-definition': true,
} satisfies Record<
  MalformedNetcanvasReason,
  true
>) as MalformedNetcanvasReason[];
const errors = [
  ...malformedReasons.map(
    (reason) =>
      new MalformedNetcanvasError(reason, 'technical error', {
        assetName: 'Village map',
      }),
  ),
  new MalformedNetcanvasError('missing-asset', 'technical error'),
  new MigrationNotPossibleError(5, 8),
  new VersionMismatchError(8, 5),
  new MigrationStepError(6),
  new SchemaVersionDetectionError(),
  new ValidationError('name: Required', 8),
  new MigrationError('technical error'),
];

describe('localized protocol failure guidance', () => {
  it.each(errors)(
    'preserves legacy English and translates $name without changing its diagnostic',
    (error) => {
      const original = error.message;
      const message = describeProtocolFileErrorMessage(error);
      expect(message).not.toBeNull();
      if (!message) throw new Error('Expected a classified error');
      expect(en.formatMessage(message.descriptor, message.values)).toBe(
        describeProtocolFileError(error),
      );
      expect(es.formatMessage(message.descriptor, message.values)).not.toBe(
        describeProtocolFileError(error),
      );
      expect(error.message).toBe(original);
    },
  );

  const resourceProblems: [string, MigrationResourceProblem, string][] = [
    [
      'a missing file of a stage',
      {
        kind: 'missing',
        file: 'roster.csv',
        place: { kind: 'stage', stage: 'Classmates' },
      },
      'The stage “Classmates” uses the file “roster.csv”, which is not included in this protocol.',
    ],
    [
      'a missing file of a side panel',
      {
        kind: 'missing',
        file: 'roster.csv',
        place: { kind: 'panel', stage: 'Names', panel: 'From the roster' },
      },
      'The side panel “From the roster” on the stage “Names” uses the file “roster.csv”, which is not included in this protocol.',
    ],
    [
      'a missing file of a side panel without a title',
      {
        kind: 'missing',
        file: 'roster.csv',
        place: { kind: 'panel', stage: 'Names', panel: '' },
      },
      'A side panel on the stage “Names” uses the file “roster.csv”, which is not included in this protocol.',
    ],
    [
      'a missing file that only the resources list',
      { kind: 'missing', file: 'Clip', place: { kind: 'resources' } },
      "The file “Clip” is listed among the protocol's resources, but it is not included in this protocol. The protocol cannot be migrated to the current version without this file. In the version of Architect that was used to make the protocol, add the file again or remove it from the protocol's resources,",
    ],
    [
      'a file that cannot be read',
      {
        kind: 'unreadable',
        file: 'roster.json',
        place: { kind: 'stage', stage: 'Classmates' },
      },
      'The stage “Classmates” uses the data file “roster.json”, which cannot be read as a CSV file or a JSON network file.',
    ],
    [
      'one name for two layouts in one file',
      {
        kind: 'layoutNameClash',
        name: 'home',
        idLayout: 'Spot',
        nameLayout: 'home',
        columns: [{ file: 'roster.csv', columns: ['home', 'home_x'] }],
      },
      'In the data file “roster.csv”, the columns “home”, “home_x” give positions in two different layout attributes, because “home” is the ID of the layout attribute “Spot” and also the name of the layout attribute “home”.',
    ],
    [
      'one name for two layouts in two files',
      {
        kind: 'layoutNameClash',
        name: 'home',
        idLayout: 'Spot',
        nameLayout: 'home',
        columns: [
          { file: 'places.csv', columns: ['home_x', 'home_y'] },
          { file: 'roster.csv', columns: ['home'] },
        ],
      },
      'The columns “home_x”, “home_y” in the data file “places.csv” and the column “home” in the data file “roster.csv” give positions in two different layout attributes,',
    ],
    [
      'two columns for one coordinate',
      {
        kind: 'layoutPositionClash',
        file: 'roster.csv',
        layout: 'Spot',
        axis: 'y',
        columns: ['home_y', 'Spot_y'],
      },
      'In the data file “roster.csv”, the columns “home_y”, “Spot_y” all give the y coordinate of the position of a node in the layout attribute “Spot”.',
    ],
    [
      'two columns for one position',
      {
        kind: 'layoutPositionClash',
        file: 'roster.csv',
        layout: 'Spot',
        columns: ['home', 'Spot'],
      },
      'In the data file “roster.csv”, the columns “home”, “Spot” all give the position of a node in the layout attribute “Spot”.',
    ],
  ];

  it.each(resourceProblems)(
    'describes a migration refused because of %s in the same English with or without the catalog',
    (_case, problem, opening) => {
      const error = new MigrationResourceError(problem);
      const message = describeProtocolFileErrorMessage(error);
      if (!message) throw new Error('Expected a classified error');
      const english = en.formatMessage(message.descriptor, message.values);
      expect(english).toBe(describeProtocolFileError(error));
      expect(english.startsWith(opening)).toBe(true);
      expect(english).toMatch(/Nothing has been changed on this device\.$/);
    },
  );

  it('retains a missing asset name as researcher data in a complete Spanish sentence', () => {
    const message = describeProtocolFileErrorMessage(
      new MalformedNetcanvasError('missing-asset', 'technical error', {
        assetName: 'Village map',
      }),
    );
    if (!message) throw new Error('Expected a missing-asset explanation');
    expect(es.formatMessage(message.descriptor, message.values)).toBe(
      'Este protocolo hace referencia a un archivo que no está incluido: «Village map».',
    );
  });

  it('translates the inflation refusal and declines unrelated failures', () => {
    const message = describeProtocolFileErrorMessage(
      new NetcanvasInflationLimitError('technical limit'),
    );
    if (!message) throw new Error('Expected an inflation explanation');
    expect(es.formatMessage(message.descriptor, message.values)).toContain(
      'Al descomprimir este protocolo',
    );
    expect(
      describeProtocolFileErrorMessage(new Error('storage quota')),
    ).toBeNull();
    expect(describeProtocolFileErrorMessage(null)).toBeNull();
  });

  it('formats contradiction subjects as a locale-aware list without translating research data', () => {
    const contradiction = {
      class: 'conflictingReferencePair',
      message: 'English diagnostic',
      variableIds: ['a', 'b'],
      strips: [{ variableId: 'a', rule: 'sameAs' }],
    } as const;
    const formatted = formatValidationContradiction(
      {
        ...contradiction,
        variableIds: [...contradiction.variableIds],
        strips: [{ variableId: 'a', rule: 'sameAs' }],
      },
      es,
      ['Friends', 'Family'],
    );
    expect(formatted).toBe(
      'Las reglas exigen que Friends y Family sean a la vez iguales y diferentes. Elimina una de estas reglas incompatibles.',
    );
    expect(formatValidationRule('minSelected', es)).toBe('Selección mínima');
    expect(formatValidationRule('extensionRule', es)).toBe('extensionRule');
  });
});
