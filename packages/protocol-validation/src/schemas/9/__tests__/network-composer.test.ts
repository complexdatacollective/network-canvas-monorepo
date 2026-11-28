import { describe, expect, it } from 'vitest';

import { parseIssues } from '../../../__tests__/schemaIssues.ts';
import { testId } from '../../../__tests__/testIds.ts';
import { localized } from '../../../utils/test-utils.ts';
import { stageSchema } from '../stages/index.ts';
import { networkComposerStage } from '../stages/network-composer.ts';
import { ComponentTypes } from '../variables/types.ts';

const personEntry = {
  id: testId('personEntry'),
  subject: { entity: 'node' as const, type: 'person' },
  label: localized('Person'),
  quickAdd: 'name',
};

const validStage = {
  id: testId('nc1'),
  label: localized('Build the network'),
  type: 'NetworkComposer',
  nodes: [personEntry],
  layout: 'layoutPosition',
  background: { concentricCircles: 4 },
  edges: [
    {
      id: testId('edge-1'),
      subject: { entity: 'edge', type: 'knows' },
      label: localized('Connection'),
    },
  ],
};

describe('networkComposerStage schema', () => {
  it('accepts a minimal valid stage', () => {
    expect(networkComposerStage.safeParse(validStage).success).toBe(true);
  });

  it("requires a node entry's quickAdd", () => {
    const { quickAdd: _quickAdd, ...withoutQuickAdd } = personEntry;
    expect(
      parseIssues(
        networkComposerStage.safeParse({
          ...validStage,
          nodes: [withoutQuickAdd],
        }),
      ),
    ).toEqual([{ path: 'nodes.0.quickAdd', code: 'invalid_type' }]);
  });

  it('rejects two node entries naming one node type', () => {
    const entry = personEntry;
    expect(
      parseIssues(
        networkComposerStage.safeParse({
          ...validStage,
          nodes: [entry, { ...entry, id: testId('secondPersonEntry') }],
        }),
      ),
    ).toEqual([
      {
        path: 'nodes',
        code: 'custom',
        message:
          'Network Composer node entries contain duplicate type "person"',
      },
    ]);
  });

  it('accepts two node entries naming different node types', () => {
    const entry = personEntry;
    expect(
      networkComposerStage.safeParse({
        ...validStage,
        nodes: [
          entry,
          {
            ...entry,
            id: testId('placeEntry'),
            subject: { entity: 'node', type: 'place' },
          },
        ],
      }).success,
    ).toBe(true);
  });

  it('rejects an empty node entry list', () => {
    expect(
      parseIssues(networkComposerStage.safeParse({ ...validStage, nodes: [] })),
    ).toEqual([{ path: 'nodes', code: 'too_small' }]);
  });

  it('rejects a stage-level subject on a Network Composer', () => {
    expect(
      parseIssues(
        networkComposerStage.safeParse({
          ...validStage,
          subject: { entity: 'node', types: ['person'] },
        }),
      ),
    ).toEqual([{ path: '', code: 'unrecognized_keys', keys: ['subject'] }]);
  });

  it('requires layout', () => {
    const { layout: _layout, ...withoutLayout } = validStage;
    const result = networkComposerStage.safeParse(withoutLayout);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        result.error.issues.some((issue) => issue.path.includes('layout')),
      ).toBe(true);
    }
  });

  it('accepts an empty edges array (no minimum-edge requirement)', () => {
    const result = networkComposerStage.safeParse({ ...validStage, edges: [] });
    expect(result.success).toBe(true);
  });

  it('accepts a stage with no edges field (edges optional after prune)', () => {
    const { edges: _edges, ...noEdges } = validStage;
    const result = networkComposerStage.safeParse(noEdges);
    expect(result.success).toBe(true);
  });

  it('rejects duplicate edge types', () => {
    const result = networkComposerStage.safeParse({
      ...validStage,
      edges: [
        {
          id: testId('edge-1'),
          subject: { entity: 'edge', type: 'knows' },
          label: localized('Connection'),
        },
        {
          id: testId('edge-2'),
          subject: { entity: 'edge', type: 'knows' },
          label: localized('Connection'),
        },
      ],
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        result.error.issues.some((issue) =>
          issue.message.includes('duplicate'),
        ),
      ).toBe(true);
    }
  });

  it('accepts an optional convexHullVariable', () => {
    const result = networkComposerStage.safeParse({
      ...validStage,
      convexHullVariable: 'friendshipGroup',
    });
    expect(result.success).toBe(true);
  });

  it('accepts optional forms, an image background, and behaviours', () => {
    const result = networkComposerStage.safeParse({
      ...validStage,
      nodes: [
        {
          ...validStage.nodes[0],
          form: {
            fields: [
              {
                id: testId('field-1'),
                variable: 'age',
                component: ComponentTypes.Number,
                label: localized('Age?'),
              },
            ],
          },
        },
      ],
      edges: [
        {
          id: testId('edge-1'),
          subject: { entity: 'edge', type: 'knows' },
          label: localized('Connection'),
          form: {
            fields: [
              {
                id: testId('edge-field-1'),
                variable: 'closeness',
                component: ComponentTypes.VisualAnalogScale,
                label: localized('How close?'),
              },
            ],
          },
        },
      ],
      background: {
        image: 'assets/background.png',
        skewedTowardCenter: true,
      },
      behaviours: { automaticLayout: false },
    });
    expect(result.success).toBe(true);
  });

  it('rejects a background that sets both an image and concentricCircles', () => {
    const result = networkComposerStage.safeParse({
      ...validStage,
      background: { image: 'assets/background.png', concentricCircles: 4 },
    });
    expect(parseIssues(result)).toEqual([
      {
        path: 'background.concentricCircles',
        code: 'custom',
        message:
          'concentricCircles cannot be set when background has an image.',
      },
    ]);
  });

  it('rejects a missing background', () => {
    const { background: _background, ...withoutBackground } = validStage;
    expect(
      parseIssues(networkComposerStage.safeParse(withoutBackground)),
    ).toEqual([{ path: 'background', code: 'invalid_type' }]);
  });
});

