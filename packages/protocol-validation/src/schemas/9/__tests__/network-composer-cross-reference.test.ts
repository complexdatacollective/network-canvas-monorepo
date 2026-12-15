import { describe, expect, it } from 'vitest';

import { withFinishStage } from '../../../__tests__/finishStage.ts';
import { parseIssues } from '../../../__tests__/schemaIssues.ts';
import { createBaseProtocol, localized } from '../../../utils/test-utils.ts';
import { ProtocolSchemaV9 } from '../schema.ts';
import { ComponentTypes } from '../variables/types.ts';

const baseStage = {
  id: 'nc1',
  label: localized('Build the network'),
  type: 'NetworkComposer',
  nodes: [
    {
      id: 'personEntry',
      subject: { entity: 'node' as const, type: 'person' },
      label: localized('Person'),
      quickAdd: 'name',
      form: {
        fields: [
          {
            id: 'field-1',
            variable: 'age',
            component: ComponentTypes.Number,
            label: localized('Age?'),
          },
        ],
      },
    },
  ],
  layout: 'layoutPosition',
  background: { concentricCircles: 4 },
  edges: [
    {
      id: 'edge-1',
      subject: { entity: 'edge', type: 'knows' },
      label: localized('Connection'),
      form: {
        fields: [
          {
            id: 'edge-field-1',
            // `closeness` is an ordinal variable, so its control must be one
            // ordinal can render (thirteenth-wave Finding 3); this fixture
            // previously paired it with a VisualAnalogScale.
            variable: 'closeness',
            component: ComponentTypes.RadioGroup,
            label: localized('How close?'),
          },
        ],
      },
    },
  ],
};

const composerProtocol = (stage: Record<string, unknown>) => ({
  ...createBaseProtocol(),
  stages: [stage],
});

describe('NetworkComposer cross-reference validation', () => {
  it('accepts a stage whose references all exist (control)', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(composerProtocol(baseStage)),
    );
    expect(result.success).toBe(true);
  });

  it('rejects a quickAdd referencing a missing node variable', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocol({
          ...baseStage,
          nodes: [{ ...baseStage.nodes[0], quickAdd: 'missing' }],
        }),
      ),
    );
    expect(parseIssues(result)).toEqual([
      {
        path: 'stages.0.nodes.0.quickAdd',
        code: 'custom',
        message:
          'This setting uses an attribute that is not in the codebook. Choose another attribute.',
      },
    ]);
  });

  it('rejects a layout the codebook does not define', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(composerProtocol({ ...baseStage, layout: 'missing' })),
    );
    expect(parseIssues(result)).toEqual([
      {
        path: 'stages.0.layout',
        code: 'custom',
        message: 'Layout "missing" is not defined in the codebook',
      },
    ]);
  });

  it('rejects a layout named after a member every object inherits', () => {
    for (const layout of ['toString', 'constructor', '__proto__']) {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(composerProtocol({ ...baseStage, layout })),
      );
      expect({ layout, issues: parseIssues(result) }).toEqual({
        layout,
        issues: [
          {
            path: 'stages.0.layout',
            code: 'custom',
            message: `Layout "${layout}" is not defined in the codebook`,
          },
        ],
      });
    }
  });

  // Positions are stored on each node under the layout's id, so a node
  // variable cannot stand in for a layout.
  it('rejects a layout naming a node variable', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(composerProtocol({ ...baseStage, layout: 'name' })),
    );
    expect(result.success).toBe(false);
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({
        path: ['stages', 0, 'layout'],
        message: expect.stringMatching(
          /^Layout ".+" is not defined in the codebook$/,
        ),
      }),
    );
  });

  it('accepts a categorical convexHullVariable', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocol({
          ...baseStage,
          convexHullVariable: 'category',
        }),
      ),
    );
    expect(result.success).toBe(true);
  });

  // The Groups tool and lasso write a categorical membership array to this
  // variable directly, so it must be categorical.
  it.each(['strength', 'name'])(
    'rejects a convexHullVariable naming the non-categorical variable "%s"',
    (variable) => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(
          composerProtocol({ ...baseStage, convexHullVariable: variable }),
        ),
      );
      expect(result.success).toBe(false);
      expect(result.error?.issues).toContainEqual(
        expect.objectContaining({
          path: ['stages', 0, 'convexHullVariable'],
          message: expect.stringMatching(
            /^This setting needs a categorical attribute, but "[^"]+" is an? \w+ attribute\.$/,
          ),
        }),
      );
    },
  );

  it('rejects a node form field referencing a missing node variable', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocol({
          ...baseStage,
          nodes: [
            {
              ...baseStage.nodes[0],
              form: {
                fields: [
                  {
                    id: 'field-1',
                    variable: 'missing',
                    component: ComponentTypes.Number,
                    label: localized('x'),
                  },
                ],
              },
            },
          ],
        }),
      ),
    );
    expect(parseIssues(result)).toEqual([
      {
        path: 'stages.0.nodes.0.form.fields.0.variable',
        code: 'custom',
        message:
          'This setting uses an attribute that is not in the codebook. Choose another attribute.',
      },
    ]);
  });

  it('rejects an edge form field referencing a variable not on that edge type', () => {
    // `age` exists on the person node but NOT on the `knows` edge. If the edge
    // form resolved against the node subject this would wrongly pass.
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocol({
          ...baseStage,
          edges: [
            {
              id: 'edge-1',
              subject: { entity: 'edge', type: 'knows' },
              label: localized('Connection'),
              form: {
                fields: [
                  {
                    id: 'edge-field-1',
                    variable: 'age',
                    component: ComponentTypes.Number,
                    label: localized('x'),
                  },
                ],
              },
            },
          ],
        }),
      ),
    );
    expect(parseIssues(result)).toEqual([
      {
        path: 'stages.0.edges.0.form.fields.0.variable',
        code: 'custom',
        message:
          'This setting uses an attribute that is not in the codebook. Choose another attribute.',
      },
    ]);
  });
});

