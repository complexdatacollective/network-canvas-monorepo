import { describe, expect, it } from 'vitest';

import { testId, withTestIds } from '../../../__tests__/testIds.ts';
import { collectEntityAttributeReferences } from '../../../utils/collectEntityAttributeReferences.ts';
import { localized } from '../../../utils/test-utils.ts';
import { validateEntityAttributeReferences } from '../../../utils/validateEntityAttributeReferences.ts';
import type { Protocol } from '../../index.ts';
import {
  ColumnMappingSchema,
  findColumnMappingProblems,
  stageMapsColumnTo,
} from '../common/data-file-columns.ts';
import { panelSchema } from '../common/panels.ts';
import { ProtocolSchemaV9 } from '../schema.ts';
import { nameGeneratorRosterStage } from '../stages/name-generator-roster.ts';
import { completeProtocol } from './complete-localized-protocol.ts';

const NAME = 'name-id';
const AGE = 'age-id';
const SECRET = 'secret-id';
const UNMAPPED = 'unmapped-id';
const CATEGORY = 'category-id';

const codebook = {
  node: {
    person: {
      name: 'Person',
      color: 'node-color-seq-1',
      variables: {
        [NAME]: { name: 'name', type: 'text' },
        [AGE]: { name: 'age', type: 'number' },
        [SECRET]: { name: 'secret', type: 'text', encrypted: true },
        [UNMAPPED]: { name: 'nickname', type: 'text' },
        [CATEGORY]: {
          name: 'category',
          type: 'categorical',
          options: [
            { id: 'opt-friend', label: { en: 'Friend' }, value: 'friend' },
            { id: 'opt-one', label: { en: 'One' }, value: 1 },
          ],
        },
      },
    },
  },
};

const subject = { entity: 'node', types: ['person'] };

type Stage = Record<string, unknown>;

const roster = (overrides: Stage = {}): Stage => ({
  id: testId('s1'),
  type: 'NameGeneratorRoster',
  label: 'Roster',
  subject,
  dataSource: 'roster_data',
  columnMapping: [
    { column: 'Name', variable: NAME },
    { column: 'Age', variable: AGE },
  ],
  prompts: [{ id: testId('p1'), text: localized('Who do you know?') }],
  behaviours: {},
  ...overrides,
});

const nameGenerator = (panels: unknown[]): Stage => ({
  id: testId('s2'),
  type: 'NameGenerator',
  label: 'Name generator',
  subject,
  form: { title: localized('Add a person'), fields: [] },
  prompts: [{ id: testId('p1'), text: localized('Who do you know?') }],
  panels,
});

const panel = (overrides: Stage = {}): Stage => ({
  id: testId('panel1'),
  title: localized('People from the file'),
  dataSource: 'panel_data',
  ...overrides,
});

const protocolWith = (stages: Stage[]) => ({ codebook, stages });

// The parts of the complete protocol's panels and variables that the
// whole-protocol test reads or replaces.
type FixturePanel = {
  dataSource: string;
  columnMapping?: { variable: string }[];
  filter?: unknown;
};
type FixtureVariable = { name: string; type: string; encrypted?: boolean };

const asProtocol = (stages: Stage[]) =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a fragment with only what the reference collector reads
  ({
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
    name: 'p',
    codebook,
    stages,
  }) as unknown as Protocol<9>;

const messages = (result: {
  success: boolean;
  error?: { issues: { message: string; path: PropertyKey[] }[] };
}) =>
  (result.error?.issues ?? []).map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));

describe('ColumnMappingSchema', () => {
  it('accepts a list of columns, each mapped to one attribute', () => {
    expect(
      ColumnMappingSchema.safeParse([
        { column: 'Name', variable: NAME },
        { column: 'Age', variable: AGE },
      ]).success,
    ).toBe(true);
    expect(ColumnMappingSchema.safeParse([]).success).toBe(true);
  });

  it('refuses a blank column and an entry with anything else in it', () => {
    expect(
      ColumnMappingSchema.safeParse([{ column: '', variable: NAME }]).success,
    ).toBe(false);
    expect(
      ColumnMappingSchema.safeParse([
        { column: 'Name', variable: NAME, type: 'person' },
      ]).success,
    ).toBe(false);
  });

  it('refuses a column that is mapped more than once', () => {
    const result = ColumnMappingSchema.safeParse([
      { column: 'Name', variable: NAME },
      { column: 'Name', variable: AGE },
    ]);

    expect(messages(result)).toEqual([
      {
        path: '1.column',
        message:
          'The column "Name" is mapped more than once. Map each column to one attribute only.',
      },
    ]);
  });

  it('refuses an attribute that more than one column is mapped to', () => {
    const result = ColumnMappingSchema.safeParse([
      { column: 'Name', variable: NAME },
      { column: 'Full name', variable: NAME },
    ]);

    expect(messages(result)).toEqual([
      {
        path: '1.variable',
        message:
          'The columns "Name" and "Full name" are mapped to the same attribute. Map only one column to each attribute.',
      },
    ]);
  });
});