describe('stage discriminated union', () => {
  it('discriminates a NetworkComposer stage', () => {
    const result = stageSchema.safeParse(validStage);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.type).toBe('NetworkComposer');
    }
  });
});

const baseStageWithComponent = {
  id: testId('s1'),
  type: 'NetworkComposer' as const,
  label: localized('Compose'),
  nodes: [
    {
      id: testId('personEntry'),
      subject: { entity: 'node' as const, type: 'person' },
      label: localized('Person'),
      quickAdd: 'name',
    },
  ],
  layout: 'layout',
  background: { concentricCircles: 4 },
  edges: [],
};

describe('ComposerFormFieldSchema', () => {
  it('accepts a nodeForm field that carries a component and a caption', () => {
    const result = networkComposerStage.safeParse({
      ...baseStageWithComponent,
      nodes: [
        {
          ...baseStageWithComponent.nodes[0],
          form: {
            fields: [
              {
                id: testId('field-1'),
                variable: 'age',
                label: localized('How old are they?'),
                component: ComponentTypes.Number,
              },
            ],
          },
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('rejects a nodeForm field with no caption, anchored at its label', () => {
    const result = networkComposerStage.safeParse({
      ...baseStageWithComponent,
      nodes: [
        {
          ...baseStageWithComponent.nodes[0],
          form: {
            fields: [{ variable: 'age', component: ComponentTypes.Number }],
          },
        },
      ],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path)).toContainEqual([
      'nodes',
      0,
      'form',
      'fields',
      0,
      'label',
    ]);
  });

  it('rejects an edge form field with no caption, anchored at its label', () => {
    const result = networkComposerStage.safeParse({
      ...baseStageWithComponent,
      edges: [
        {
          id: testId('friends'),
          subject: { entity: 'edge', type: 'friend' },
          label: localized('Connection'),
          form: {
            fields: [{ variable: 'closeness', component: ComponentTypes.Text }],
          },
        },
      ],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path)).toContainEqual([
      'edges',
      0,
      'form',
      'fields',
      0,
      'label',
    ]);
  });

  it('rejects a caption with an empty translation', () => {
    const result = networkComposerStage.safeParse({
      ...baseStageWithComponent,
      nodes: [
        {
          ...baseStageWithComponent.nodes[0],
          form: {
            fields: [
              {
                id: testId('field-1'),
                variable: 'age',
                label: { en: '' },
                component: ComponentTypes.Number,
              },
            ],
          },
        },
      ],
    });
    expect(parseIssues(result)).toEqual([
      { path: 'nodes.0.form.fields.0.label.en', code: 'too_small' },
    ]);
  });

  it('accepts an empty nodeForm.fields array', () => {
    const result = networkComposerStage.safeParse({
      ...baseStageWithComponent,
      nodes: [{ ...baseStageWithComponent.nodes[0], form: { fields: [] } }],
    });
    expect(result.success).toBe(true);
  });

  it('accepts a nodeForm with no fields (fields optional)', () => {
    const result = networkComposerStage.safeParse({
      ...baseStageWithComponent,
      nodes: [{ ...baseStageWithComponent.nodes[0], form: {} }],
    });
    expect(result.success).toBe(true);
  });

  it('rejects a nodeForm field with an unknown component', () => {
    const result = networkComposerStage.safeParse({
      ...baseStageWithComponent,
      nodes: [
        {
          ...baseStageWithComponent.nodes[0],
          form: {
            fields: [
              {
                id: testId('field-1'),
                variable: 'age',
                label: localized('age'),
                component: 'NotAControl',
              },
            ],
          },
        },
      ],
    });
    expect(parseIssues(result)).toEqual([
      { path: 'nodes.0.form.fields.0.component', code: 'invalid_union' },
    ]);
  });

  it('rejects a nodeForm field that still uses prompt (renamed to label)', () => {
    const result = networkComposerStage.safeParse({
      ...baseStageWithComponent,
      nodes: [
        {
          ...baseStageWithComponent.nodes[0],
          form: {
            fields: [
              {
                id: testId('field-1'),
                variable: 'age',
                component: ComponentTypes.Number,
                prompt: localized('Age?'),
              },
            ],
          },
        },
      ],
    });
    expect(parseIssues(result)).toEqual([
      {
        path: 'nodes.0.form.fields.0',
        code: 'unrecognized_keys',
        keys: ['prompt'],
      },
      { path: 'nodes.0.form.fields.0.label', code: 'invalid_type' },
    ]);
  });

  it('carries component + parameters + label on an edge form field', () => {
    const result = networkComposerStage.safeParse({
      ...baseStageWithComponent,
      edges: [
        {
          id: testId('e1'),
          subject: { entity: 'edge', type: 'knows' },
          label: localized('Connection'),
          form: {
            fields: [
              {
                id: testId('edge-field-1'),
                variable: 'closeness',
                component: ComponentTypes.VisualAnalogScale,
                parameters: {
                  minLabel: localized('Distant'),
                  maxLabel: localized('Close'),
                },
                label: localized('How close?'),
              },
            ],
          },
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  // Third-wave Finding 7: a DatePicker/RelativeDatePicker stage field's
  // `parameters` must satisfy the same shape+refinement as the codebook
  // DatePicker/RelativeDatePicker (variable.ts) — previously `parameters` was
  // an unrestricted record here, escaping the DatePicker refinement entirely.
  it('rejects a nodeForm DatePicker field with a bound finer than its resolution', () => {
    const result = networkComposerStage.safeParse({
      ...baseStageWithComponent,
      nodes: [
        {
          ...baseStageWithComponent.nodes[0],
          form: {
            fields: [
              {
                id: testId('field-1'),
                variable: 'birth_date',
                label: localized('birth_date'),
                component: ComponentTypes.DatePicker,
                parameters: { type: 'year', min: '2020-05-03' },
              },
            ],
          },
        },
      ],
    });
    expect(parseIssues(result)).toEqual([
      {
        path: 'nodes.0.form.fields.0.parameters.min',
        code: 'custom',
        message:
          'DatePicker "min" must be a valid YYYY date matching the picker\'s resolution',
      },
    ]);
  });

  it('rejects an edge form RelativeDatePicker field with a negative before offset', () => {
    const result = networkComposerStage.safeParse({
      ...baseStageWithComponent,
      edges: [
        {
          id: testId('e1'),
          subject: { entity: 'edge', type: 'knows' },
          label: localized('Connection'),
          form: {
            fields: [
              {
                id: testId('edge-field-1'),
                variable: 'met_date',
                label: localized('met_date'),
                component: ComponentTypes.RelativeDatePicker,
                parameters: { before: -1 },
              },
            ],
          },
        },
      ],
    });
    expect(parseIssues(result)).toEqual([
      {
        path: 'edges.0.form.fields.0.parameters.before',
        code: 'custom',
        message: 'RelativeDatePicker "before" must not be negative',
      },
    ]);
  });

  it('accepts an edge form RelativeDatePicker field at the native date floor', () => {
    const result = networkComposerStage.safeParse({
      ...baseStageWithComponent,
      edges: [
        {
          id: testId('e1'),
          subject: { entity: 'edge', type: 'knows' },
          label: localized('Connection'),
          form: {
            fields: [
              {
                id: testId('edge-field-1'),
                variable: 'met_date',
                label: localized('met_date'),
                component: ComponentTypes.RelativeDatePicker,
                parameters: { anchor: '0001-01-01' },
              },
            ],
          },
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('accepts an edge form RelativeDatePicker field with a low four-digit year', () => {
    const result = networkComposerStage.safeParse({
      ...baseStageWithComponent,
      edges: [
        {
          id: testId('e1'),
          subject: { entity: 'edge', type: 'knows' },
          label: localized('Connection'),
          form: {
            fields: [
              {
                id: testId('edge-field-1'),
                variable: 'met_date',
                label: localized('met_date'),
                component: ComponentTypes.RelativeDatePicker,
                parameters: { anchor: '0099-12-31' },
              },
            ],
          },
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('accepts a valid nodeForm DatePicker window and a valid edge RelativeDatePicker window', () => {
    const result = networkComposerStage.safeParse({
      ...baseStageWithComponent,
      nodes: [
        {
          ...baseStageWithComponent.nodes[0],
          form: {
            fields: [
              {
                id: testId('field-1'),
                variable: 'birth_year',
                label: localized('birth_year'),
                component: ComponentTypes.DatePicker,
                parameters: { type: 'year', min: '1990', max: '2020' },
              },
            ],
          },
        },
      ],
      edges: [
        {
          id: testId('e1'),
          subject: { entity: 'edge', type: 'knows' },
          label: localized('Connection'),
          form: {
            fields: [
              {
                id: testId('edge-field-1'),
                variable: 'met_date',
                label: localized('met_date'),
                component: ComponentTypes.RelativeDatePicker,
                parameters: { anchor: '2020-01-01', before: 180, after: 0 },
              },
            ],
          },
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('leaves an unrestricted parameters record alone for non-date components', () => {
    const result = networkComposerStage.safeParse({
      ...baseStageWithComponent,
      nodes: [
        {
          ...baseStageWithComponent.nodes[0],
          form: {
            fields: [
              {
                id: testId('field-1'),
                variable: 'closeness',
                label: localized('closeness'),
                component: ComponentTypes.VisualAnalogScale,
                parameters: {
                  minLabel: localized('Distant'),
                  maxLabel: localized('Close'),
                  extra: true,
                },
              },
            ],
          },
        },
      ],
    });
    expect(result.success).toBe(true);
  });
});

// Thirteenth-wave Finding 1: every field renders under its variable's name
// (interview's useProtocolForm passes `name: field.variable`), so two fields
// for one variable collide on a single form value while each contributes its
// own control and parameters — e.g. two required DatePickers pinned to
// disjoint singleton windows, which no value can satisfy.
describe('ComposerFormSchema duplicate variables', () => {
  it('rejects a nodeForm listing the same variable twice, anchored at the second field', () => {
    const result = networkComposerStage.safeParse({
      ...baseStageWithComponent,
      nodes: [
        {
          ...baseStageWithComponent.nodes[0],
          form: {
            fields: [
              {
                id: testId('field-1'),
                variable: 'birth_year',
                label: localized('birth_year'),
                component: ComponentTypes.DatePicker,
                parameters: { type: 'year', min: '1990', max: '1990' },
              },
              {
                id: testId('field-2'),
                variable: 'birth_year',
                label: localized('birth_year'),
                component: ComponentTypes.DatePicker,
                parameters: { type: 'year', min: '2000', max: '2000' },
              },
            ],
          },
        },
      ],
    });
    expect(result.success).toBe(false);
    if (result.success) return;
    const issue = result.error.issues.find((candidate) =>
      candidate.message.includes('duplicate attribute "birth_year"'),
    );
    expect(issue?.path).toEqual(['nodes', 0, 'form', 'fields', 1, 'variable']);
  });

  it('rejects a duplicate variable in an edge form', () => {
    const result = networkComposerStage.safeParse({
      ...baseStageWithComponent,
      edges: [
        {
          id: testId('e1'),
          subject: { entity: 'edge', type: 'knows' },
          label: localized('Connection'),
          form: {
            fields: [
              {
                id: testId('edge-field-1'),
                variable: 'met_date',
                label: localized('met_date'),
                component: ComponentTypes.DatePicker,
              },
              {
                id: testId('edge-field-2'),
                variable: 'met_date',
                label: localized('met_date'),
                component: ComponentTypes.DatePicker,
              },
            ],
          },
        },
      ],
    });
    expect(result.success).toBe(false);
    if (result.success) return;
    const issue = result.error.issues.find((candidate) =>
      candidate.message.includes('duplicate attribute "met_date"'),
    );
    expect(issue?.path).toEqual(['edges', 0, 'form', 'fields', 1, 'variable']);
  });

  // The check is scoped to ONE form: a nodeForm field and an edge form field
  // resolve against different subjects and render in different form
  // instances, so a repeat across the two is not a collision. (A protocol
  // could not express this anyway — the codebook rejects a variable record
  // key reused across entity types — which is exactly why the scoping is
  // pinned here, at stage level, where no codebook is in play.)
  it('accepts the same variable name once in nodeForm and once in an edge form', () => {
    const result = networkComposerStage.safeParse({
      ...baseStageWithComponent,
      nodes: [
        {
          ...baseStageWithComponent.nodes[0],
          form: {
            fields: [
              {
                id: testId('field-1'),
                variable: 'note',
                label: localized('note'),
                component: ComponentTypes.Text,
              },
            ],
          },
        },
      ],
      edges: [
        {
          id: testId('e1'),
          subject: { entity: 'edge', type: 'knows' },
          label: localized('Connection'),
          form: {
            fields: [
              {
                id: testId('edge-field-1'),
                variable: 'note',
                label: localized('note'),
                component: ComponentTypes.Text,
              },
            ],
          },
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('accepts two fields for different variables', () => {
    const result = networkComposerStage.safeParse({
      ...baseStageWithComponent,
      nodes: [
        {
          ...baseStageWithComponent.nodes[0],
          form: {
            fields: [
              {
                id: testId('field-1'),
                variable: 'age',
                label: localized('age'),
                component: ComponentTypes.Number,
              },
              {
                id: testId('field-2'),
                variable: 'name',
                label: localized('name'),
                component: ComponentTypes.Text,
              },
            ],
          },
        },
      ],
    });
    expect(result.success).toBe(true);
  });
});