describe('NetworkComposer stage-effective overlay resolution (seventh-wave Finding 2)', () => {
  // The codebook variables themselves are resolution-consistent (both default
  // to full resolution — neither carries its own DatePicker `parameters`), so
  // the per-subject codebook contradiction check has nothing to flag. Only a
  // STAGE field's own overlay can desynchronise them.
  const composerProtocolWithDatetimes = (stage: Record<string, unknown>) => {
    const base = createBaseProtocol();
    return {
      ...base,
      codebook: {
        ...base.codebook,
        node: {
          ...base.codebook.node,
          person: {
            ...base.codebook.node.person,
            variables: {
              ...base.codebook.node.person.variables,
              event_a: {
                name: 'EventA',
                type: 'datetime',
                validation: { sameAs: 'event_b' },
              },
              event_b: {
                name: 'EventB',
                type: 'datetime',
              },
            },
          },
        },
        edge: {
          ...base.codebook.edge,
          knows: {
            ...base.codebook.edge.knows,
            variables: {
              ...base.codebook.edge.knows.variables,
              edge_event_a: {
                name: 'EdgeEventA',
                type: 'datetime',
                validation: { sameAs: 'edge_event_b' },
              },
              edge_event_b: {
                name: 'EdgeEventB',
                type: 'datetime',
              },
            },
          },
        },
      },
      stages: [stage],
    };
  };

  it('rejects a nodeForm field overlay that desyncs a sameAs-joined datetime group, anchored at the field', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithDatetimes({
          ...baseStage,
          nodes: [
            {
              ...baseStage.nodes[0],
              form: {
                fields: [
                  {
                    id: 'field-1',
                    variable: 'event_a',
                    label: localized('event_a'),
                    component: ComponentTypes.DatePicker,
                    parameters: { type: 'year' },
                  },
                ],
              },
            },
          ],
        }),
      ),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    const issue = result.error.issues.find((candidate) =>
      candidate.message.includes(
        'leave its validation rules impossible to satisfy',
      ),
    );
    expect(issue?.path).toEqual([
      'stages',
      0,
      'nodes',
      0,
      'form',
      'fields',
      0,
      'parameters',
    ]);
  });

  it('rejects an edge form field overlay that desyncs a sameAs-joined datetime group, anchored at the field', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithDatetimes({
          ...baseStage,
          edges: [
            {
              id: 'edge-1',
              subject: { entity: 'edge', type: 'knows' },
              label: localized('Connection'),
              form: {
                fields: [
                  {
                    id: 'edge-field-1',
                    variable: 'edge_event_a',
                    label: localized('edge_event_a'),
                    component: ComponentTypes.DatePicker,
                    parameters: { type: 'month' },
                  },
                ],
              },
            },
          ],
        }),
      ),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    const issue = result.error.issues.find((candidate) =>
      candidate.message.includes(
        'leave its validation rules impossible to satisfy',
      ),
    );
    expect(issue?.path).toEqual([
      'stages',
      0,
      'edges',
      0,
      'form',
      'fields',
      0,
      'parameters',
    ]);
  });

  it('accepts a resolution-consistent overlay across both sameAs-joined fields', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithDatetimes({
          ...baseStage,
          nodes: [
            {
              ...baseStage.nodes[0],
              form: {
                fields: [
                  {
                    id: 'field-1',
                    variable: 'event_a',
                    label: localized('event_a'),
                    component: ComponentTypes.DatePicker,
                    parameters: { type: 'year' },
                  },
                  {
                    id: 'field-2',
                    variable: 'event_b',
                    label: localized('event_b'),
                    component: ComponentTypes.DatePicker,
                    parameters: { type: 'year' },
                  },
                ],
              },
            },
          ],
        }),
      ),
    );
    expect(
      result.success,
      JSON.stringify(!result.success && result.error.issues),
    ).toBe(true);
  });

  it('accepts an overlay that only touches one field when it matches the codebook default', () => {
    // event_b keeps the codebook default (full resolution, no override).
    // event_a's field overlay ALSO renders at full resolution (no `type`
    // set), so nothing has desynced.
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithDatetimes({
          ...baseStage,
          nodes: [
            {
              ...baseStage.nodes[0],
              form: {
                fields: [
                  {
                    id: 'field-1',
                    variable: 'event_a',
                    label: localized('event_a'),
                    component: ComponentTypes.DatePicker,
                  },
                ],
              },
            },
          ],
        }),
      ),
    );
    expect(result.success).toBe(true);
  });

  // Ninth-wave Finding 2: the codebook's own sameAs group is uniformly
  // year-resolution here (both event_a/event_b carry `parameters: { type:
  // 'year' }`), satisfying the per-subject codebook check on its own — only
  // a field OVERRIDE to full resolution desyncs the group. The previous
  // offending-field search only matched a DatePicker field carrying a
  // month/year `type`, so it never caught this direction.
  const composerProtocolWithCoarseDatetimes = (
    stage: Record<string, unknown>,
  ) => {
    const base = createBaseProtocol();
    return {
      ...base,
      codebook: {
        ...base.codebook,
        node: {
          ...base.codebook.node,
          person: {
            ...base.codebook.node.person,
            variables: {
              ...base.codebook.node.person.variables,
              event_a: {
                name: 'EventA',
                type: 'datetime',
                component: ComponentTypes.DatePicker,
                parameters: { type: 'year' },
                validation: { sameAs: 'event_b' },
              },
              event_b: {
                name: 'EventB',
                type: 'datetime',
                component: ComponentTypes.DatePicker,
                parameters: { type: 'year' },
              },
            },
          },
        },
      },
      stages: [stage],
    };
  };

  // Twelfth-wave Finding 1: a field that omits `parameters` INHERITS the
  // codebook variable's, exactly as the interview runtime resolves it
  // (`fieldParameters ?? codebookParameters`, see interview's
  // selectors/forms.ts). Re-declaring the component without repeating
  // `{ type: 'year' }` therefore still renders at year resolution and desyncs
  // nothing — the overlay previously wrote `parameters: undefined` over the
  // codebook's, falsely rejecting this protocol.
  it('accepts a nodeForm field that omits parameters, inheriting the codebook resolution', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithCoarseDatetimes({
          ...baseStage,
          nodes: [
            {
              ...baseStage.nodes[0],
              form: {
                fields: [
                  {
                    id: 'field-1',
                    variable: 'event_a',
                    label: localized('event_a'),
                    component: ComponentTypes.DatePicker,
                  },
                ],
              },
            },
          ],
        }),
      ),
    );
    expect(
      result.success,
      JSON.stringify(!result.success && result.error.issues),
    ).toBe(true);
  });

  it('rejects a nodeForm field declaring a resolution that differs from the coarse codebook baseline', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithCoarseDatetimes({
          ...baseStage,
          nodes: [
            {
              ...baseStage.nodes[0],
              form: {
                fields: [
                  {
                    id: 'field-1',
                    variable: 'event_a',
                    label: localized('event_a'),
                    component: ComponentTypes.DatePicker,
                    parameters: { type: 'month' },
                  },
                ],
              },
            },
          ],
        }),
      ),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    const issue = result.error.issues.find((candidate) =>
      candidate.message.includes(
        'leave its validation rules impossible to satisfy',
      ),
    );
    expect(issue?.path).toEqual([
      'stages',
      0,
      'nodes',
      0,
      'form',
      'fields',
      0,
      'parameters',
    ]);
  });

  // Inheritance is whole-object, not a deep merge — again mirroring the
  // runtime's `??`. A field declaring ANY parameters of its own replaces the
  // codebook's outright, so omitting `type` here really does render at full
  // resolution and desyncs the year-resolution group.
  it('rejects a nodeForm field whose own parameters drop the codebook resolution', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithCoarseDatetimes({
          ...baseStage,
          nodes: [
            {
              ...baseStage.nodes[0],
              form: {
                fields: [
                  {
                    id: 'field-1',
                    variable: 'event_a',
                    label: localized('event_a'),
                    component: ComponentTypes.DatePicker,
                    parameters: { min: '2020-01-01' },
                  },
                ],
              },
            },
          ],
        }),
      ),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    const issue = result.error.issues.find((candidate) =>
      candidate.message.includes(
        'leave its validation rules impossible to satisfy',
      ),
    );
    expect(issue?.path).toEqual([
      'stages',
      0,
      'nodes',
      0,
      'form',
      'fields',
      0,
      'parameters',
    ]);
  });

  it('rejects a nodeForm field overriding a coarse codebook baseline to full resolution via RelativeDatePicker', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithCoarseDatetimes({
          ...baseStage,
          nodes: [
            {
              ...baseStage.nodes[0],
              form: {
                fields: [
                  {
                    id: 'field-1',
                    variable: 'event_a',
                    label: localized('event_a'),
                    component: ComponentTypes.RelativeDatePicker,
                    parameters: { anchor: '2020-01-01' },
                  },
                ],
              },
            },
          ],
        }),
      ),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    const issue = result.error.issues.find((candidate) =>
      candidate.message.includes(
        'leave its validation rules impossible to satisfy',
      ),
    );
    expect(issue?.path).toEqual([
      'stages',
      0,
      'nodes',
      0,
      'form',
      'fields',
      0,
      'parameters',
    ]);
  });

  it('accepts a nodeForm field overriding one member to match a coarse codebook baseline', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithCoarseDatetimes({
          ...baseStage,
          nodes: [
            {
              ...baseStage.nodes[0],
              form: {
                fields: [
                  {
                    id: 'field-1',
                    variable: 'event_a',
                    label: localized('event_a'),
                    component: ComponentTypes.DatePicker,
                    parameters: { type: 'year' },
                  },
                ],
              },
            },
          ],
        }),
      ),
    );
    expect(
      result.success,
      JSON.stringify(!result.success && result.error.issues),
    ).toBe(true);
  });
});