describe('a column mapped to an option of a categorical attribute', () => {
  it('accepts columns mapped to different options of one attribute', () => {
    expect(
      messages(
        ColumnMappingSchema.safeParse([
          { column: 'Category_friend', variable: CATEGORY, option: 'friend' },
          { column: 'Category_1', variable: CATEGORY, option: 1 },
        ]),
      ),
    ).toEqual([]);
  });

  it('refuses an option that is not an option value', () => {
    expect(
      ColumnMappingSchema.safeParse([
        { column: 'Category_x', variable: CATEGORY, option: true },
      ]).success,
    ).toBe(false);
    expect(
      ColumnMappingSchema.safeParse([
        { column: 'Category_x', variable: CATEGORY, option: 1.5 },
      ]).success,
    ).toBe(false);
  });

  it('refuses two columns mapped to the same option, compared as option values are', () => {
    expect(
      messages(
        ColumnMappingSchema.safeParse([
          { column: 'Category_1', variable: CATEGORY, option: 1 },
          { column: 'Category one', variable: CATEGORY, option: '1' },
        ]),
      ),
    ).toEqual([
      {
        path: '1.option',
        message:
          'The columns "Category_1" and "Category one" are mapped to the same option of an attribute. Map only one column to each option.',
      },
    ]);
  });

  it.each([
    [
      'before',
      [
        { column: 'Category', variable: CATEGORY },
        { column: 'Category_friend', variable: CATEGORY, option: 'friend' },
      ],
    ],
    [
      'after',
      [
        { column: 'Category_friend', variable: CATEGORY, option: 'friend' },
        { column: 'Category', variable: CATEGORY },
      ],
    ],
  ])(
    'refuses a column mapped to the whole attribute %s columns mapped to its options',
    (_order, mapping) => {
      expect(messages(ColumnMappingSchema.safeParse(mapping))).toEqual([
        {
          path: '1.variable',
          message:
            'The column "Category" is mapped to an attribute, and the column "Category_friend" is mapped to one of the options of the same attribute. Map one column to the attribute, or map columns to its options, but not both.',
        },
      ]);
    },
  );

  it('refuses an option of an attribute that is not categorical, and an option that the attribute does not have', () => {
    expect(
      findColumnMappingProblems(
        protocolWith([
          roster({
            columnMapping: [
              { column: 'Name', variable: NAME, option: 'Ada' },
              { column: 'Category_enemy', variable: CATEGORY, option: 'enemy' },
              {
                column: 'Category_friend',
                variable: CATEGORY,
                option: 'friend',
              },
              { column: 'Category_1', variable: CATEGORY, option: '1' },
            ],
          }),
        ]),
      ),
    ).toEqual([
      {
        path: ['stages', 0, 'columnMapping', 0, 'option'],
        message:
          'The column "Name" is mapped to an option of the attribute "name", which is not a categorical attribute. Only the options of a categorical attribute can have columns mapped to them. Map the column to the whole attribute, or choose a categorical attribute.',
      },
      {
        path: ['stages', 0, 'columnMapping', 1, 'option'],
        message:
          'The column "Category_enemy" is mapped to the option "enemy" of the attribute "category", which has no such option. Choose one of the options of the attribute.',
      },
    ]);
  });

  it('counts an attribute whose options have columns mapped to them as mapped, for roster settings, panel filters and stageMapsColumnTo', () => {
    const optionMapping = [
      { column: 'Name', variable: NAME },
      { column: 'Category_friend', variable: CATEGORY, option: 'friend' },
    ];
    const stages = [
      roster({
        columnMapping: optionMapping,
        sortOptions: { sortOrder: [{ property: CATEGORY, direction: 'asc' }] },
      }),
      nameGenerator([
        panel({
          columnMapping: optionMapping,
          filter: {
            join: 'AND',
            rules: [
              {
                id: testId('r1'),
                type: 'node',
                options: {
                  type: 'person',
                  attribute: CATEGORY,
                  operator: 'INCLUDES',
                  value: ['friend'],
                },
              },
            ],
          },
        }),
      ]),
    ];
    expect(findColumnMappingProblems(protocolWith(stages))).toEqual([]);
    expect(
      stages.map((stage) => stageMapsColumnTo(stage, 'person', CATEGORY)),
    ).toEqual([true, true]);
  });

  it('refuses a roster search by an attribute that is not a Text or Number attribute', () => {
    expect(
      findColumnMappingProblems(
        protocolWith([
          roster({
            columnMapping: [
              { column: 'Name', variable: NAME },
              { column: 'Age', variable: AGE },
              { column: 'Category', variable: CATEGORY },
            ],
            searchOptions: {
              fuzziness: 0.5,
              matchProperties: [NAME, AGE, CATEGORY],
            },
          }),
        ]),
      ),
    ).toEqual([
      {
        path: ['stages', 0, 'searchOptions', 'matchProperties', 2],
        message:
          'Participants can search the roster by the attribute "category", but only Text and Number attributes can be searched. Choose another attribute.',
      },
    ]);
  });
});

