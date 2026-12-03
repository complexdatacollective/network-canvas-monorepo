import { describe, expect, it } from 'vitest';

import { withFinishStage } from '../../../__tests__/finishStage.ts';
import { parseIssues } from '../../../__tests__/schemaIssues.ts';
import {
  testTypeId,
  testVariableId,
  withStageTestIds,
} from '../../../__tests__/testIds.ts';
import { formOf } from '../../../testing/fixtures.ts';
import { createBaseProtocol, localized } from '../../../utils/test-utils.ts';
import { ProtocolSchemaV9 } from '../schema.ts';
import { stageSchema } from '../stages/index.ts';

/**
 * Tests for the schema-conformance logic-validation refinements:
 * - Form fields must reference a variable with a renderable component
 *   (reject layout/location variables)
 * - quickAdd must reference an existing text variable on the subject node type
 * - CategoricalBin requires otherOptionLabel when otherVariable is set
 * - sociogram highlight.variable must reference a boolean variable
 * - sociogram layout.layoutVariable must reference a layout-typed variable
 * - RelativeDatePicker before/after must be non-negative (independent offsets);
 *   anchor must be a valid ISO date
 * - ordinal options must be non-empty
 * - external-data panel filter rules must target node attributes (no edge rules)
 */
describe('Protocol Schema V8 - logic-validation refinements', () => {
  describe('form field renderable component', () => {
    it('rejects a form field referencing a layout variable', () => {
      const base = createBaseProtocol();
      const protocol = {
        ...base,
        codebook: {
          ...base.codebook,
          node: {
            ...base.codebook.node,
            person: {
              ...base.codebook.node.person,
              variables: {
                ...base.codebook.node.person.variables,
                position: {
                  name: 'Position',
                  type: 'layout',
                },
              },
            },
          },
        },
        stages: [
          {
            id: 'alterForm1',
            type: 'AlterForm',
            label: localized('Alter Form'),
            subject: { entity: 'node', type: 'person' },
            form: formOf([
              {
                id: 'field-1',
                variable: 'position',
                prompt: localized('Place node'),
              },
            ]),
            introductionPanel: {
              title: localized('Intro'),
              text: localized('text'),
            },
          },
        ],
      };

      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = result.error.issues.find((i) =>
          i.message.includes('which a form cannot ask about'),
        );
        expect(issue).toBeDefined();
      }
    });

    it('accepts a form field referencing a renderable variable', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(createBaseProtocol()),
      );
      expect(result.success).toBe(true);
    });

    it('rejects a form field referencing a variable without a component', () => {
      const base = createBaseProtocol();
      const protocol = {
        ...base,
        codebook: {
          ...base.codebook,
          node: {
            ...base.codebook.node,
            person: {
              ...base.codebook.node.person,
              variables: {
                ...base.codebook.node.person.variables,
                nickname: {
                  name: 'Nickname',
                  type: 'text',
                },
              },
            },
          },
        },
        stages: [
          {
            id: 'alterForm1',
            type: 'AlterForm',
            label: localized('Alter Form'),
            subject: { entity: 'node', type: 'person' },
            form: formOf([
              {
                id: 'field-1',
                variable: 'nickname',
                prompt: localized('Nickname?'),
              },
            ]),
            introductionPanel: {
              title: localized('Intro'),
              text: localized('text'),
            },
          },
        ],
      };

      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = result.error.issues.find((i) =>
          i.message.includes('has no input control'),
        );
        expect(issue).toBeDefined();
      }
    });
  });

  describe('quickAdd cross-reference', () => {
    it('rejects quickAdd referencing a non-existent variable', () => {
      const base = createBaseProtocol();
      const protocol = {
        ...base,
        stages: [
          {
            id: 'quickAdd1',
            type: 'NameGeneratorQuickAdd',
            addNamePlaceholder: localized('Type a name, then press Enter'),
            label: localized('Quick Add'),
            subject: { entity: 'node', type: 'person' },
            quickAdd: 'doesNotExist',
            prompts: [{ id: 'p1', text: localized('Add someone') }],
          },
        ],
      };

      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = result.error.issues.find((i) =>
          i.path.includes('quickAdd'),
        );
        expect(issue).toBeDefined();
      }
    });

    it('rejects quickAdd referencing a non-text variable', () => {
      const base = createBaseProtocol();
      const protocol = {
        ...base,
        stages: [
          {
            id: 'quickAdd1',
            type: 'NameGeneratorQuickAdd',
            addNamePlaceholder: localized('Type a name, then press Enter'),
            label: localized('Quick Add'),
            subject: { entity: 'node', type: 'person' },
            quickAdd: 'age',
            prompts: [{ id: 'p1', text: localized('Add someone') }],
          },
        ],
      };

      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = result.error.issues.find((i) =>
          i.path.includes('quickAdd'),
        );
        expect(issue).toBeDefined();
      }
    });

    it('accepts quickAdd referencing an existing text variable', () => {
      const base = createBaseProtocol();
      const protocol = {
        ...base,
        stages: [
          {
            id: 'quickAdd1',
            type: 'NameGeneratorQuickAdd',
            addNamePlaceholder: localized('Type a name, then press Enter'),
            label: localized('Quick Add'),
            subject: { entity: 'node', type: 'person' },
            quickAdd: 'name',
            prompts: [{ id: 'p1', text: localized('Add someone') }],
          },
        ],
      };

      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(true);
    });
  });

  describe('CategoricalBin otherOptionLabel', () => {
    it('rejects a prompt with otherVariable but no otherOptionLabel', () => {
      const base = createBaseProtocol();
      const protocol = {
        ...base,
        stages: [
          {
            id: 'catBin1',
            type: 'CategoricalBin',
            label: localized('Categorise'),
            subject: { entity: 'node', type: 'person' },
            prompts: [
              {
                id: 'p1',
                text: localized('Categorise'),
                variable: 'category',
                otherVariable: 'name',
              },
            ],
          },
        ],
      };

      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = result.error.issues.find((i) =>
          i.path.includes('otherOptionLabel'),
        );
        expect(issue).toBeDefined();
      }
    });

    it('accepts a prompt with otherVariable and otherOptionLabel', () => {
      const base = createBaseProtocol();
      const protocol = {
        ...base,
        stages: [
          {
            id: 'catBin1',
            type: 'CategoricalBin',
            label: localized('Categorise'),
            subject: { entity: 'node', type: 'person' },
            prompts: [
              {
                id: 'p1',
                text: localized('Categorise'),
                variable: 'category',
                otherVariable: 'name',
                otherOptionLabel: localized('Other'),
                otherVariablePrompt: localized('Please specify'),
              },
            ],
          },
        ],
      };

      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(true);
    });
  });
  describe('sociogram highlight.variable type', () => {
    it('rejects highlight.variable referencing a non-boolean variable', () => {
      const base = createBaseProtocol();
      const protocol = {
        ...base,
        stages: [
          {
            id: 'sociogram1',
            type: 'Sociogram',
            label: localized('Sociogram'),
            subject: { entity: 'node', type: 'person' },
            background: { concentricCircles: 4 },
            prompts: [
              {
                id: 'p1',
                text: localized('Highlight'),
                layout: { layoutVariable: 'layoutPos' },
                highlight: { allowHighlighting: true, variable: 'age' },
              },
            ],
          },
        ],
        codebook: {
          ...base.codebook,
          node: {
            ...base.codebook.node,
            person: {
              ...base.codebook.node.person,
              variables: {
                ...base.codebook.node.person.variables,
                layoutPos: {
                  name: 'LayoutPos',
                  type: 'layout',
                },
              },
            },
          },
        },
      };

      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = result.error.issues.find((i) =>
          i.path.includes('highlight'),
        );
        expect(issue).toBeDefined();
      }
    });

    it('accepts highlight.variable referencing a boolean variable', () => {
      const base = createBaseProtocol();
      const protocol = {
        ...base,
        codebook: {
          ...base.codebook,
          node: {
            ...base.codebook.node,
            person: {
              ...base.codebook.node.person,
              variables: {
                ...base.codebook.node.person.variables,
                layoutPos: {
                  name: 'LayoutPos',
                  type: 'layout',
                },
                flagged: {
                  name: 'Flagged',
                  type: 'boolean',
                  component: 'Boolean',
                },
              },
            },
          },
        },
        stages: [
          {
            id: 'sociogram1',
            type: 'Sociogram',
            label: localized('Sociogram'),
            subject: { entity: 'node', type: 'person' },
            background: { concentricCircles: 4 },
            prompts: [
              {
                id: 'p1',
                text: localized('Highlight'),
                layout: { layoutVariable: 'layoutPos' },
                highlight: { allowHighlighting: true, variable: 'flagged' },
              },
            ],
          },
        ],
      };

      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(true);
    });
  });

  describe('sociogram layout.layoutVariable type', () => {
    it('rejects layoutVariable referencing a non-layout variable', () => {
      const base = createBaseProtocol();
      const protocol = {
        ...base,
        stages: [
          {
            id: 'sociogram1',
            type: 'Sociogram',
            label: localized('Sociogram'),
            subject: { entity: 'node', type: 'person' },
            background: { concentricCircles: 4 },
            prompts: [
              {
                id: 'p1',
                text: localized('Position'),
                layout: { layoutVariable: 'age' },
              },
            ],
          },
        ],
      };

      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = result.error.issues.find((i) =>
          i.path.includes('layoutVariable'),
        );
        expect(issue).toBeDefined();
      }
    });

    it('accepts layoutVariable referencing a layout variable', () => {
      const base = createBaseProtocol();
      const protocol = {
        ...base,
        codebook: {
          ...base.codebook,
          node: {
            ...base.codebook.node,
            person: {
              ...base.codebook.node.person,
              variables: {
                ...base.codebook.node.person.variables,
                layoutPos: {
                  name: 'LayoutPos',
                  type: 'layout',
                },
              },
            },
          },
        },
        stages: [
          {
            id: 'sociogram1',
            type: 'Sociogram',
            label: localized('Sociogram'),
            subject: { entity: 'node', type: 'person' },
            background: { concentricCircles: 4 },
            prompts: [
              {
                id: 'p1',
                text: localized('Position'),
                layout: { layoutVariable: 'layoutPos' },
              },
            ],
          },
        ],
      };

      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(true);
    });
  });

  describe('RelativeDatePicker parameters', () => {
    const buildProtocolWithParams = (parameters: unknown) => {
      const base = createBaseProtocol();
      return {
        ...base,
        codebook: {
          ...base.codebook,
          ego: {
            variables: {
              ...base.codebook.ego.variables,
              when: {
                name: 'When',
                type: 'datetime',
                component: 'RelativeDatePicker',
                parameters,
              },
            },
          },
        },
      };
    };

    it('rejects a negative before value', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(
          buildProtocolWithParams({
            anchor: '2020-01-01',
            before: -1,
            after: 5,
          }),
        ),
      );
      expect(parseIssues(result)).toEqual([
        {
          path: `codebook.ego.variables.${testVariableId('when')}.parameters.before`,
          code: 'custom',
          message:
            'The number of days before the anchor date cannot be negative.',
        },
      ]);
    });

    it('accepts before greater than after (independent opposite-direction offsets)', () => {
      // earliest = anchor - before, latest = anchor + after, so before > after
      // is a valid range (e.g. the default before=180/after=0).
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(
          buildProtocolWithParams({
            anchor: '2020-01-01',
            before: 10,
            after: 5,
          }),
        ),
      );
      expect(result.success).toBe(true);
    });

    it('rejects an invalid anchor date', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(
          buildProtocolWithParams({
            anchor: 'not-a-date',
            before: 1,
            after: 5,
          }),
        ),
      );
      expect(parseIssues(result)).toEqual([
        {
          path: `codebook.ego.variables.${testVariableId('when')}.parameters.anchor`,
          code: 'custom',
          message:
            'The anchor date must be a real date, written as YYYY-MM-DD.',
        },
      ]);
    });

    it('rejects an impossible calendar anchor date (e.g. 2020-02-31)', () => {
      // Date.parse normalizes 2020-02-31 to a real March date, so the anchor
      // check must validate calendar bounds rather than rely on Date.parse.
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(
          buildProtocolWithParams({
            anchor: '2020-02-31',
            before: 1,
            after: 5,
          }),
        ),
      );
      expect(parseIssues(result)).toEqual([
        {
          path: `codebook.ego.variables.${testVariableId('when')}.parameters.anchor`,
          code: 'custom',
          message:
            'The anchor date must be a real date, written as YYYY-MM-DD.',
        },
      ]);
    });

    it('accepts a valid leap-day anchor (2020-02-29)', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(
          buildProtocolWithParams({
            anchor: '2020-02-29',
            before: 1,
            after: 5,
          }),
        ),
      );
      expect(result.success).toBe(true);
    });

    it('accepts valid before/after/anchor', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(
          buildProtocolWithParams({
            anchor: '2020-01-01',
            before: 1,
            after: 5,
          }),
        ),
      );
      expect(result.success).toBe(true);
    });

    it('accepts RelativeDatePicker anchors throughout the native date range', () => {
      expect(
        ProtocolSchemaV9.safeParse(
          withFinishStage(
            buildProtocolWithParams({
              anchor: '0001-01-01',
              before: 1,
              after: 5,
            }),
          ),
        ).success,
      ).toBe(true);
      expect(
        ProtocolSchemaV9.safeParse(
          withFinishStage(
            buildProtocolWithParams({
              anchor: '0099-12-31',
              before: 1,
              after: 5,
            }),
          ),
        ).success,
      ).toBe(true);
    });

    it('rejects a RelativeDatePicker anchor before the native date range', () => {
      const belowFloor = ProtocolSchemaV9.safeParse(
        withFinishStage(
          buildProtocolWithParams({
            anchor: '0000-12-31',
            before: 1,
            after: 5,
          }),
        ),
      );
      expect(parseIssues(belowFloor)).toEqual([
        {
          path: `codebook.ego.variables.${testVariableId('when')}.parameters.anchor`,
          code: 'custom',
          message:
            'The anchor date must be in the year 1 or later, because the date picker cannot show an earlier year.',
        },
      ]);

      expect(
        parseIssues(
          ProtocolSchemaV9.safeParse(
            withFinishStage(
              buildProtocolWithParams({
                anchor: '0000-01-01',
                before: 1,
                after: 5,
              }),
            ),
          ),
        ),
      ).toEqual([
        {
          path: `codebook.ego.variables.${testVariableId('when')}.parameters.anchor`,
          code: 'custom',
          message:
            'The anchor date must be in the year 1 or later, because the date picker cannot show an earlier year.',
        },
      ]);
    });

    // Contrast case, so the two floors introduced by different waves are
    // never conflated: the coarse (year/month-resolution) DatePicker bound
    // floor is a SEPARATE rule from the RelativeDatePicker anchor floor
    // above, and is deliberately unaffected by this fix. It stays at 1000
    // because the interview builds that resolution's selectable year options
    // via unpadded `y.toString()` (e.g. '999', not '0999'), which can never
    // match a zero-padded stored value — a problem that afflicts every year
    // below 1000, not just 0-99, and has nothing to do with `Date.UTC`.
    it('still rejects a coarse-resolution DatePicker bound below 1000, even a year the RelativeDatePicker floor now accepts', () => {
      const base = createBaseProtocol();
      const protocol = {
        ...base,
        codebook: {
          ...base.codebook,
          ego: {
            variables: {
              ...base.codebook.ego.variables,
              when: {
                name: 'When',
                type: 'datetime',
                component: 'DatePicker',
                parameters: { type: 'year', min: '0999' },
              },
            },
          },
        },
      };

      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(
          result.error.issues.some((issue) =>
            issue.message.includes('must be in the year 1000 or later'),
          ),
        ).toBe(true);
      }
    });
  });

  describe('ordinal options non-empty', () => {
    it('rejects an ordinal variable with empty options', () => {
      const base = createBaseProtocol();
      const protocol = {
        ...base,
        codebook: {
          ...base.codebook,
          node: {
            ...base.codebook.node,
            person: {
              ...base.codebook.node.person,
              variables: {
                ...base.codebook.node.person.variables,
                rank: {
                  name: 'Rank',
                  type: 'ordinal',
                  component: 'LikertScale',
                  options: [],
                },
              },
            },
          },
        },
      };

      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(parseIssues(result)).toEqual([
        {
          path: `codebook.node.${testTypeId('person')}.variables.${testVariableId('rank')}.options`,
          code: 'too_small',
        },
      ]);
    });
  });

  describe('external-data panel filter edge rules', () => {
    /**
     * The rule reads nothing but the stage, so it is declared on the stage
     * schema and not in the whole-protocol refinement. These two tests pin
     * both paths it can be reported at: the stage-relative one a host
     * validating a single stage sees, and the protocol-relative one that the
     * same issue keeps when the stage is parsed inside a protocol.
     */
    const panelReadingAFileWithAnEdgeRule = {
      id: 'panel1',
      title: localized('From CSV'),
      dataSource: 'someAssetId',
      columnMapping: [],
      filter: {
        rules: [
          {
            type: 'edge',
            id: 'r1',
            options: { type: 'knows', operator: 'EXISTS' },
          },
        ],
      },
    };

    const nameGeneratorWithPanels = (panels: readonly unknown[]) => ({
      id: 'nameGen1',
      type: 'NameGenerator',
      label: localized('Generate'),
      subject: { entity: 'node', type: 'person' },
      form: {
        title: localized('Add person'),
        ...formOf([
          { id: 'field-1', variable: 'name', prompt: localized('Name') },
        ]),
      },
      prompts: [{ id: 'p1', text: localized('Who?') }],
      panels,
    });

    it('rejects an external-data panel filter with an edge rule, on the stage alone', () => {
      const result = stageSchema.safeParse(
        withStageTestIds(
          nameGeneratorWithPanels([panelReadingAFileWithAnEdgeRule]),
        ),
      );

      expect(result.success).toBe(false);
      if (result.success) return;
      expect(
        result.error.issues.map((issue) => ({
          path: issue.path,
          message: issue.message,
        })),
      ).toEqual([
        {
          path: ['panels', 0, 'filter', 'rules', 0, 'type'],
          message:
            'A panel that lists the rows of a data file cannot filter them by their edges. Use rules about node attributes.',
        },
      ]);
    });

    it('rejects it for a quick-add name generator too', () => {
      const result = stageSchema.safeParse(
        withStageTestIds({
          id: 'quickAdd1',
          type: 'NameGeneratorQuickAdd',
          addNamePlaceholder: localized('Type a name, then press Enter'),
          label: localized('Generate'),
          subject: { entity: 'node', type: 'person' },
          quickAdd: 'name',
          prompts: [{ id: 'p1', text: localized('Who?') }],
          panels: [panelReadingAFileWithAnEdgeRule],
        }),
      );

      expect(result.success).toBe(false);
      if (result.success) return;
      expect(
        result.error.issues.map((issue) => ({
          path: issue.path,
          message: issue.message,
        })),
      ).toEqual([
        {
          path: ['panels', 0, 'filter', 'rules', 0, 'type'],
          message:
            'A panel that lists the rows of a data file cannot filter them by their edges. Use rules about node attributes.',
        },
      ]);
    });

    it('rejects an external-data panel filter with an edge rule, inside a protocol', () => {
      const base = createBaseProtocol();
      const protocol = {
        ...base,
        stages: [nameGeneratorWithPanels([panelReadingAFileWithAnEdgeRule])],
      };

      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));

      expect(result.success).toBe(false);
      if (result.success) return;
      expect(
        result.error.issues.map((issue) => ({
          path: issue.path,
          message: issue.message,
        })),
      ).toEqual([
        {
          path: ['stages', 0, 'panels', 0, 'filter', 'rules', 0, 'type'],
          message:
            'A panel that lists the rows of a data file cannot filter them by their edges. Use rules about node attributes.',
        },
      ]);
    });

    /**
     * A panel reading the interview network itself is a query over the network
     * being built, where a rule about connections is meaningful. Only a panel
     * reading a flat list of node rows is refused.
     */
    it('accepts an edge rule on a panel reading the interview network', () => {
      const result = stageSchema.safeParse(
        withStageTestIds(
          nameGeneratorWithPanels([
            {
              ...panelReadingAFileWithAnEdgeRule,
              dataSource: 'existing',
              columnMapping: undefined,
            },
          ]),
        ),
      );

      expect(result.error?.issues ?? []).toEqual([]);
      expect(result.success).toBe(true);
    });

    it('accepts an external-data panel filter with a node rule', () => {
      const base = createBaseProtocol();
      const protocol = {
        ...base,
        stages: [
          nameGeneratorWithPanels([
            {
              ...panelReadingAFileWithAnEdgeRule,
              filter: {
                rules: [
                  {
                    type: 'node',
                    id: 'r1',
                    options: { type: 'person', operator: 'EXISTS' },
                  },
                ],
              },
            },
          ]),
        ],
      };

      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));

      expect(result.error?.issues ?? []).toEqual([]);
      expect(result.success).toBe(true);
    });
  });
});