describe('NetworkComposer stage-effective overlay contradictions (tenth-wave Finding 1)', () => {
  // Same shape as composerProtocolWithDatetimes above, but with codebook
  // variables that may carry their own DatePicker component/parameters so a
  // test can stage a contradiction in the codebook itself.
  const composerProtocolWith = (
    variables: Record<string, Record<string, unknown>>,
    stage: Record<string, unknown>,
  ) => {
    const base = createBaseProtocol();
    return {
      ...base,
      codebook: {
        ...base.codebook,
        node: {
          ...base.codebook.node,
          person: {
            ...base.codebook.node.person,
            variables: {
              ...base.codebook.node.person.variables,
              ...variables,
            },
          },
        },
      },
      stages: [stage],
    };
  };

  const sameAsDatetimePair = {
    event_a: {
      name: 'EventA',
      type: 'datetime',
      validation: { sameAs: 'event_b' },
    },
    event_b: { name: 'EventB', type: 'datetime' },
  };

  // The old check only re-ran the mixed-resolution query on the overlay, so a
  // same-resolution overlay contradiction of any other class slipped through:
  // here both fields render full-resolution DatePickers, but their pinned
  // (min = max) windows sit on different days, so the sameAs-joined pair can
  // never actually hold equal values.
  it('rejects fields pinning a sameAs-joined pair to disjoint fixed windows, anchored at the first field', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWith(sameAsDatetimePair, {
          ...baseStage,
          nodes: [
            {
              ...baseStage.nodes[0],
              form: {
                fields: [
                  {
                    id: 'field-1',
                    variable: 'event_a',
                    label: localized('event_a'),
                    component: ComponentTypes.DatePicker,
                    parameters: { min: '2020-01-01', max: '2020-01-01' },
                  },
                  {
                    id: 'field-2',
                    variable: 'event_b',
                    label: localized('event_b'),
                    component: ComponentTypes.DatePicker,
                    parameters: { min: '2020-06-01', max: '2020-06-01' },
                  },
                ],
              },
            },
          ],
        }),
      ),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    const issue = result.error.issues.find((candidate) =>
      candidate.message.includes(
        'leave its validation rules impossible to satisfy',
      ),
    );
    expect(issue?.message).toContain(
      'cannot be satisfied within their allowed ranges',
    );
    expect(issue?.path).toEqual([
      'stages',
      0,
      'nodes',
      0,
      'form',
      'fields',
      0,
      'parameters',
    ]);
  });

  // A contradiction the bare codebook already exhibits is the record-level
  // check's to report; the composer overlay (here replicating the codebook's
  // own component/parameters exactly) must not add a second issue at the
  // stage fields path.
  it('does not double-report a contradiction that exists purely in the codebook', () => {
    const contradictoryCodebookPair = {
      event_a: {
        name: 'EventA',
        type: 'datetime',
        component: ComponentTypes.DatePicker,
        parameters: { min: '2020-01-01', max: '2020-01-01' },
        validation: { sameAs: 'event_b' },
      },
      event_b: {
        name: 'EventB',
        type: 'datetime',
        component: ComponentTypes.DatePicker,
        parameters: { min: '2020-06-01', max: '2020-06-01' },
      },
    };
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWith(contradictoryCodebookPair, {
          ...baseStage,
          nodes: [
            {
              ...baseStage.nodes[0],
              form: {
                fields: [
                  {
                    id: 'field-1',
                    variable: 'event_a',
                    label: localized('event_a'),
                    component: ComponentTypes.DatePicker,
                    parameters: { min: '2020-01-01', max: '2020-01-01' },
                  },
                  {
                    id: 'field-2',
                    variable: 'event_b',
                    label: localized('event_b'),
                    component: ComponentTypes.DatePicker,
                    parameters: { min: '2020-06-01', max: '2020-06-01' },
                  },
                ],
              },
            },
          ],
        }),
      ),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    // The record-level path reports the codebook contradiction...
    expect(
      result.error.issues.some(
        (candidate) =>
          candidate.path.includes('codebook') &&
          candidate.message.includes(
            'cannot be satisfied within their allowed ranges',
          ),
      ),
    ).toBe(true);
    // ...and the node entry's form check stays silent for it.
    expect(
      result.error.issues.filter(
        (candidate) =>
          candidate.path[0] === 'stages' &&
          candidate.path[2] === 'nodes' &&
          candidate.path.includes('form'),
      ),
    ).toEqual([]);
  });
});