describe('where a column mapping is stored', () => {
  it('is required on a roster stage, and checked there', () => {
    expect(
      messages(
        nameGeneratorRosterStage.safeParse(
          roster({ columnMapping: undefined }),
        ),
      ),
    ).toEqual([
      {
        path: 'columnMapping',
        message:
          'This stage shows nodes from a data file, so it needs a column mapping, which says which attribute each column of the file is stored in.',
      },
    ]);
    expect(nameGeneratorRosterStage.safeParse(roster()).success).toBe(true);
    expect(
      nameGeneratorRosterStage.safeParse(
        roster({
          columnMapping: [
            { column: 'Name', variable: NAME },
            { column: 'Name', variable: AGE },
          ],
        }),
      ).success,
    ).toBe(false);
  });

  it('is required on a panel whose nodes come from a data file', () => {
    expect(
      panelSchema.safeParse(
        panel({ columnMapping: [{ column: 'Name', variable: NAME }] }),
      ).success,
    ).toBe(true);
    expect(messages(panelSchema.safeParse(panel()))).toEqual([
      {
        path: 'columnMapping',
        message:
          'This panel shows nodes from a data file, so it needs a column mapping, which says which attribute each column of the file is stored in.',
      },
    ]);
  });

  it('is refused on a panel that shows the interview network', () => {
    const result = panelSchema.safeParse(
      panel({
        dataSource: 'existing',
        columnMapping: [{ column: 'Name', variable: NAME }],
      }),
    );

    expect(messages(result)).toEqual([
      {
        path: 'columnMapping',
        message:
          'This panel shows nodes from the interview network rather than from a data file, so it cannot have a column mapping.',
      },
    ]);
    expect(
      panelSchema.safeParse(panel({ dataSource: 'existing' })).success,
    ).toBe(true);
  });

  it("names attributes of the stage's node type, checked for existence", () => {
    const protocol = asProtocol([
      roster({ columnMapping: [{ column: 'Name', variable: 'missing-id' }] }),
      nameGenerator([
        panel({ columnMapping: [{ column: 'Age', variable: 'gone-id' }] }),
      ]),
    ]);

    expect(collectEntityAttributeReferences(protocol)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: ['stages', 0, 'columnMapping', 0, 'variable'],
          variableId: 'missing-id',
          subject: { entity: 'node', type: 'person' },
        }),
        expect.objectContaining({
          path: ['stages', 1, 'panels', 0, 'columnMapping', 0, 'variable'],
          variableId: 'gone-id',
          subject: { entity: 'node', type: 'person' },
        }),
      ]),
    );
    expect(
      validateEntityAttributeReferences(protocol).map((issue) =>
        issue.path.join('.'),
      ),
    ).toEqual([
      'stages.0.columnMapping.0.variable',
      'stages.1.panels.0.columnMapping.0.variable',
    ]);
  });
});