// Thirteenth-wave Finding 3: a composer field picks its own control from
// ComposerComponentSchema, which lists every renderable control rather than
// the ones legal for the variable it writes. Nothing previously compared the
// two, so a numeric variable rendered as a DatePicker parsed cleanly while
// the runtime persisted a date string into a numeric variable.
describe('NetworkComposer stage-field component/variable-type pairing', () => {
  const composerProtocolWithPersonVariables = (
    variables: Record<string, Record<string, unknown>>,
    stage: Record<string, unknown>,
  ) => {
    const base = createBaseProtocol();
    return {
      ...base,
      codebook: {
        ...base.codebook,
        node: {
          ...base.codebook.node,
          person: {
            ...base.codebook.node.person,
            variables: {
              ...base.codebook.node.person.variables,
              ...variables,
            },
          },
        },
      },
      stages: [stage],
    };
  };

  const nodeFormOnly = (fields: Record<string, unknown>[]) => ({
    ...baseStage,
    nodes: [{ ...baseStage.nodes[0], form: { fields } }],
    edges: [],
  });

  it('rejects a DatePicker field for a number variable, anchored at the component', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithPersonVariables(
          {},
          nodeFormOnly([
            {
              id: 'field-1',
              variable: 'age',
              label: localized('age'),
              component: ComponentTypes.DatePicker,
            },
          ]),
        ),
      ),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    const issue = result.error.issues.find((candidate) =>
      candidate.message.includes('cannot collect a number attribute'),
    );
    expect(issue?.message).toContain('Choose another input control.');
    expect(issue?.path).toEqual([
      'stages',
      0,
      'nodes',
      0,
      'form',
      'fields',
      0,
      'component',
    ]);
  });

  it('rejects a Number field for a categorical variable', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithPersonVariables(
          {},
          nodeFormOnly([
            {
              id: 'field-1',
              variable: 'category',
              label: localized('category'),
              component: ComponentTypes.Number,
            },
          ]),
        ),
      ),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(
      result.error.issues.some((candidate) =>
        candidate.message.includes('cannot collect a categorical attribute'),
      ),
    ).toBe(true);
  });

  it('rejects an illegal pairing in an edge form too', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithPersonVariables(
          {},
          {
            ...baseStage,
            nodes: [{ ...baseStage.nodes[0], form: { fields: [] } }],
            edges: [
              {
                id: 'edge-1',
                subject: { entity: 'edge', type: 'knows' },
                label: localized('Connection'),
                form: {
                  fields: [
                    {
                      id: 'edge-field-1',
                      variable: 'duration',
                      label: localized('duration'),
                      component: ComponentTypes.RadioGroup,
                    },
                  ],
                },
              },
            ],
          },
        ),
      ),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    const issue = result.error.issues.find((candidate) =>
      candidate.message.includes('cannot collect a number attribute'),
    );
    expect(issue?.path).toEqual([
      'stages',
      0,
      'edges',
      0,
      'form',
      'fields',
      0,
      'component',
    ]);
  });

  it.each([
    ['datetime', ComponentTypes.DatePicker],
    ['datetime', ComponentTypes.RelativeDatePicker],
  ])('accepts a %s variable rendered as %s', (_type, component) => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithPersonVariables(
          {
            event_a: {
              name: 'EventA',
              type: 'datetime',
            },
          },
          nodeFormOnly([
            {
              id: 'field-1',
              variable: 'event_a',
              label: localized('event_a'),
              component,
            },
          ]),
        ),
      ),
    );
    expect(
      result.success,
      JSON.stringify(!result.success && result.error.issues),
    ).toBe(true);
  });

  it.each([
    ['age', ComponentTypes.Number],
    ['name', ComponentTypes.Text],
    ['name', ComponentTypes.TextArea],
    ['category', ComponentTypes.CheckboxGroup],
    ['category', ComponentTypes.ToggleButtonGroup],
    ['strength', ComponentTypes.RadioGroup],
    ['strength', ComponentTypes.LikertScale],
  ])(
    'accepts the codebook variable %s rendered as %s',
    (variable, component) => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(
          composerProtocolWithPersonVariables(
            {},
            nodeFormOnly([
              {
                id: 'field-1',
                variable,
                label: localized(variable),
                component,
              },
            ]),
          ),
        ),
      );
      expect(
        result.success,
        JSON.stringify(!result.success && result.error.issues),
      ).toBe(true);
    },
  );

  it.each([
    ['boolean', ComponentTypes.Boolean],
    ['boolean', ComponentTypes.Toggle],
  ])('accepts a %s variable rendered as %s', (_type, component) => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithPersonVariables(
          {
            is_close: {
              name: 'IsClose',
              type: 'boolean',
            },
          },
          nodeFormOnly([
            {
              id: 'field-1',
              variable: 'is_close',
              label: localized('is_close'),
              component,
            },
          ]),
        ),
      ),
    );
    expect(
      result.success,
      JSON.stringify(!result.success && result.error.issues),
    ).toBe(true);
  });

  // Twenty-eighth-wave Finding 1: `options: []` on a componentless boolean
  // now passes the record-level shape rule (variable.ts), since a
  // componentless variable's rendering is decided by the composer field, not
  // the codebook. That means the genuinely broken pairing — a field that
  // actually RENDERS the variable through `Boolean` (which fresco-ui's
  // BooleanField renders with no buttons at all over an empty array) — has to
  // be caught here, where the field's own component is known.
  it('rejects a componentless boolean with empty options rendered as Boolean, anchored at the field', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithPersonVariables(
          {
            is_close: {
              name: 'IsClose',
              type: 'boolean',
              options: [],
            },
          },
          nodeFormOnly([
            {
              id: 'field-1',
              variable: 'is_close',
              label: localized('is_close'),
              component: ComponentTypes.Boolean,
            },
          ]),
        ),
      ),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    const issue = result.error.issues.find((candidate) =>
      candidate.message.includes('has no options for the buttons'),
    );
    expect(issue?.path).toEqual([
      'stages',
      0,
      'nodes',
      0,
      'form',
      'fields',
      0,
      'component',
    ]);
  });

  it('accepts a componentless boolean with empty options rendered as Toggle', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithPersonVariables(
          {
            is_close: {
              name: 'IsClose',
              type: 'boolean',
              options: [],
            },
          },
          nodeFormOnly([
            {
              id: 'field-1',
              variable: 'is_close',
              label: localized('is_close'),
              component: ComponentTypes.Toggle,
            },
          ]),
        ),
      ),
    );
    expect(
      result.success,
      JSON.stringify(!result.success && result.error.issues),
    ).toBe(true);
  });

  it('accepts a scalar variable rendered as a VisualAnalogScale', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithPersonVariables(
          {
            warmth: {
              name: 'Warmth',
              type: 'scalar',
            },
          },
          nodeFormOnly([
            {
              id: 'field-1',
              variable: 'warmth',
              label: localized('warmth'),
              component: ComponentTypes.VisualAnalogScale,
            },
          ]),
        ),
      ),
    );
    expect(
      result.success,
      JSON.stringify(!result.success && result.error.issues),
    ).toBe(true);
  });

  // The entity-attribute reference pass owns the missing-variable error; the
  // component check must skip such a field rather than crash on it.
  it('leaves a field naming a variable absent from the codebook to the reference pass', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithPersonVariables(
          {},
          nodeFormOnly([
            {
              id: 'field-1',
              variable: 'not_in_codebook',
              label: localized('not_in_codebook'),
              component: ComponentTypes.DatePicker,
            },
          ]),
        ),
      ),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(
      result.error.issues.some((candidate) =>
        candidate.message.includes('cannot render'),
      ),
    ).toBe(false);
  });

  // Thirteenth-wave Finding 1 note: the composer duplicate-variable check is
  // per form, but the SAME variable id in a nodeForm and an edge form is not
  // expressible in a valid protocol anyway — the codebook rejects a variable
  // record key reused across entity types. The per-form scope is covered at
  // stage level in network-composer.test.ts.
});

// Twentieth-wave Finding 3: each composer stage's overlay is a per-stage view.
// Reading an endpoint that a DIFFERENT composer stage renders through its
// codebook default invents a mismatch the runtime never has, so an endpoint
// whose effective rendering this form does not determine is left out of the
// overlay entirely.
describe('NetworkComposer cross-stage overlay resolution (twentieth-wave Finding 3)', () => {
  const composerProtocolWithStages = (stages: Record<string, unknown>[]) => {
    const base = createBaseProtocol();
    return {
      ...base,
      codebook: {
        ...base.codebook,
        node: {
          ...base.codebook.node,
          person: {
            ...base.codebook.node.person,
            variables: {
              ...base.codebook.node.person.variables,
              event_a: {
                name: 'EventA',
                type: 'datetime',
                validation: { sameAs: 'event_b' },
              },
              event_b: {
                name: 'EventB',
                type: 'datetime',
              },
            },
          },
        },
      },
      stages,
    };
  };

  const composerStage = (
    id: string,
    fields: Record<string, unknown>[],
  ): Record<string, unknown> => ({
    ...baseStage,
    id,
    nodes: [{ ...baseStage.nodes[0], form: { fields } }],
    edges: [],
  });

  // Both variables really are stored as 'YYYY' at interview time, so the
  // sameAs is satisfiable and neither stage may be rejected.
  it('accepts sameAs-joined variables rendered at matching resolutions by two different composer stages', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithStages([
          composerStage('nc1', [
            {
              id: 'field-1',
              variable: 'event_a',
              label: localized('event_a'),
              component: ComponentTypes.DatePicker,
              parameters: { type: 'year' },
            },
          ]),
          composerStage('nc2', [
            {
              id: 'field-1',
              variable: 'event_b',
              label: localized('event_b'),
              component: ComponentTypes.DatePicker,
              parameters: { type: 'year' },
            },
          ]),
        ]),
      ),
    );
    expect(
      result.success,
      JSON.stringify(!result.success && result.error.issues),
    ).toBe(true);
  });

  // Both endpoints are rendered by fields of ONE form, so their effective
  // renderings are known together and a genuine mismatch is still reported.
  it('still rejects differing resolutions rendered by one composer form', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithStages([
          composerStage('nc1', [
            {
              id: 'field-1',
              variable: 'event_a',
              label: localized('event_a'),
              component: ComponentTypes.DatePicker,
              parameters: { type: 'year' },
            },
            {
              id: 'field-2',
              variable: 'event_b',
              label: localized('event_b'),
              component: ComponentTypes.DatePicker,
              parameters: { type: 'month' },
            },
          ]),
        ]),
      ),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    const issue = result.error.issues.find((candidate) =>
      candidate.message.includes(
        'leave its validation rules impossible to satisfy',
      ),
    );
    expect(issue?.message).toContain(
      'cannot be satisfied within their allowed ranges',
    );
  });

  // The partner is not overridden by ANY composer field, so its codebook
  // default IS its effective rendering everywhere and the pair stays checked.
  it('still rejects an override against a partner no composer field overrides', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWithStages([
          composerStage('nc1', [
            {
              id: 'field-1',
              variable: 'event_a',
              label: localized('event_a'),
              component: ComponentTypes.DatePicker,
              parameters: { type: 'year' },
            },
          ]),
          composerStage('nc2', [
            {
              id: 'field-1',
              variable: 'age',
              label: localized('age'),
              component: ComponentTypes.Number,
            },
          ]),
        ]),
      ),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    const issue = result.error.issues.find((candidate) =>
      candidate.message.includes(
        'leave its validation rules impossible to satisfy',
      ),
    );
    expect(issue?.message).toContain(
      'cannot be satisfied within their allowed ranges',
    );
  });
});