describe('findColumnMappingProblems', () => {
  it('finds nothing wrong with a roster whose settings name mapped attributes', () => {
    expect(
      findColumnMappingProblems(
        protocolWith([
          roster({
            cardOptions: {
              additionalProperties: [
                { id: testId('c1'), label: localized('Age'), variable: AGE },
              ],
            },
            sortOptions: {
              sortOrder: [
                { property: '*', direction: 'asc' },
                { property: NAME, direction: 'asc' },
              ],
              sortableProperties: [
                { id: testId('o1'), label: localized('Name'), variable: NAME },
              ],
            },
            searchOptions: { fuzziness: 0.5, matchProperties: [NAME] },
          }),
        ]),
      ),
    ).toEqual([]);
  });

  it('refuses a column mapped to an encrypted attribute, on a stage and on a panel', () => {
    const message =
      'The column "Secret" is mapped to the encrypted attribute "secret". The data file is stored in the protocol without encryption, so its columns cannot be mapped to encrypted attributes. Choose an attribute that is not encrypted.';

    expect(
      findColumnMappingProblems(
        protocolWith([
          roster({
            columnMapping: [
              { column: 'Name', variable: NAME },
              { column: 'Secret', variable: SECRET },
            ],
          }),
          nameGenerator([
            panel({ columnMapping: [{ column: 'Secret', variable: SECRET }] }),
          ]),
        ]),
      ),
    ).toEqual([
      { path: ['stages', 0, 'columnMapping', 1, 'variable'], message },
      {
        path: ['stages', 1, 'panels', 0, 'columnMapping', 0, 'variable'],
        message,
      },
    ]);
  });

  it('refuses card, sort and search settings that name an attribute no column is mapped to', () => {
    const problems = findColumnMappingProblems(
      protocolWith([
        roster({
          cardOptions: {
            additionalProperties: [
              {
                id: testId('c1'),
                label: localized('Nickname'),
                variable: UNMAPPED,
              },
            ],
          },
          sortOptions: {
            sortOrder: [{ property: UNMAPPED, direction: 'asc' }],
            sortableProperties: [
              {
                id: testId('o1'),
                label: localized('Nickname'),
                variable: UNMAPPED,
              },
            ],
          },
          searchOptions: { fuzziness: 0.5, matchProperties: [UNMAPPED] },
        }),
      ]),
    );

    const unmapped =
      'the attribute "nickname", but no column of the data file is mapped to it. Map a column to this attribute, or choose another attribute.';
    expect(problems).toEqual([
      {
        path: [
          'stages',
          0,
          'cardOptions',
          'additionalProperties',
          0,
          'variable',
        ],
        message: `The roster cards show ${unmapped}`,
      },
      {
        path: ['stages', 0, 'sortOptions', 'sortableProperties', 0, 'variable'],
        message: `Participants can sort the roster by ${unmapped}`,
      },
      {
        path: ['stages', 0, 'sortOptions', 'sortOrder', 0, 'property'],
        message: `The roster is sorted by ${unmapped}`,
      },
      {
        path: ['stages', 0, 'searchOptions', 'matchProperties', 0],
        message: `Participants can search the roster by ${unmapped}`,
      },
    ]);
  });

  // The rows of a side panel's data file carry only the mapped attributes, so
  // a filter rule about any other attribute never matches a row.
  describe('a side panel that lists a data file', () => {
    const rule = (id: string, attribute: string, type = 'person') => ({
      id: testId(id),
      type: 'node',
      options: { type, attribute, operator: 'GREATER_THAN', value: 30 },
    });
    const filteredPanel = (rules: unknown[]) =>
      panel({
        columnMapping: [{ column: 'Name', variable: NAME }],
        filter: { join: 'AND', rules },
      });

    it('refuses a filter rule about an attribute that no column is mapped to', () => {
      expect(
        findColumnMappingProblems(
          protocolWith([
            nameGenerator([filteredPanel([rule('r1', NAME), rule('r2', AGE)])]),
          ]),
        ),
      ).toEqual([
        {
          path: [
            'stages',
            0,
            'panels',
            0,
            'filter',
            'rules',
            1,
            'options',
            'attribute',
          ],
          message:
            'The panel filter has a rule about the attribute "age", but no column of the data file is mapped to it. Map a column to this attribute, or choose another attribute.',
        },
      ]);
    });

    it('accepts the rule once a column is mapped to the attribute', () => {
      expect(
        findColumnMappingProblems(
          protocolWith([
            nameGenerator([
              panel({
                columnMapping: [
                  { column: 'Name', variable: NAME },
                  { column: 'Age', variable: AGE },
                ],
                filter: { join: 'AND', rules: [rule('r1', AGE)] },
              }),
            ]),
          ]),
        ),
      ).toEqual([]);
    });

    it('leaves a rule about an attribute that does not exist, a type-level rule and a panel over the interview network to other checks', () => {
      expect(
        findColumnMappingProblems(
          protocolWith([
            nameGenerator([
              filteredPanel([
                rule('r1', 'missing-id'),
                {
                  id: testId('r2'),
                  type: 'node',
                  options: { type: 'person', operator: 'EXISTS' },
                },
              ]),
              panel({
                id: testId('panel2'),
                dataSource: 'existing',
                filter: { join: 'AND', rules: [rule('r3', AGE)] },
              }),
            ]),
          ]),
        ),
      ).toEqual([]);
    });

    it('is reported when the whole protocol is validated', () => {
      const protocol = withTestIds(completeProtocol());
      const stageIndex = protocol.stages.findIndex(
        (stage) =>
          'panels' in stage &&
          (stage.panels ?? []).some((each) => each.dataSource !== 'existing'),
      );
      const stage = protocol.stages[stageIndex];
      if (stage === undefined || !('panels' in stage) || !stage.panels) {
        throw new Error('The complete protocol has no data-file panel.');
      }
      const panels: FixturePanel[] = stage.panels;
      const panelIndex = panels.findIndex(
        (each) => each.dataSource !== 'existing',
      );
      const target = panels[panelIndex];
      const nodeType =
        'subject' in stage && 'types' in stage.subject
          ? stage.subject.types[0]
          : undefined;
      const nodeTypes: Record<
        string,
        { variables?: Record<string, FixtureVariable> }
      > = protocol.codebook.node ?? {};
      const variables =
        nodeType === undefined ? {} : (nodeTypes[nodeType]?.variables ?? {});
      const mapped = new Set(
        (target?.columnMapping ?? []).map(({ variable }) => variable),
      );
      const unmapped = Object.entries(variables).find(
        ([id, variable]) =>
          !mapped.has(id) &&
          variable.type === 'text' &&
          variable.encrypted !== true,
      );
      if (target === undefined || nodeType === undefined || !unmapped) {
        throw new Error(
          'The complete protocol has no unmapped text attribute to filter by.',
        );
      }
      target.filter = {
        rules: [
          {
            id: testId('unmapped-rule'),
            type: 'node',
            options: {
              type: nodeType,
              attribute: unmapped[0],
              operator: 'EXACTLY',
              value: 'Ada',
            },
          },
        ],
      };

      const result = ProtocolSchemaV9.safeParse(protocol);
      expect(messages(result)).toEqual([
        {
          path: `stages.${stageIndex}.panels.${panelIndex}.filter.rules.0.options.attribute`,
          message: `The panel filter has a rule about the attribute "${unmapped[1].name}", but no column of the data file is mapped to it. Map a column to this attribute, or choose another attribute.`,
        },
      ]);
    });
  });

  it('says which stages map a column to an attribute (stageMapsColumnTo)', () => {
    const stages = [
      roster(),
      nameGenerator([
        panel({ columnMapping: [{ column: 'Nickname', variable: UNMAPPED }] }),
      ]),
    ];
    expect(
      stages.map((stage) => [
        stageMapsColumnTo(stage, 'person', NAME),
        stageMapsColumnTo(stage, 'person', UNMAPPED),
        stageMapsColumnTo(stage, 'person', SECRET),
        stageMapsColumnTo(stage, 'place', NAME),
      ]),
    ).toEqual([
      [true, false, false, false],
      [false, true, false, false],
    ]);
  });

  it('leaves a setting that names an attribute that does not exist, or the nomination order outside the sort order, to reference validation', () => {
    const stages = [
      roster({
        sortOptions: { sortOrder: [{ property: '*', direction: 'asc' }] },
        searchOptions: { fuzziness: 0.5, matchProperties: ['missing-id', '*'] },
      }),
    ];

    expect(findColumnMappingProblems(protocolWith(stages))).toEqual([]);
    expect(
      validateEntityAttributeReferences(asProtocol(stages)).map((issue) =>
        issue.path.join('.'),
      ),
    ).toEqual([
      'stages.0.searchOptions.matchProperties.0',
      'stages.0.searchOptions.matchProperties.1',
    ]);
  });

  it('reports a setting that names an attribute that does not exist once, as a missing attribute', () => {
    const protocol = withTestIds(completeProtocol());
    const rosterIndex = protocol.stages.findIndex(
      (stage) => stage.type === 'NameGeneratorRoster',
    );
    const rosterStage = protocol.stages[rosterIndex];
    if (rosterStage?.type !== 'NameGeneratorRoster') {
      throw new Error('The complete protocol has no roster stage.');
    }
    rosterStage.searchOptions = { fuzziness: 0.5, matchProperties: ['nope'] };

    const result = ProtocolSchemaV9.safeParse(protocol);
    expect(messages(result)).toEqual([
      {
        path: `stages.${rosterIndex}.searchOptions.matchProperties.0`,
        message:
          'This setting uses an attribute that is not in the codebook. Choose another attribute.',
      },
    ]);
  });

  it('does not check the settings of a roster that has no column mapping', () => {
    expect(
      findColumnMappingProblems(
        protocolWith([
          roster({
            columnMapping: undefined,
            searchOptions: { fuzziness: 0.5, matchProperties: [UNMAPPED] },
          }),
        ]),
      ),
    ).toEqual([]);
  });
});