// The skip-if-already-in-the-codebook baseline must be computed over the same
// visible subset as the overlay: a contradiction's identity carries its
// equality-group membership, so a baseline taken over the FULL codebook keys
// differently once a group member is dropped, and the codebook's own
// contradiction gets re-reported at the stage path.
describe('NetworkComposer overlay baseline tracks the visible subset', () => {
  it('does not re-report a codebook contradiction whose group loses a member to another stage', () => {
    const base = createBaseProtocol();
    const pinned = (min: string) => ({
      component: ComponentTypes.DatePicker,
      parameters: { min, max: min },
    });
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
              event_a: {
                name: 'EventA',
                type: 'datetime',
                ...pinned('2020-01-01'),
                validation: { sameAs: 'event_b' },
              },
              event_b: {
                name: 'EventB',
                type: 'datetime',
                ...pinned('2020-06-01'),
              },
              event_c: {
                name: 'EventC',
                type: 'datetime',
                validation: { sameAs: 'event_a' },
              },
            },
          },
        },
      },
      stages: [
        {
          ...baseStage,
          id: 'nc1',
          nodes: [
            {
              ...baseStage.nodes[0],
              form: {
                fields: [
                  {
                    variable: 'event_a',
                    label: localized('event_a'),
                    ...pinned('2020-01-01'),
                  },
                ],
              },
            },
          ],
          edges: [],
        },
        {
          ...baseStage,
          id: 'nc2',
          nodes: [
            {
              ...baseStage.nodes[0],
              form: {
                fields: [
                  {
                    id: 'field-1',
                    variable: 'event_c',
                    label: localized('event_c'),
                    component: ComponentTypes.DatePicker,
                  },
                ],
              },
            },
          ],
          edges: [],
        },
      ],
    };
    const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
    expect(result.success).toBe(false);
    if (result.success) return;
    // The record-level check owns the codebook's own contradiction...
    expect(
      result.error.issues.some(
        (candidate) =>
          candidate.path.includes('codebook') &&
          candidate.message.includes(
            'cannot be satisfied within their allowed ranges',
          ),
      ),
    ).toBe(true);
    // ...and no composer form re-reports it.
    expect(
      result.error.issues.filter((candidate) =>
        candidate.message.includes(
          'leave its validation rules impossible to satisfy',
        ),
      ),
    ).toEqual([]);
  });
});

// Thirtieth-wave Finding 1: an override can break a pair it never names. A
// field pinning EventA's floor propagates through EventA's `sameAs` group
// into EventB, making EventB's own comparator against the pinned EventC
// infeasible — the analyser reports participants [EventB, EventC] only, so
// the participant-membership anchor found no field and dropped the
// contradiction, silently accepting a stage whose form is unusable.
describe('NetworkComposer overlay contradictions among non-overridden variables (thirtieth-wave Finding 1)', () => {
  const composerProtocolWith = (
    variables: Record<string, Record<string, unknown>>,
    stage: Record<string, unknown>,
  ) => {
    const base = createBaseProtocol();
    return {
      ...base,
      codebook: {
        ...base.codebook,
        node: {
          ...base.codebook.node,
          person: {
            ...base.codebook.node.person,
            variables: {
              ...base.codebook.node.person.variables,
              ...variables,
            },
          },
        },
      },
      stages: [stage],
    };
  };

  // EventA sameAs EventB; EventB < EventC; EventC pinned to one day. The
  // codebook alone is satisfiable (EventA/EventB carry no bounds of their
  // own) — only a field's floor override on EventA can break EventB < EventC.
  const propagationTrio = {
    event_a: {
      name: 'EventA',
      type: 'datetime',
      validation: { sameAs: 'event_b' },
    },
    event_b: {
      name: 'EventB',
      type: 'datetime',
      validation: { lessThanVariable: 'event_c' },
    },
    event_c: {
      name: 'EventC',
      type: 'datetime',
      component: ComponentTypes.DatePicker,
      parameters: { min: '2020-01-01', max: '2020-01-01' },
    },
  };

  const floorField = {
    id: 'field-L1422',
    variable: 'event_a',
    label: localized('event_a'),
    component: ComponentTypes.DatePicker,
    parameters: { min: '2020-01-01' },
  };

  it('rejects an override whose floor breaks a comparator between two non-overridden variables, anchored at the causing field', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWith(propagationTrio, {
          ...baseStage,
          nodes: [{ ...baseStage.nodes[0], form: { fields: [floorField] } }],
          edges: [],
        }),
      ),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    const composerIssues = result.error.issues.filter((candidate) =>
      candidate.message.includes('The settings of the Network Composer field'),
    );
    expect(composerIssues).toHaveLength(1);
    const [issue] = composerIssues;
    // The wrapper names the causing field's variable; the analyser's message
    // names the broken pair.
    expect(issue?.message).toContain('"EventA"');
    expect(issue?.message).toContain('EventB');
    expect(issue?.message).toContain('EventC');
    expect(issue?.path).toEqual([
      'stages',
      0,
      'nodes',
      0,
      'form',
      'fields',
      0,
      'parameters',
    ]);
  });

  it('anchors at the first reference-connected field, skipping unrelated fields', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWith(propagationTrio, {
          ...baseStage,
          nodes: [
            {
              ...baseStage.nodes[0],
              form: {
                fields: [
                  {
                    id: 'field-1',
                    variable: 'age',
                    label: localized('age'),
                    component: ComponentTypes.Number,
                  },
                  floorField,
                ],
              },
            },
          ],
          edges: [],
        }),
      ),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    const issue = result.error.issues.find((candidate) =>
      candidate.message.includes('The settings of the Network Composer field'),
    );
    expect(issue?.path).toEqual([
      'stages',
      0,
      'nodes',
      0,
      'form',
      'fields',
      1,
      'parameters',
    ]);
  });

  it('accepts the same codebook when the field carries no floor override', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWith(propagationTrio, {
          ...baseStage,
          nodes: [
            {
              ...baseStage.nodes[0],
              form: {
                fields: [
                  {
                    id: 'field-1',
                    variable: 'event_a',
                    label: localized('event_a'),
                    component: ComponentTypes.DatePicker,
                  },
                ],
              },
            },
          ],
          edges: [],
        }),
      ),
    );
    expect(
      result.success,
      JSON.stringify(!result.success && result.error.issues),
    ).toBe(true);
  });

  // When the CODEBOOK itself already breaks EventB < EventC (EventB's floor
  // comes from its own codebook parameters), the record-level check owns the
  // report and the stage must stay silent even though no participant is a
  // field here either.
  it('does not re-report a baseline-present contradiction between non-overridden variables at the stage', () => {
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWith(
          {
            ...propagationTrio,
            event_b: {
              ...propagationTrio.event_b,
              component: ComponentTypes.DatePicker,
              parameters: { min: '2020-01-01' },
            },
          },
          {
            ...baseStage,
            nodes: [{ ...baseStage.nodes[0], form: { fields: [floorField] } }],
            edges: [],
          },
        ),
      ),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(
      result.error.issues.some(
        (candidate) =>
          candidate.path.includes('codebook') &&
          candidate.message.includes(
            'cannot be satisfied within their allowed ranges',
          ),
      ),
    ).toBe(true);
    expect(
      result.error.issues.filter((candidate) =>
        candidate.message.includes(
          'The settings of the Network Composer field',
        ),
      ),
    ).toEqual([]);
  });

  // A pair only provable in stage-effective mode (two singleton-domain
  // Booleans joined by differentFrom) that no composer field anywhere
  // overrides and this form never renders is latent codebook state, not this
  // overlay's introduction: it appears identically in the stage-effective
  // baseline and must not be reported at the stage (and record-level mode
  // never judges it either, so the protocol stays accepted).
  it('accepts a latent stage-effective-only pair this form never renders', () => {
    const trueOnly = [{ label: localized('Yes'), value: true }];
    const result = ProtocolSchemaV9.safeParse(
      withFinishStage(
        composerProtocolWith(
          {
            flag_a: {
              name: 'FlagA',
              type: 'boolean',
              component: ComponentTypes.Boolean,
              options: trueOnly,
              validation: { differentFrom: 'flag_b' },
            },
            flag_b: {
              name: 'FlagB',
              type: 'boolean',
              component: ComponentTypes.Boolean,
              options: trueOnly,
            },
          },
          {
            ...baseStage,
            nodes: [
              {
                ...baseStage.nodes[0],
                form: {
                  fields: [
                    {
                      id: 'field-1',
                      variable: 'age',
                      label: localized('age'),
                      component: ComponentTypes.Number,
                    },
                  ],
                },
              },
            ],
            edges: [],
          },
        ),
      ),
    );
    expect(
      result.success,
      JSON.stringify(!result.success && result.error.issues),
    ).toBe(true);
  });
});

describe('Network Composer node entries', () => {
  const colleagueEntry = {
    id: 'colleagueEntry',
    subject: { entity: 'node' as const, type: 'colleague' },
    label: localized('Colleague'),
    quickAdd: 'colleagueName',
  };
  const twoEntries = {
    ...baseStage,
    nodes: [baseStage.nodes[0], colleagueEntry],
  };
  const issuesOf = (
    stage: Record<string, unknown>,
    protocol = composerProtocol(stage),
  ) => parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol)));

  it('accepts a stage with two node entries (control)', () => {
    expect(issuesOf(twoEntries)).toEqual([]);
  });

  it("a Composer node entry's quickAdd resolves against the entry's type on a stage with two entries", () => {
    expect(
      issuesOf({
        ...twoEntries,
        nodes: [
          { ...baseStage.nodes[0], quickAdd: 'colleagueName' },
          { ...colleagueEntry, quickAdd: 'name' },
        ],
      }).map(({ path }) => path),
    ).toEqual(['stages.0.nodes.0.quickAdd', 'stages.0.nodes.1.quickAdd']);
  });

  it('rejects an unknown variable on every per-type row of a two-type Network Composer', () => {
    const missingField = (id: string) => ({
      fields: [
        {
          id,
          variable: 'missing',
          component: ComponentTypes.Text,
          label: localized('Missing?'),
        },
      ],
    });
    expect(
      issuesOf({
        ...twoEntries,
        nodes: [
          { ...baseStage.nodes[0], form: missingField('missing-person') },
          { ...colleagueEntry, form: missingField('missing-colleague') },
        ],
      }).map(({ path }) => path),
    ).toEqual([
      'stages.0.nodes.0.form.fields.0.variable',
      'stages.0.nodes.1.form.fields.0.variable',
    ]);
  });

  it("checks a later node entry's form controls against that entry's own type", () => {
    const issues = issuesOf({
      ...twoEntries,
      nodes: [
        baseStage.nodes[0],
        {
          ...colleagueEntry,
          form: {
            fields: [
              {
                id: 'colleague-department',
                variable: 'department',
                component: ComponentTypes.DatePicker,
                label: localized('Department?'),
              },
            ],
          },
        },
      ],
    });
    const issue = issues.find(
      ({ path }) => path === 'stages.0.nodes.1.form.fields.0.component',
    );
    expect(issue?.message).toContain('cannot collect a text attribute');
  });

  it("convexHullVariable resolves against the only node entry's type", () => {
    expect(issuesOf({ ...baseStage, convexHullVariable: 'category' })).toEqual(
      [],
    );
    expect(
      issuesOf({
        ...baseStage,
        nodes: [{ ...colleagueEntry, form: undefined }],
        convexHullVariable: 'category',
      }).map(({ path }) => path),
    ).toContain('stages.0.convexHullVariable');
  });

  it('rejects convexHullVariable with two node entries', () => {
    expect(
      issuesOf({ ...twoEntries, convexHullVariable: 'category' }),
    ).toContainEqual({
      path: 'stages.0.convexHullVariable',
      code: 'custom',
      message:
        'A Network Composer can draw groups only when it has one node entry.',
    });
  });

  it('rejects a Composer edge entry whose type allows no pair', () => {
    const protocol = composerProtocol(baseStage);
    const edgeTypes: Record<string, unknown> = protocol.codebook.edge;
    edgeTypes.knows = {
      ...protocol.codebook.edge.knows,
      endpointRules: [{ sourceType: 'colleague', targetType: 'colleague' }],
    };
    expect(issuesOf(baseStage, protocol)).toContainEqual({
      path: 'stages.0.edges.0.subject.type',
      code: 'custom',
      message:
        'Edge type "Knows" allows no connection between the node types this stage adds.',
    });
    expect(issuesOf(twoEntries, { ...protocol, stages: [twoEntries] })).toEqual(
      [],
    );
  });

  describe('a condition about the node', () => {
    const conditionId = '7c1f0d52-3b8e-4d7a-9f1c-2a6b5e4d3c21';
    const conditionName = `condition_${conditionId.replaceAll('-', '_')}`;
    const withCondition = (rest: readonly unknown[]) => {
      const [entry] = baseStage.nodes;
      return {
        ...baseStage,
        conditions: {
          [conditionId]: {
            about: 'node',
            rules: [
              {
                id: 'composer-rule',
                type: 'node',
                options: {
                  type: 'person',
                  attribute: 'age',
                  operator: 'EXISTS',
                },
              },
            ],
          },
        },
        nodes: [
          {
            ...entry,
            form: {
              fields: [
                {
                  id: 'conditional-field',
                  variable: 'age',
                  component: ComponentTypes.Number,
                  label: localized(
                    `{${conditionName}, select, true {Age again?} other {Age?}}`,
                  ),
                },
              ],
            },
          },
          ...rest,
        ],
      };
    };

    it('rejects a node rule in a Composer condition about the node with two entries', () => {
      expect(
        issuesOf(withCondition([colleagueEntry])).map(({ path }) => path),
      ).toContain(`stages.0.conditions.${conditionId}.rules.0.type`);
    });

    it('accepts a node rule in a Composer condition about the node with one entry', () => {
      expect(issuesOf(withCondition([]))).toEqual([]);
    });
  });
});
