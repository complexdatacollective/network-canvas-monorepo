import { describe, expect, it } from 'vitest';

import { loadCatalog } from '@codaco/app-i18n/locales';
import { createAppIntl } from '@codaco/app-i18n/messages';
import {
  printContentDocument,
  type Stage,
  type StructuralCodebook,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  isUnanswered,
  type NcNode,
} from '@codaco/shared-consts';

import { ENGLISH_FORMS } from '../../../__tests__/englishForms.ts';
import { generateNetwork } from '../../../generateNetwork.ts';
import { protocolUtilitiesCatalogLoaders } from '../../../locales/catalogs.ts';
import { formatConstraintConflictReason } from '../../../messages.ts';
import { resolveGenerationConfig } from '../../config.ts';
import { CONTENT_STAGE_TYPES } from '../../contentStages.ts';
import { SyntheticDataConstraintError } from '../error.ts';
import { analyseFeasibility } from '../feasibility.ts';
import { textFormatRuleBroken } from '../textFormat.ts';
import { MAX_TEXT_DRAW_LENGTH, textFormatDrawFor } from '../valueSpace.ts';

const config = resolveGenerationConfig({ today: '2026-07-27' });
const spanishMessages = await loadCatalog(
  'es',
  protocolUtilitiesCatalogLoaders,
);

const nameGenerator = {
  id: 'stage-1',
  type: 'NameGenerator',
  maxNodesNotice: {
    en: 'You have completed this task. Click the next arrow to continue.',
  },
  label: 'Name generator',
  subject: { entity: 'node', types: ['person'] },
  prompts: [{ id: 'p1', text: 'Name people' }],
  behaviours: { maxNodes: 8 },
} as unknown as Stage;

// Ego's attributes stay empty until an ego-subject stage writes them, so a
// codebook's ego variables are only analysed when the stage list has one.
const egoForm = {
  id: 'stage-ef',
  type: 'EgoForm',
  label: 'About you',
  form: {
    title: 'About you',
    fields: [{ id: 'field-1', variable: 'name', prompt: 'Your name' }],
  },
} as unknown as Stage;

/** An Ego Form that asks `variable`: an Ego Form writes only what it asks. */
const egoFormAsking = (variable: string): Stage =>
  ({
    ...egoForm,
    form: { fields: [{ id: 'field-1', variable, prompt: 'Question' }] },
  }) as unknown as Stage;

/**
 * An Alter Form that asks `variables` of every person who exists by then, so
 * the interview checks their rules on each of them.
 */
/**
 * The name generator, required to add as many people as it can (8): the
 * protocol is refused only when the people that a stage must add need more
 * values than there are.
 */
const requiredNameGenerator = {
  ...nameGenerator,
  behaviours: { minNodes: 8, maxNodes: 8 },
} as unknown as Stage;

const alterFormAsking = (...variables: string[]): Stage =>
  ({
    id: 'stage-alter-form',
    type: 'AlterForm',
    label: 'About each person',
    subject: { entity: 'node', types: ['person'] },
    form: {
      fields: variables.map((variable) => ({
        id: `field-${variable}`,
        variable,
        prompt: 'Question',
      })),
    },
  }) as unknown as Stage;

function codebookWith(variables: Record<string, unknown>): StructuralCodebook {
  return {
    node: {
      person: {
        color: 'node-color-seq-1',
        variables,
      },
    },
  } as unknown as StructuralCodebook;
}

describe('analyseFeasibility', () => {
  it('reports nothing for a satisfiable codebook', () => {
    const codebook = codebookWith({
      name: { name: 'Name', type: 'text', validation: { required: true } },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  it('reports minLength above maxLength', () => {
    const codebook = codebookWith({
      name: {
        name: 'Name',
        type: 'text',
        validation: { required: true, minLength: 24, maxLength: 10 },
      },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.variableNames).toEqual(['Name']);
    expect(conflicts[0]?.rules.toSorted()).toEqual(['maxLength', 'minLength']);
  });

  it('reports minValue above maxValue', () => {
    const codebook = codebookWith({
      age: {
        name: 'Age',
        type: 'number',
        validation: { required: true, minValue: 50, maxValue: 20 },
      },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toHaveLength(
      1,
    );
  });

  it('reports a required variable whose ceiling permits only an empty selection', () => {
    const codebook = codebookWith({
      tags: {
        name: 'Tags',
        type: 'categorical',
        options: [
          { label: 'A', value: 'a' },
          { label: 'B', value: 'b' },
        ],
        validation: { required: true, maxSelected: 0 },
      },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.rules).toEqual(['required', 'maxSelected']);
  });

  it('leaves a zero ceiling alone when the variable is not required', () => {
    const codebook = codebookWith({
      tags: {
        name: 'Tags',
        type: 'categorical',
        options: [
          { label: 'A', value: 'a' },
          { label: 'B', value: 'b' },
        ],
        validation: { maxSelected: 0 },
      },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  it('reports a required variable whose ceiling permits only an empty string', () => {
    const codebook = codebookWith({
      name: {
        name: 'Name',
        type: 'text',
        validation: { required: true, maxLength: 0 },
      },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.rules).toEqual(['required', 'maxLength']);
  });

  it('leaves a zero length ceiling alone when the variable is not required', () => {
    const codebook = codebookWith({
      name: { name: 'Name', type: 'text', validation: { maxLength: 0 } },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  it('reports a length ceiling below zero on a required answer', () => {
    const codebook = codebookWith({
      name: {
        name: 'Name',
        type: 'text',
        validation: { required: true, maxLength: -1 },
      },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.rules).toEqual(['maxLength']);
    expect(conflicts[0]?.reason).toBe('maxLength -1 permits no string at all');
  });

  it('reports a selection ceiling below zero on a required answer', () => {
    const codebook = codebookWith({
      tags: {
        name: 'Tags',
        type: 'categorical',
        options: [
          { label: 'A', value: 'a' },
          { label: 'B', value: 'b' },
        ],
        validation: { required: true, maxSelected: -1 },
      },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.rules).toEqual(['maxSelected']);
    expect(conflicts[0]?.reason).toBe(
      'maxSelected -1 permits no selection at all',
    );
  });

  // A floor below zero is vacuous rather than contradictory: no string is
  // shorter and no selection smaller, so both validators pass every value.
  it('leaves a length floor below zero alone', () => {
    const codebook = codebookWith({
      name: { name: 'Name', type: 'text', validation: { minLength: -1 } },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  it('leaves a selection floor below zero alone', () => {
    const codebook = codebookWith({
      tags: {
        name: 'Tags',
        type: 'categorical',
        options: [
          { label: 'A', value: 'a' },
          { label: 'B', value: 'b' },
        ],
        validation: { minSelected: -1 },
      },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  // Numbers have no floor at zero, so a range entirely below it is ordinary.
  it('leaves value bounds below zero alone', () => {
    const codebook = codebookWith({
      balance: {
        name: 'Balance',
        type: 'number',
        validation: { minValue: -10, maxValue: -1 },
      },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  it('counts a duplicated option value once against minSelected', () => {
    // Two entries carrying one value offer a participant one thing to pick,
    // and the draw collapses them to a single selection. Counting entries
    // would accept this floor and leave the draw emitting `['a']`, which the
    // form rejects as too few selected.
    const codebook = codebookWith({
      tags: {
        name: 'Tags',
        type: 'categorical',
        options: [
          { label: 'A', value: 'a' },
          { label: 'Also A', value: 'a' },
        ],
        validation: { required: true, minSelected: 2 },
      },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.reason).toContain('exceeds the 1 available options');
  });

  it('leaves a floor its distinct options can meet alone', () => {
    const codebook = codebookWith({
      tags: {
        name: 'Tags',
        type: 'categorical',
        options: [
          { label: 'A', value: 'a' },
          { label: 'Also A', value: 'a' },
          { label: 'B', value: 'b' },
        ],
        validation: { minSelected: 2 },
      },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  it('reports minSelected above the option count', () => {
    const codebook = codebookWith({
      tags: {
        name: 'Tags',
        type: 'categorical',
        options: [
          { label: 'A', value: 'a' },
          { label: 'B', value: 'b' },
        ],
        validation: { required: true, minSelected: 3 },
      },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toHaveLength(
      1,
    );
  });

  it('reports sameAs and differentFrom naming the same target', () => {
    const codebook = codebookWith({
      a: { name: 'A', type: 'text', validation: { required: true } },
      b: {
        name: 'B',
        type: 'text',
        validation: { required: true, sameAs: 'a', differentFrom: 'a' },
      },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.rules.toSorted()).toEqual(['differentFrom', 'sameAs']);
    expect(conflicts[0]?.reason).toBe(
      'these attributes are required to be both equal and different',
    );
  });

  it('reports a non-strict comparator cycle whose members cannot overlap', () => {
    // `a >= b` and `b >= a` merge into one equality group. Each variable's own
    // range holds values; the one value they have to share has to be at least 3
    // and at most 0.
    const codebook = codebookWith({
      a: {
        name: 'A',
        type: 'number',
        validation: {
          required: true,
          maxValue: 0,
          greaterThanOrEqualToVariable: 'b',
        },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: {
          required: true,
          minValue: 3,
          maxValue: 5,
          greaterThanOrEqualToVariable: 'a',
        },
      },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.variableNames).toEqual(['A', 'B']);
    expect(conflicts[0]?.rules).toEqual([
      'greaterThanOrEqualToVariable',
      'minValue',
      'maxValue',
    ]);
    expect(conflicts[0]?.reason).toContain('bounds do not overlap');
    expect(conflicts[0]?.reason).toContain('minValue 3 exceeds maxValue 0');
  });

  it('reports a sameAs group closed by a comparator that cannot overlap', () => {
    const codebook = codebookWith({
      a: {
        name: 'A',
        type: 'number',
        validation: { required: true, minValue: 1, maxValue: 5, sameAs: 'b' },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: {
          required: true,
          maxValue: 0,
          greaterThanOrEqualToVariable: 'a',
        },
      },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.variableNames).toEqual(['A', 'B']);
    expect(conflicts[0]?.reason).toContain('minValue 1 exceeds maxValue 0');
  });

  it('reports a sameAs group whose members cannot overlap, with no comparator', () => {
    const codebook = codebookWith({
      a: {
        name: 'A',
        type: 'number',
        validation: { required: true, minValue: 1, maxValue: 5, sameAs: 'b' },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: { required: true, maxValue: 0 },
      },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.variableNames).toEqual(['A', 'B']);
    expect(conflicts[0]?.rules).toEqual(['sameAs', 'minValue', 'maxValue']);
  });

  it('reports a three-variable non-strict cycle that cannot overlap', () => {
    const codebook = codebookWith({
      a: {
        name: 'A',
        type: 'number',
        validation: {
          required: true,
          minValue: 4,
          maxValue: 8,
          greaterThanOrEqualToVariable: 'c',
        },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: {
          required: true,
          minValue: 0,
          maxValue: 10,
          greaterThanOrEqualToVariable: 'a',
        },
      },
      c: {
        name: 'C',
        type: 'number',
        validation: {
          required: true,
          minValue: 0,
          maxValue: 3,
          greaterThanOrEqualToVariable: 'b',
        },
      },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.variableNames).toEqual(['A', 'B', 'C']);
    expect(conflicts[0]?.reason).toContain('minValue 4 exceeds maxValue 3');
  });

  it('reports a group whose lengths cannot overlap', () => {
    const codebook = codebookWith({
      a: {
        name: 'A',
        type: 'text',
        validation: { required: true, maxLength: 4, sameAs: 'b' },
      },
      b: {
        name: 'B',
        type: 'text',
        validation: { required: true, minLength: 8 },
      },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.rules).toEqual(['sameAs', 'minLength', 'maxLength']);
    expect(conflicts[0]?.reason).toContain('minLength 8 exceeds maxLength 4');
  });

  it('reports the group as well where one member crosses its own bounds', () => {
    // Correcting what the per-variable conflict names does not settle the
    // group: A's own pair put right at maxLength 12 still leaves the value the
    // two share needing to be both at least 10 and at most 4.
    const codebook = codebookWith({
      a: {
        name: 'A',
        type: 'text',
        validation: {
          required: true,
          minLength: 10,
          maxLength: 2,
          sameAs: 'b',
        },
      },
      b: {
        name: 'B',
        type: 'text',
        validation: { required: true, maxLength: 4 },
      },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(2);
    expect(conflicts[0]?.variableNames).toEqual(['A']);
    expect(conflicts[0]?.reason).toBe('minLength 10 exceeds maxLength 2');

    expect(conflicts[1]?.variableNames).toEqual(['A', 'B']);
    expect(conflicts[1]?.reason).toContain('bounds do not overlap');
    expect(conflicts[1]?.reason).toContain(
      'minLength 10 exceeds maxLength 2, which one of these attributes already ' +
        'declares on its own',
    );
  });

  it('words a group conflict no member declares on its own without that clause', () => {
    const codebook = codebookWith({
      a: {
        name: 'A',
        type: 'text',
        validation: { required: true, minLength: 10, sameAs: 'b' },
      },
      b: {
        name: 'B',
        type: 'text',
        validation: { required: true, maxLength: 4 },
      },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.reason).toContain('minLength 10 exceeds maxLength 4');
    expect(conflicts[0]?.reason).not.toContain('already declares on its own');
  });

  it('accepts a group whose members bounds do overlap', () => {
    const codebook = codebookWith({
      a: {
        name: 'A',
        type: 'number',
        validation: { minValue: 1, maxValue: 5, sameAs: 'b' },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: { minValue: 3, maxValue: 8 },
      },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  it('accepts a variable declared both at least and at most another', () => {
    const codebook = codebookWith({
      a: {
        name: 'A',
        type: 'number',
        validation: {
          greaterThanOrEqualToVariable: 'b',
          lessThanOrEqualToVariable: 'b',
        },
      },
      b: { name: 'B', type: 'number' },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  it('reports a variable declared both above and below another once', () => {
    const codebook = codebookWith({
      a: {
        name: 'A',
        type: 'number',
        validation: {
          required: true,
          greaterThanVariable: 'b',
          lessThanVariable: 'b',
        },
      },
      b: { name: 'B', type: 'number', validation: { required: true } },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.reason).toContain('cycle');
  });

  it('reports a strict comparator cycle', () => {
    const codebook = codebookWith({
      a: {
        name: 'A',
        type: 'number',
        validation: { required: true, greaterThanVariable: 'b' },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: { required: true, greaterThanVariable: 'a' },
      },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.reason).toContain('cycle');
  });

  it('reports disjoint bounds across a comparator', () => {
    const codebook = codebookWith({
      low: {
        name: 'Low',
        type: 'number',
        validation: { required: true, maxValue: 5 },
      },
      high: {
        name: 'High',
        type: 'number',
        validation: { required: true, minValue: 10, lessThanVariable: 'low' },
      },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toHaveLength(
      1,
    );
  });

  it('accepts bounds that touch across a non-strict lower comparator', () => {
    const codebook = codebookWith({
      high: {
        name: 'High',
        type: 'number',
        validation: { maxValue: 10, greaterThanOrEqualToVariable: 'low' },
      },
      low: { name: 'Low', type: 'number', validation: { minValue: 10 } },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  it('accepts bounds that touch across a non-strict upper comparator', () => {
    const codebook = codebookWith({
      low: {
        name: 'Low',
        type: 'number',
        validation: { minValue: 3, lessThanOrEqualToVariable: 'high' },
      },
      high: { name: 'High', type: 'number', validation: { maxValue: 3 } },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  it('accepts bounds that leave one satisfying value across a strict comparator', () => {
    const codebook = codebookWith({
      high: {
        name: 'High',
        type: 'number',
        validation: { maxValue: 6, greaterThanVariable: 'low' },
      },
      low: { name: 'Low', type: 'number', validation: { minValue: 5 } },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  it('reports bounds that cannot reach a non-strict comparator target', () => {
    const codebook = codebookWith({
      high: {
        name: 'High',
        type: 'number',
        validation: {
          required: true,
          maxValue: 9,
          greaterThanOrEqualToVariable: 'low',
        },
      },
      low: {
        name: 'Low',
        type: 'number',
        validation: { required: true, minValue: 10 },
      },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.rules).toEqual(['greaterThanOrEqualToVariable']);
  });

  it('reports a chain of comparisons too long for the range it runs in', () => {
    // Every pair fits: `a < b` and `b < c` each have room in `[0, 0.01]`.
    // The three together need three distinct values, and a number between
    // those bounds can only be 0 or 0.01.
    const codebook = codebookWith({
      a: {
        name: 'A',
        type: 'number',
        validation: { required: true, minValue: 0, maxValue: 0.01 },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: {
          required: true,
          minValue: 0,
          maxValue: 0.01,
          greaterThanVariable: 'a',
        },
      },
      c: {
        name: 'C',
        type: 'number',
        validation: {
          required: true,
          minValue: 0,
          maxValue: 0.01,
          greaterThanVariable: 'b',
        },
      },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.variableNames).toEqual(['A', 'B', 'C']);
    expect(conflicts[0]?.rules).toEqual(['greaterThanVariable']);
    expect(conflicts[0]?.reason).toContain('do not fit inside the bounds');
  });

  // The schema and the interview accept any number between whole bounds, so
  // three answers on [0, 1] that each must be greater than the one before
  // are 0, 0.5 and 1 (and a `unique` count on [1, 5] for eight people has
  // decimals to spare). The generator accepts what the schema accepts.
  it('accepts what decimals between whole bounds can answer', () => {
    const chained = codebookWith({
      a: {
        name: 'A',
        type: 'number',
        validation: { minValue: 0, maxValue: 1 },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: { minValue: 0, maxValue: 1, greaterThanVariable: 'a' },
      },
      c: {
        name: 'C',
        type: 'number',
        validation: { minValue: 0, maxValue: 1, greaterThanVariable: 'b' },
      },
    });
    const counted = codebookWith({
      visits: {
        name: 'Visits',
        type: 'number',
        validation: { minValue: 1, maxValue: 5, unique: true },
      },
    });

    expect(analyseFeasibility(chained, [nameGenerator], config)).toEqual([]);
    expect(analyseFeasibility(counted, [nameGenerator], config)).toEqual([]);
  });

  it('names the types, not the bounds, for a number compared against a date', () => {
    // The bounds here are fine at any width: `compareVariables` cannot order a
    // number against a date at all. A message about bounds would send the
    // protocol's author to widen a range that was never the problem.
    const codebook = codebookWith({
      age: {
        name: 'Age',
        type: 'number',
        validation: { required: true, minValue: 1, maxValue: 100 },
      },
      born: {
        name: 'Born',
        type: 'datetime',
        component: 'DatePicker',
        parameters: { type: 'full', min: '2000-01-01', max: '2010-12-31' },
        validation: { required: true, greaterThanVariable: 'age' },
      },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.variableNames.toSorted()).toEqual(['Age', 'Born']);
    expect(conflicts[0]?.reason).toBe(
      'a number is compared against a date here, which no assignment can satisfy',
    );
  });

  it('reports a four-variable chain that needs one value more than it has', () => {
    // Three hundredths: 0, 0.01 and 0.02.
    const bounds = { minValue: 0, maxValue: 0.02 };
    const codebook = codebookWith({
      a: {
        name: 'A',
        type: 'number',
        validation: { required: true, ...bounds },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: { required: true, ...bounds, greaterThanVariable: 'a' },
      },
      c: {
        name: 'C',
        type: 'number',
        validation: { required: true, ...bounds, greaterThanVariable: 'b' },
      },
      d: {
        name: 'D',
        type: 'number',
        validation: { required: true, ...bounds, greaterThanVariable: 'c' },
      },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toHaveLength(
      1,
    );
  });

  it('reports four dates that cannot be ordered inside a three-day window', () => {
    const window = {
      type: 'datetime',
      component: 'DatePicker',
      parameters: { type: 'full', min: '2020-01-01', max: '2020-01-03' },
    } as const;

    const codebook = codebookWith({
      w: { name: 'W', ...window, validation: { required: true } },
      x: {
        name: 'X',
        ...window,
        validation: { required: true, greaterThanVariable: 'w' },
      },
      y: {
        name: 'Y',
        ...window,
        validation: { required: true, greaterThanVariable: 'x' },
      },
      z: {
        name: 'Z',
        ...window,
        validation: { required: true, greaterThanVariable: 'y' },
      },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toHaveLength(
      1,
    );
  });

  it('accepts a chain that exactly fills the range it runs in', () => {
    const codebook = codebookWith({
      a: {
        name: 'A',
        type: 'number',
        validation: { minValue: 0, maxValue: 2 },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: { minValue: 0, maxValue: 2, greaterThanVariable: 'a' },
      },
      c: {
        name: 'C',
        type: 'number',
        validation: { minValue: 0, maxValue: 2, greaterThanVariable: 'b' },
      },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  it('accepts a four-variable chain that exactly fills its range', () => {
    const codebook = codebookWith({
      a: {
        name: 'A',
        type: 'number',
        validation: { minValue: 0, maxValue: 3 },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: { minValue: 0, maxValue: 3, greaterThanVariable: 'a' },
      },
      c: {
        name: 'C',
        type: 'number',
        validation: { minValue: 0, maxValue: 3, greaterThanVariable: 'b' },
      },
      d: {
        name: 'D',
        type: 'number',
        validation: { minValue: 0, maxValue: 3, greaterThanVariable: 'c' },
      },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  it('reports a differentFrom its comparator pins to a single shared value', () => {
    // Interval reasoning alone accepts this: every bound overlaps. But
    // `b <= a` with these ranges forces both to 4, and 4 cannot differ from 4.
    const codebook = codebookWith({
      a: {
        name: 'A',
        type: 'number',
        validation: {
          required: true,
          minValue: 3,
          maxValue: 4,
          differentFrom: 'b',
        },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: {
          required: true,
          minValue: 4,
          maxValue: 5,
          lessThanOrEqualToVariable: 'a',
        },
      },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.variableNames).toEqual(['A', 'B']);
    expect(conflicts[0]?.rules).toContain('differentFrom');
    expect(conflicts[0]?.rules).toContain('lessThanOrEqualToVariable');
    expect(conflicts[0]?.reason).toContain('no combination of values');
  });

  it('accepts the pinned differentFrom shape once the bounds leave an escape', () => {
    // Identical rules, but b's floor is 3: b = 3, a = 4 satisfies everything.
    const codebook = codebookWith({
      a: {
        name: 'A',
        type: 'number',
        validation: { minValue: 3, maxValue: 4, differentFrom: 'b' },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: {
          minValue: 3,
          maxValue: 4,
          lessThanOrEqualToVariable: 'a',
        },
      },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  it('accepts the corner shape the greedy path cannot always draw', () => {
    // B=3, A=4, D∈{3,4} satisfies every rule; refusing it would trade a
    // draw-order defect for a soundness one.
    const codebook = codebookWith({
      a: {
        name: 'A',
        type: 'number',
        validation: { minValue: 3, maxValue: 4, differentFrom: 'b' },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: { minValue: 3, maxValue: 4 },
      },
      d: {
        name: 'D',
        type: 'number',
        validation: {
          minValue: 2,
          maxValue: 4,
          lessThanOrEqualToVariable: 'a',
          greaterThanOrEqualToVariable: 'b',
        },
      },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  it('accepts a strict chain from a number through a scalar to a pinned number', () => {
    // m = 0, s = 0.5, n = 1: the scalar grid holds ninety-nine values strictly
    // between the two integers.
    const codebook = codebookWith({
      m: {
        name: 'M',
        type: 'number',
        validation: { minValue: 0, maxValue: 0 },
      },
      s: {
        name: 'S',
        type: 'scalar',
        component: 'VisualAnalogScale',
        validation: { greaterThanVariable: 'm', lessThanVariable: 'n' },
      },
      n: {
        name: 'N',
        type: 'number',
        validation: { minValue: 1, maxValue: 1 },
      },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  it('reports an odd ring of mutually different booleans', () => {
    // Five booleans in a differentFrom ring form an odd cycle over two
    // values, which no assignment two-colours. Only a complete search can
    // see this; every pair in isolation is satisfiable.
    const variables: Record<string, unknown> = {};
    for (let i = 0; i < 5; i++) {
      variables[`v${i}`] = {
        name: `V${i}`,
        type: 'boolean',
        validation: {
          required: true,
          differentFrom: i > 0 ? `v${i - 1}` : 'v4',
        },
      };
    }

    const conflicts = analyseFeasibility(
      codebookWith(variables),
      [nameGenerator],
      config,
    );

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.rules).toEqual(['differentFrom']);
    expect(conflicts[0]?.variableNames).toEqual(['V0', 'V1', 'V2', 'V3', 'V4']);
  });

  it('reports two single-option ordinals required to differ', () => {
    const codebook = codebookWith({
      x: {
        name: 'X',
        type: 'ordinal',
        options: [{ label: 'Only', value: 1 }],
        validation: { required: true },
      },
      y: {
        name: 'Y',
        type: 'ordinal',
        options: [{ label: 'Only', value: 1 }],
        validation: { required: true, differentFrom: 'x' },
      },
    });

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.variableNames).toEqual(['X', 'Y']);
    expect(conflicts[0]?.rules).toEqual(['differentFrom']);
  });

  it('reports unique against a value space smaller than the number of people that a stage must add', () => {
    const codebook = codebookWith({
      band: {
        name: 'Band',
        type: 'ordinal',
        options: [
          { label: 'A', value: 1 },
          { label: 'B', value: 2 },
          { label: 'C', value: 3 },
        ],
        validation: { required: true, unique: true },
      },
    });

    // minNodes 8 against a 3-value space.
    const conflicts = analyseFeasibility(
      codebook,
      [requiredNameGenerator],
      config,
    );

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.rules).toEqual(['unique']);
  });

  it('measures a unique value space against the rules of its whole sameAs group', () => {
    // `p` alone is unbounded, so its own value space is unbounded too. The
    // generator draws the group once against the intersection, where `q` caps
    // it at three values (0, 0.01 and 0.02) — which the 8 nodes this stage
    // must add exhaust.
    const codebook = codebookWith({
      p: {
        name: 'P',
        type: 'number',
        validation: { required: true, unique: true },
      },
      q: {
        name: 'Q',
        type: 'number',
        validation: {
          required: true,
          sameAs: 'p',
          minValue: 0,
          maxValue: 0.02,
        },
      },
    });

    const conflicts = analyseFeasibility(
      codebook,
      [requiredNameGenerator],
      config,
    );

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.rules).toEqual(['unique']);
    expect(conflicts[0]?.variableNames).toEqual(['P', 'Q']);
    expect(conflicts[0]?.reason).toContain('only 3 distinct values');
  });

  it('accepts unique when the value space is large enough', () => {
    const codebook = codebookWith({
      name: { name: 'Name', type: 'text', validation: { unique: true } },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  it('analyses ego and edge variables too', () => {
    const codebook = {
      ego: {
        variables: {
          a: {
            name: 'A',
            type: 'text',
            validation: { required: true, minLength: 10, maxLength: 2 },
          },
        },
      },
    } as unknown as StructuralCodebook;

    const conflicts = analyseFeasibility(
      codebook,
      [egoFormAsking('a')],
      config,
    );

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.entity).toBe('ego');
  });

  it('names the entity type rather than its codebook key', () => {
    const key = '0f6a9c14-8b1e-4c77-9c2a-1d3e5f7a9b21';
    const codebook = {
      node: {
        [key]: {
          name: 'Person',
          color: 'node-color-seq-1',
          variables: {
            age: {
              name: 'Age',
              type: 'number',
              validation: { required: true, minValue: 50, maxValue: 20 },
            },
          },
        },
      },
    } as unknown as StructuralCodebook;
    // The stage has to name the same key: a codebook type no stage names
    // carries no entity, and is not analysed at all.
    const generator = {
      ...nameGenerator,
      subject: { entity: 'node', types: [key] },
    } as unknown as Stage;

    const conflicts = analyseFeasibility(codebook, [generator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.entityType).toBe(key);
    expect(conflicts[0]?.entityTypeName).toBe('Person');

    const { message } = new SyntheticDataConstraintError(conflicts);

    expect(message).toContain('node "Person"');
    expect(message).not.toContain(key);
  });
});

/**
 * The members of an equality group share one value and one `unique` slot, so
 * each of them bounds the whole group: a roster row is turned away by any
 * member's value the network already holds. Reading the members one at a time
 * and taking the widest counted rows the draw never reaches.
 */
describe('a unique group whose members a roster populates unevenly', () => {
  const heldEqual = codebookWith({
    a: {
      name: 'A',
      type: 'boolean',
      validation: { required: true, unique: true },
    },
    b: {
      name: 'B',
      type: 'boolean',
      validation: { required: true, sameAs: 'a' },
    },
  });
  // A roster asks nothing, so the group's rules apply only where a later
  // form asks it of the people that the roster added.
  const askedLater = alterFormAsking('a', 'b');

  const roster = {
    id: 'stage-roster',
    type: 'NameGeneratorRoster',
    allAddedNotice: { en: 'There is nothing left to add from this list.' },
    maxNodesNotice: {
      en: 'You have completed this task. Click the next arrow to continue.',
    },
    label: 'Roster',
    subject: { entity: 'node', types: ['person'] },
    dataSource: 'roster-asset',
    prompts: [{ id: 'p1', text: 'Pick people' }],
    behaviours: { minNodes: 3, maxNodes: 3 },
  } as unknown as Stage;

  function row(id: string, attributes: Record<string, unknown>): NcNode {
    return {
      [entityPrimaryKeyProperty]: id,
      type: 'person',
      [entityAttributesProperty]: attributes,
    } as unknown as NcNode;
  }

  it('accepts rows that all carry one value of the group', () => {
    // The draw takes the first row and passes the other two over, so one
    // person is built and one of the two booleans is spent.
    expect(
      analyseFeasibility(heldEqual, [roster, askedLater], config, {
        'stage-roster': [
          row('r1', { a: true }),
          row('r2', { a: true }),
          row('r3', { a: true }),
        ],
      }),
    ).toEqual([]);
  });

  it('reports the group when its rows really do exhaust the space', () => {
    // Two rows spend both booleans, and the third leaves the group unset — so
    // the draw is asked for a value neither of them left.
    const conflicts = analyseFeasibility(
      heldEqual,
      [roster, askedLater],
      config,
      {
        'stage-roster': [
          row('r1', { a: true }),
          row('r2', { a: false }),
          row('r3', {}),
        ],
      },
    );

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.rules).toEqual(['unique']);
    expect(conflicts[0]?.variableNames).toEqual(['A', 'B']);
    expect(conflicts[0]?.reason).toContain(
      '3 nodes of this type must be added',
    );
  });
});

/**
 * A roster asks nothing, but the `unique` rule of a later stage's form reads
 * the value of every person, the roster's people included. So the values that
 * the roster's people hold are spent when a later stage asks the variable,
 * even where it asks it only on the people that it adds.
 */
describe('roster values that a later stage asks on the people that it adds', () => {
  const codebook = codebookWith({
    rank: {
      name: 'Rank',
      type: 'ordinal',
      component: 'RadioGroup',
      options: [1, 2, 3, 4].map((value) => ({ label: `${value}`, value })),
      validation: { required: true, unique: true },
    },
  });

  const roster = (
    columnMapping: readonly { column: string; variable: string }[],
    maxNodes: number,
  ): Stage =>
    ({
      id: 'stage-roster',
      type: 'NameGeneratorRoster',
      allAddedNotice: { en: 'There is nothing left to add from this list.' },
      maxNodesNotice: {
        en: 'You have completed this task. Click the next arrow to continue.',
      },
      label: 'Roster',
      subject: { entity: 'node', types: ['person'] },
      dataSource: 'roster-asset',
      columnMapping,
      prompts: [{ id: 'p1', text: 'Pick people' }],
      behaviours: { minNodes: maxNodes, maxNodes },
    }) as unknown as Stage;
  const mapsRank = [{ column: 'Rank', variable: 'rank' }];

  /** A name generator whose form asks Rank of each person that it adds. */
  const asksRank = {
    id: 'stage-asks-rank',
    type: 'NameGenerator',
    label: 'Name generator',
    subject: { entity: 'node', types: ['person'] },
    form: { fields: [{ id: 'field-rank', variable: 'rank', prompt: 'Rank' }] },
    prompts: [{ id: 'p2', text: 'Name people' }],
    behaviours: { minNodes: 3, maxNodes: 3 },
  } as unknown as Stage;

  function row(id: string, attributes: Record<string, unknown>): NcNode {
    return {
      [entityPrimaryKeyProperty]: id,
      type: 'person',
      [entityAttributesProperty]: attributes,
    } as unknown as NcNode;
  }

  it('counts the people that it makes up for a roster without rows', () => {
    // Two made-up people hold a rank each, and the three people that the
    // name generator adds need three more of the four.
    const conflicts = analyseFeasibility(
      codebook,
      [roster(mapsRank, 2), asksRank],
      config,
    );

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.rules).toEqual(['unique']);
    expect(conflicts[0]?.reason).toContain(
      '5 nodes of this type must be added',
    );
    expect(() =>
      generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages: [roster(mapsRank, 2), asksRank],
        seed: 1,
      }),
    ).toThrow(SyntheticDataConstraintError);
  });

  it('gives each person added after a made-up person a rank of its own', () => {
    const stages = [roster(mapsRank, 1), asksRank];
    expect(analyseFeasibility(codebook, stages, config)).toEqual([]);

    for (let seed = 1; seed <= 10; seed++) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed,
      });
      const ranks = network.nodes.map(
        (node) => node[entityAttributesProperty].rank,
      );

      expect(ranks).toHaveLength(4);
      expect(ranks.every((rank) => typeof rank === 'number')).toBe(true);
      expect(new Set(ranks).size).toBe(4);
    }
  });

  it('does not count a roster whose mapping leaves the variable out', () => {
    expect(
      analyseFeasibility(codebook, [roster([], 2), asksRank], config),
    ).toEqual([]);
  });

  it('does not count a roster that runs after the stage that asks', () => {
    // No form checks the roster's values, so a made-up person whose rank is
    // taken is left without one.
    expect(
      analyseFeasibility(codebook, [asksRank, roster(mapsRank, 2)], config),
    ).toEqual([]);
  });

  it('counts the rows that carry a value, and only those', () => {
    const stages = [roster(mapsRank, 3), asksRank];

    expect(
      analyseFeasibility(codebook, stages, config, {
        'stage-roster': [
          row('r1', { rank: 1 }),
          row('r2', { rank: 2 }),
          row('r3', {}),
        ],
      }),
    ).toHaveLength(1);

    const oneCarrier = {
      'stage-roster': [row('r1', { rank: 1 }), row('r2', {}), row('r3', {})],
    };
    expect(analyseFeasibility(codebook, stages, config, oneCarrier)).toEqual(
      [],
    );
    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      codebook,
      stages,
      seed: 4,
      externalData: oneCarrier,
    });
    const asked = network.nodes.filter(
      (node) => node.stageId === 'stage-asks-rank',
    );
    expect(asked).toHaveLength(3);
    expect(
      new Set(asked.map((node) => node[entityAttributesProperty].rank)),
    ).toEqual(new Set([2, 3, 4]));
  });
});

/**
 * A prompt's `additionalAttributes` are written onto every node the prompt
 * creates, so the count of nodes holding one of those values is a property of
 * the protocol rather than of the seed — which makes it decidable here.
 */
/**
 * A prompt's `additionalAttributes` give a value without a form, so the
 * interview never checks the rules of the variable that holds it: not its
 * `unique` rule, however many people are given the value. A form that asks a
 * `unique` variable checks it against the values that the other people hold,
 * so a protocol is refused only where the people that a form asks it of need
 * more values than the variable has.
 */
describe('values a prompt fixes', () => {
  const uniqueFlag = codebookWith({
    flagged: {
      name: 'Flagged',
      type: 'boolean',
      validation: { required: true, unique: true },
    },
  });

  function fixingGenerator(
    nodes: number,
    id = 'stage-fix',
    asked: string[] = [],
  ): Stage {
    return {
      id,
      type: 'NameGenerator',
      ...askedIn(asked),
      label: 'Name generator',
      subject: { entity: 'node', types: ['person'] },
      prompts: [
        {
          id: `${id}-p1`,
          text: 'Name people',
          additionalAttributes: [{ variable: 'flagged', value: true }],
        },
      ],
      behaviours: { minNodes: nodes, maxNodes: nodes },
    } as unknown as Stage;
  }

  function rosterRow(id: string, attributes: Record<string, unknown>): NcNode {
    return {
      [entityPrimaryKeyProperty]: id,
      type: 'person',
      [entityAttributesProperty]: attributes,
    } as unknown as NcNode;
  }

  it('accepts a unique value fixed on a stage that can create two nodes', () => {
    // No form asks Flagged, so its `unique` rule is never checked.
    expect(
      analyseFeasibility(uniqueFlag, [fixingGenerator(2)], config),
    ).toEqual([]);

    for (let seed = 1; seed <= 5; seed++) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: uniqueFlag,
        stages: [fixingGenerator(2)],
        seed,
      });
      const flags = network.nodes.map(
        (node) => node[entityAttributesProperty].flagged,
      );
      expect(flags, `seed ${seed}`).toEqual([true, true]);
    }
  });

  it('accepts one value fixed by two stages', () => {
    expect(
      analyseFeasibility(
        uniqueFlag,
        [fixingGenerator(1, 'stage-a'), fixingGenerator(1, 'stage-b')],
        config,
      ),
    ).toEqual([]);
  });

  it('still refuses a unique variable that a form asks of more people than it has values', () => {
    // Asked of three people, a Boolean has two values between them, whatever
    // the prompt gives.
    const conflicts = analyseFeasibility(
      uniqueFlag,
      [fixingGenerator(3, 'stage-fix', ['flagged'])],
      config,
    );

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.reasonCode).toBe('insufficientUniqueValues');
    expect(conflicts[0]?.variableNames).toEqual(['Flagged']);
  });

  it('accepts a unique variable that a form asks of as many people as it has values', () => {
    expect(
      analyseFeasibility(
        uniqueFlag,
        [fixingGenerator(2, 'stage-fix', ['flagged'])],
        config,
      ),
    ).toEqual([]);
  });

  it('accepts a given value held equal to a unique variable by a rule that no form checks', () => {
    // Flagged declares that it must be the same as Token, but no form asks
    // Flagged, so the rule is never checked: the two people answer Token true
    // and false.
    const conflicts = analyseFeasibility(
      codebookWith({
        token: { name: 'Token', type: 'boolean', validation: { unique: true } },
        flagged: {
          name: 'Flagged',
          type: 'boolean',
          validation: { sameAs: 'token' },
        },
      }),
      [fixingGenerator(2, 'stage-fix', ['token'])],
      config,
    );

    expect(conflicts).toEqual([]);
  });

  it('accepts a unique value only one node can be given', () => {
    expect(
      analyseFeasibility(uniqueFlag, [fixingGenerator(1)], config),
    ).toEqual([]);
  });

  it('accepts a unique value fixed only by a later prompt with one slot left', () => {
    const codebook = codebookWith({
      firstFlag: { name: 'First flag', type: 'boolean' },
      secondFlag: { name: 'Second flag', type: 'boolean' },
      flagged: {
        name: 'Flagged',
        type: 'boolean',
        validation: { unique: true },
      },
    });
    const stage = {
      ...fixingGenerator(5),
      prompts: [
        {
          id: 'p1',
          text: 'First prompt',
          additionalAttributes: [{ variable: 'firstFlag', value: true }],
        },
        {
          id: 'p2',
          text: 'Second prompt',
          additionalAttributes: [{ variable: 'secondFlag', value: true }],
        },
        {
          id: 'p3',
          text: 'Third prompt',
          additionalAttributes: [{ variable: 'flagged', value: true }],
        },
      ],
      behaviours: { minNodes: 2, maxNodes: 5 },
    } as unknown as Stage;

    expect(analyseFeasibility(codebook, [stage], config)).toEqual([]);
  });

  it('accepts a fixed value no rule holds unique', () => {
    const codebook = codebookWith({
      flagged: { name: 'Flagged', type: 'boolean' },
    });

    expect(analyseFeasibility(codebook, [fixingGenerator(8)], config)).toEqual(
      [],
    );
  });

  it('accepts a roster stage whose rows all supply the fixed variable', () => {
    // A roster row's own value wins over the prompt's, so the fixed value
    // reaches no node and spends nothing.
    const stage = {
      ...fixingGenerator(2, 'stage-roster'),
      type: 'NameGeneratorRoster',
      allAddedNotice: { en: 'There is nothing left to add from this list.' },
    } as unknown as Stage;

    expect(
      analyseFeasibility(uniqueFlag, [stage], config, {
        'stage-roster': [
          rosterRow('r1', { flagged: true }),
          rosterRow('r2', { flagged: false }),
        ],
      }),
    ).toEqual([]);
  });

  it('accepts a roster stage whose rows leave the fixed variable unset', () => {
    const stage = {
      ...fixingGenerator(2, 'stage-roster'),
      type: 'NameGeneratorRoster',
      allAddedNotice: { en: 'There is nothing left to add from this list.' },
    } as unknown as Stage;

    expect(
      analyseFeasibility(uniqueFlag, [stage], config, {
        'stage-roster': [rosterRow('r1', {}), rosterRow('r2', {})],
      }),
    ).toEqual([]);
  });

  it('accepts a roster stage offering one row for a value it fixes', () => {
    const stage = {
      ...fixingGenerator(8, 'stage-roster'),
      type: 'NameGeneratorRoster',
      allAddedNotice: { en: 'There is nothing left to add from this list.' },
    } as unknown as Stage;

    expect(
      analyseFeasibility(uniqueFlag, [stage], config, {
        'stage-roster': [rosterRow('r1', {})],
      }),
    ).toEqual([]);
  });

  it('counts a stage whose prompts share its ceiling once', () => {
    // The ceiling is the stage's: `createNodesForStage` counts every prompt
    // against the same `maxNodes`, so a one-node stage puts the value on one
    // node however many of its prompts fix it. Summing each prompt's own
    // maximum would refuse a protocol that generates perfectly well.
    const stage = {
      ...fixingGenerator(1),
      prompts: [
        {
          id: 'p1',
          text: 'Name people',
          additionalAttributes: [{ variable: 'flagged', value: true }],
        },
        {
          id: 'p2',
          text: 'Name more people',
          additionalAttributes: [{ variable: 'flagged', value: true }],
        },
      ],
    } as unknown as Stage;

    expect(analyseFeasibility(uniqueFlag, [stage], config)).toEqual([]);
  });

  it('accepts a ceiling two prompts of one stage can fill twice over', () => {
    // Two people hold the value, whichever prompt made them, and no form
    // checks it.
    const stage = {
      ...fixingGenerator(2),
      prompts: [
        {
          id: 'p1',
          text: 'Name people',
          additionalAttributes: [{ variable: 'flagged', value: true }],
        },
        {
          id: 'p2',
          text: 'Name more people',
          additionalAttributes: [{ variable: 'flagged', value: true }],
        },
      ],
    } as unknown as Stage;

    expect(analyseFeasibility(uniqueFlag, [stage], config)).toEqual([]);
  });
});

/**
 * A roster row and a prompt can give the same value, and the draw settles only
 * which node ends up carrying it. Where the prompt's stage may fabricate, the
 * row being passed over buys nothing: the stage builds a person of its own and
 * writes the value onto them, so the row's node and the prompt's both hold it.
 * No form checks the prompt's value, so two people holding it break no rule
 * that the interview checks, and the protocol is accepted.
 */
describe('a value a prompt fixes and a roster row carries', () => {
  const uniqueFlag = codebookWith({
    flagged: {
      name: 'Flagged',
      type: 'boolean',
      validation: { required: true, unique: true },
    },
  });

  function row(id: string, attributes: Record<string, unknown>): NcNode {
    return {
      [entityPrimaryKeyProperty]: id,
      type: 'person',
      [entityAttributesProperty]: attributes,
    } as unknown as NcNode;
  }

  /**
   * A one-person roster stage, whose rows are given per test, and whose
   * mapping stores the Flagged column.
   */
  const rosterStage = {
    id: 'stage-roster',
    type: 'NameGeneratorRoster',
    columnMapping: [{ column: 'Flagged', variable: 'flagged' }],
    allAddedNotice: { en: 'There is nothing left to add from this list.' },
    minNodesNotice: {
      en: '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
    },
    maxNodesNotice: {
      en: 'You have completed this task. Click the next arrow to continue.',
    },
    label: 'Roster',
    subject: { entity: 'node', types: ['person'] },
    prompts: [{ id: 'r-p1', text: 'Pick people' }],
    behaviours: { minNodes: 1, maxNodes: 1 },
  } as unknown as Stage;

  /** A one-person panel stage whose prompt fixes `flagged`. */
  function panelStage(value: boolean): Stage {
    return {
      id: 'stage-panel',
      type: 'NameGenerator',
      minNodesNotice: {
        en: '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
      },
      maxNodesNotice: {
        en: 'You have completed this task. Click the next arrow to continue.',
      },
      label: 'Panel',
      subject: { entity: 'node', types: ['person'] },
      prompts: [
        {
          id: 'p-p1',
          text: 'Name people',
          additionalAttributes: [{ variable: 'flagged', value }],
        },
      ],
      behaviours: { minNodes: 1, maxNodes: 1 },
    } as unknown as Stage;
  }

  const carried = {
    'stage-roster': [row('r1', { flagged: true })],
    'stage-panel': [row('p1', { flagged: true })],
  };

  it('accepts the roster stage the panel follows', () => {
    expect(
      analyseFeasibility(
        uniqueFlag,
        [rosterStage, panelStage(true)],
        config,
        carried,
      ),
    ).toEqual([]);
  });

  it('generates the same protocol with the panel first', () => {
    // No form asks Flagged, so its `unique` rule applies to nothing: the
    // roster adds the person whose row carries the value the panel's person
    // was given, and both hold it.
    const stages = [panelStage(true), rosterStage];

    expect(analyseFeasibility(uniqueFlag, stages, config, carried)).toEqual([]);

    for (let seed = 1; seed <= 20; seed++) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: uniqueFlag,
        stages,
        seed,
        externalData: carried,
      });
      const flags = network.nodes.map(
        (node) => node[entityAttributesProperty].flagged,
      );

      expect(flags, `seed ${seed}`).toEqual([true, true]);
    }
  });

  it('generates a fixed value no roster row carries', () => {
    const stages = [rosterStage, panelStage(true)];
    const unset = { 'stage-roster': [row('r1', {})] };

    expect(analyseFeasibility(uniqueFlag, stages, config, unset)).toEqual([]);

    for (let seed = 1; seed <= 20; seed++) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: uniqueFlag,
        stages,
        seed,
        externalData: unset,
      });
      const flags = network.nodes.map(
        (node) => node[entityAttributesProperty].flagged,
      );

      // The panel's person holds the value that its prompt gives. The
      // roster's person has no value: their row has none, and the interview
      // stores nothing for an empty column.
      expect(flags, `seed ${seed}`).toHaveLength(2);
      expect(flags[1], `seed ${seed}`).toBe(true);
      expect(flags[0], `seed ${seed}`).toBeUndefined();
    }
  });

  it('generates a fixed value the roster rows differ from', () => {
    const stages = [rosterStage, panelStage(true)];
    const differing = { 'stage-roster': [row('r1', { flagged: false })] };

    expect(analyseFeasibility(uniqueFlag, stages, config, differing)).toEqual(
      [],
    );

    for (let seed = 1; seed <= 20; seed++) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: uniqueFlag,
        stages,
        seed,
        externalData: differing,
      });
      const flags = network.nodes.map(
        (node) => node[entityAttributesProperty].flagged,
      );

      expect(flags, `seed ${seed}`).toEqual([false, true]);
    }
  });

  it('accepts the value a roster row shares with a prompt of another stage', () => {
    // The panel that carries the row and the panel that fixes the value need
    // not be the same stage, and neither need be a roster stage. No form
    // checks the value that the prompt gives.
    const carrying = {
      id: 'stage-carry',
      type: 'NameGenerator',
      minNodesNotice: {
        en: '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
      },
      maxNodesNotice: {
        en: 'You have completed this task. Click the next arrow to continue.',
      },
      label: 'Carrying panel',
      subject: { entity: 'node', types: ['person'] },
      prompts: [{ id: 'c-p1', text: 'Name people' }],
      behaviours: { minNodes: 1, maxNodes: 1 },
    } as unknown as Stage;

    expect(
      analyseFeasibility(uniqueFlag, [carrying, panelStage(true)], config, {
        'stage-carry': [row('c1', { flagged: true })],
      }),
    ).toEqual([]);
  });

  it('accepts a roster stage fixing a value its own rows carry', () => {
    // Every node this stage builds comes from a row the registry judged, and it
    // judges the assignment the node will hold — the prompt's value included —
    // so the second person holding the value is never built.
    const fixing = {
      ...rosterStage,
      prompts: [
        {
          id: 'r-p1',
          text: 'Pick people',
          additionalAttributes: [{ variable: 'flagged', value: true }],
        },
      ],
      behaviours: { minNodes: 2, maxNodes: 2 },
    } as unknown as Stage;

    expect(
      analyseFeasibility(uniqueFlag, [fixing], config, {
        'stage-roster': [row('r1', { flagged: true }), row('r2', {})],
      }),
    ).toEqual([]);
  });

  it('accepts a panel whose every prompt overwrites what its rows carry', () => {
    // The row's own value is never written where the prompt fixes the same
    // variable, so the row and the prompt are one writer between them.
    expect(
      analyseFeasibility(uniqueFlag, [panelStage(true)], config, {
        'stage-panel': [row('p1', { flagged: true })],
      }),
    ).toEqual([]);
  });

  it('accepts a roster row on a unique variable that a given value declares itself equal to', () => {
    // Flagged declares that it must be the same as Token, but no form asks
    // Flagged, so the rule is never checked.
    const conflicts = analyseFeasibility(
      codebookWith({
        token: { name: 'Token', type: 'boolean', validation: { unique: true } },
        flagged: {
          name: 'Flagged',
          type: 'boolean',
          validation: { sameAs: 'token' },
        },
      }),
      [rosterStage, panelStage(true)],
      config,
      { 'stage-roster': [row('r1', { token: true })] },
    );

    expect(conflicts).toEqual([]);
  });

  it('counts rows repeating one value as the single node they build', () => {
    // Three rows carrying `true` are one person holding it: the rest are passed
    // over. The prompt's value is never checked, so it changes nothing.
    expect(
      analyseFeasibility(uniqueFlag, [rosterStage], config, {
        'stage-roster': ['r1', 'r2', 'r3'].map((id) =>
          row(id, { flagged: true }),
        ),
      }),
    ).toEqual([]);

    expect(
      analyseFeasibility(uniqueFlag, [rosterStage, panelStage(true)], config, {
        'stage-roster': ['r1', 'r2', 'r3'].map((id) =>
          row(id, { flagged: true }),
        ),
      }),
    ).toEqual([]);
  });

  /**
   * A roster stage adds its people from its rows, and the interview does not
   * let the participant add fewer than the stage's minimum. A later form shows
   * a row's value as the field's initial value and lets the participant change
   * it, so the draw adds a row whose value such a form asks and changes the
   * value there. A row that leaves the draw no value for an answer is still
   * added when no other row is left, and that answer is left blank.
   */
  describe('a row that the draw cannot complete as it is given', () => {
    /** The flag, plus an age floor a row can be written below. */
    const flagAndAge = codebookWith({
      flagged: {
        name: 'Flagged',
        type: 'boolean',
        validation: { unique: true },
      },
      age: { name: 'Age', type: 'number', validation: { minValue: 18 } },
    });

    /**
     * The flag, plus a comparator inside a range with no room above 1: a row
     * carrying `age: 1` breaks no rule of its own and leaves `retired` nowhere
     * to go, so only the completability half of the verdict turns it away.
     */
    const flagAndComparator = codebookWith({
      flagged: {
        name: 'Flagged',
        type: 'boolean',
        validation: { unique: true },
      },
      age: {
        name: 'Age',
        type: 'number',
        validation: { minValue: 0, maxValue: 1 },
      },
      retired: {
        name: 'Retired at',
        type: 'number',
        validation: { minValue: 0, maxValue: 1, greaterThanVariable: 'age' },
      },
    });

    // A later form asks Age and Retired at, so the participant can change a
    // row's age there. No form asks Flagged.
    const stagesFor = (codebook: StructuralCodebook) => [
      rosterStage,
      panelStage(true),
      alterFormAsking(
        ...['age', 'retired'].filter(
          (id) => codebook.node?.person?.variables?.[id] !== undefined,
        ),
      ),
    ];

    /** Every value `flagged` holds across the network one seed builds. */
    function flagsDrawn(
      codebook: StructuralCodebook,
      externalData: Record<string, NcNode[]>,
      seed: number,
    ) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook,
        stages: stagesFor(codebook),
        externalData,
      });
      return network.nodes.map(
        (node) => node[entityAttributesProperty].flagged,
      );
    }

    it('adds a row whose age the later form lets the participant change', () => {
      // The row's age is below the floor, but the later form asks Age, so the
      // roster stage adds the row and the form gives it an age that the floor
      // admits. No form asks Flagged, so the row and the panel's person both
      // hold `true`.
      const young = { 'stage-roster': [row('r1', { flagged: true, age: 5 })] };

      expect(
        analyseFeasibility(flagAndAge, stagesFor(flagAndAge), config, young),
      ).toEqual([]);

      for (let seed = 1; seed <= 20; seed++) {
        expect(flagsDrawn(flagAndAge, young, seed), `seed ${seed}`).toEqual([
          true,
          true,
        ]);
        const { network } = generateNetwork({
          ...ENGLISH_FORMS,
          seed,
          codebook: flagAndAge,
          stages: stagesFor(flagAndAge),
          externalData: young,
        });
        expect(
          network.nodes
            .map((node) => node[entityAttributesProperty].age)
            .filter((age) => !(Number(age) >= 18)),
          `seed ${seed}`,
        ).toEqual([]);
      }
    });

    it('accepts the same row where the draw can build it', () => {
      // The other direction: an age the floor admits leaves a live row, and its
      // value and the prompt's are then two values of one `unique` variable
      // that no form checks.
      const live = { 'stage-roster': [row('r1', { flagged: true, age: 21 })] };

      expect(
        analyseFeasibility(flagAndAge, stagesFor(flagAndAge), config, live),
      ).toEqual([]);
    });

    it('adds a row that leaves Retired at blank when no other row is left', () => {
      // Here the later form asks only Retired at, so the row's age of 1 stays
      // as it is given and leaves Retired at no value. The roster stage must
      // add one person and this row is the only one, so the draw adds it and
      // leaves Retired at blank.
      const stages = [
        rosterStage,
        panelStage(true),
        alterFormAsking('retired'),
      ];
      const unfit = { 'stage-roster': [row('r1', { flagged: true, age: 1 })] };

      expect(
        analyseFeasibility(flagAndComparator, stages, config, unfit),
      ).toEqual([]);

      for (let seed = 1; seed <= 20; seed++) {
        const { network } = generateNetwork({
          ...ENGLISH_FORMS,
          seed,
          codebook: flagAndComparator,
          stages,
          externalData: unfit,
        });
        const added = network.nodes.find(
          (node) => node[entityPrimaryKeyProperty] === 'r1',
        );
        expect(
          network.nodes.map((node) => node[entityAttributesProperty].flagged),
          `seed ${seed}`,
        ).toEqual([true, true]);
        expect(
          added === undefined
            ? undefined
            : {
                age: added[entityAttributesProperty].age,
                // Blank, whether the answer is absent or null.
                retired: added[entityAttributesProperty].retired ?? null,
              },
          `seed ${seed}`,
        ).toEqual({ age: 1, retired: null });
      }
    });

    it('accepts the same row where the completion the draw needs is there', () => {
      const live = { 'stage-roster': [row('r1', { flagged: true, age: 0 })] };

      expect(
        analyseFeasibility(
          flagAndComparator,
          stagesFor(flagAndComparator),
          config,
          live,
        ),
      ).toEqual([]);
    });

    it('reads a panel of a fabricating stage the same way', () => {
      // A name generator handed a panel draws its rows too, and the same rows
      // die the same way there, and neither a dead nor a live row is refused.
      // What differs is the merge the row is judged by: the prompt's value
      // wins a collision on this interface, and the roster's wins on the
      // other.
      const carrying = {
        id: 'stage-carry',
        type: 'NameGenerator',
        minNodesNotice: {
          en: '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
        },
        maxNodesNotice: {
          en: 'You have completed this task. Click the next arrow to continue.',
        },
        label: 'Carrying panel',
        subject: { entity: 'node', types: ['person'] },
        prompts: [{ id: 'c-p1', text: 'Name people' }],
        behaviours: { minNodes: 1, maxNodes: 1 },
      } as unknown as Stage;

      const dead = { 'stage-carry': [row('c1', { flagged: true, age: 5 })] };
      const live = { 'stage-carry': [row('c1', { flagged: true, age: 21 })] };

      expect(
        analyseFeasibility(
          flagAndAge,
          [carrying, panelStage(true)],
          config,
          dead,
        ),
      ).toEqual([]);
      expect(
        analyseFeasibility(
          flagAndAge,
          [carrying, panelStage(true)],
          config,
          live,
        ),
      ).toEqual([]);
    });
  });
});

/**
 * A prompt naming both ends of a rule leaves the draw nothing to choose
 * between them. No form asks either value, so the interview never checks the
 * rule, and a pair that breaks it is accepted.
 */
describe('a rule between two values one prompt fixes', () => {
  function pinningGenerator(
    values: Record<string, boolean>,
    type = 'NameGenerator',
  ): Stage {
    return {
      id: 'stage-pin',
      type,
      label: 'Name generator',
      subject: { entity: 'node', types: ['person'] },
      prompts: [
        {
          id: 'p1',
          text: 'Name people',
          additionalAttributes: Object.entries(values).map(
            ([variable, value]) => ({ variable, value }),
          ),
        },
      ],
      behaviours: { minNodes: 3, maxNodes: 3 },
    } as unknown as Stage;
  }

  const sameAsPair = codebookWith({
    a: { name: 'A', type: 'boolean' },
    b: { name: 'B', type: 'boolean', validation: { sameAs: 'a' } },
  });
  const differentFromPair = codebookWith({
    a: { name: 'A', type: 'boolean' },
    b: { name: 'B', type: 'boolean', validation: { differentFrom: 'a' } },
  });

  it('accepts a sameAs pair fixed to values that disagree', () => {
    expect(
      analyseFeasibility(
        sameAsPair,
        [pinningGenerator({ a: false, b: true })],
        config,
      ),
    ).toEqual([]);
  });

  it('accepts a differentFrom pair fixed to one value', () => {
    expect(
      analyseFeasibility(
        differentFromPair,
        [pinningGenerator({ a: true, b: true })],
        config,
      ),
    ).toEqual([]);
  });

  it('accepts a sameAs pair fixed to one value', () => {
    expect(
      analyseFeasibility(
        sameAsPair,
        [pinningGenerator({ a: true, b: true })],
        config,
      ),
    ).toEqual([]);
  });

  it('accepts a differentFrom pair fixed to values that differ', () => {
    expect(
      analyseFeasibility(
        differentFromPair,
        [pinningGenerator({ a: true, b: false })],
        config,
      ),
    ).toEqual([]);
  });

  it('accepts a rule with only one of its ends fixed', () => {
    // The other end is still the draw's to choose, and generation resolves it
    // against the value the node ends up holding.
    expect(
      analyseFeasibility(sameAsPair, [pinningGenerator({ a: false })], config),
    ).toEqual([]);
  });

  it('leaves a roster stage holding rows to the draw', () => {
    // A row's own value wins over the prompt's, so which of a prompt's values
    // reach one node depends on the row — passed over at the draw instead.
    expect(
      analyseFeasibility(
        sameAsPair,
        [pinningGenerator({ a: false, b: true }, 'NameGeneratorRoster')],
        config,
        {
          'stage-pin': [
            {
              [entityPrimaryKeyProperty]: 'r1',
              type: 'person',
              [entityAttributesProperty]: { a: false },
            } as unknown as NcNode,
          ],
        },
      ),
    ).toEqual([]);
  });

  it('accepts a roster stage with no rows to draw from', () => {
    // The stage fabricates every node it makes, and each one carries the
    // whole assignment, which no form checks.
    expect(
      analyseFeasibility(
        sameAsPair,
        [pinningGenerator({ a: false, b: true }, 'NameGeneratorRoster')],
        config,
      ),
    ).toEqual([]);
  });
});

/**
 * A prompt's `additionalAttributes` carry a boolean, and the variable they name
 * is any of the stage subject's — the schema puts no type on either end. So a
 * prompt can state a value the variable's own rules reject. No form shows the
 * value, so the interview never checks it against those rules, and the
 * protocol is accepted.
 */
describe('a value one prompt fixes against its own rules', () => {
  function pinning(variable: string, value: boolean, type = 'NameGenerator') {
    return {
      id: 'stage-pin',
      type,
      label: 'Name generator',
      subject: { entity: 'node', types: ['person'] },
      prompts: [
        {
          id: 'p1',
          text: 'Name people',
          additionalAttributes: [{ variable, value }],
        },
      ],
      behaviours: { minNodes: 3, maxNodes: 3 },
    } as unknown as Stage;
  }

  const options = [1, 2, 3].map((value) => ({ label: `Band ${value}`, value }));

  it('accepts a value no option offers', () => {
    const codebook = codebookWith({
      rank: { name: 'Rank', type: 'ordinal', options },
    });

    expect(
      analyseFeasibility(codebook, [pinning('rank', true)], config),
    ).toEqual([]);
  });

  it('accepts a value below the floor its variable declares', () => {
    const codebook = codebookWith({
      age: {
        name: 'Age',
        type: 'number',
        validation: { minValue: 18, maxValue: 100 },
      },
    });

    expect(
      analyseFeasibility(codebook, [pinning('age', true)], config),
    ).toEqual([]);
  });

  it('accepts a selection its variable is not, against a selection rule', () => {
    const codebook = codebookWith({
      tags: {
        name: 'Tags',
        type: 'categorical',
        options,
        validation: { minSelected: 2 },
      },
    });

    expect(
      analyseFeasibility(codebook, [pinning('tags', true)], config),
    ).toEqual([]);
  });

  it('accepts a value its variable can hold', () => {
    const codebook = codebookWith({
      close: { name: 'Close', type: 'boolean', validation: { required: true } },
    });

    expect(
      analyseFeasibility(codebook, [pinning('close', false)], config),
    ).toEqual([]);
  });

  it('leaves a roster stage holding rows to the draw', () => {
    // The row's own value wins over the prompt's, so whether the prompt's value
    // reaches a node depends on the row — passed over at the draw instead.
    const codebook = codebookWith({
      rank: { name: 'Rank', type: 'ordinal', options },
    });

    expect(
      analyseFeasibility(
        codebook,
        [pinning('rank', true, 'NameGeneratorRoster')],
        config,
        {
          'stage-pin': [
            {
              [entityPrimaryKeyProperty]: 'r1',
              type: 'person',
              [entityAttributesProperty]: { rank: 2 },
            } as unknown as NcNode,
          ],
        },
      ),
    ).toEqual([]);
  });
});

/**
 * A prompt fixing one end of a rule leaves the other end to the draw, and the
 * draw can be left nothing to satisfy it with: where a fixed counterpart pushes
 * the other end past its own bounds, no value meets the rule, so the draw leaves
 * that answer blank on every entity that the stage creates.
 *
 * Refused rather than skipped, which is where this parts company with a roster
 * row: a row is one candidate among many the draw passes over, while a prompt's
 * values are stated by the protocol and every entity the stage creates carries
 * them. And refused only where the complete search proves no completion exists,
 * since a false refusal here blocks a protocol nothing is wrong with.
 */
/** A name generator form that asks each of `asked` in turn. */
const askedIn = (asked: readonly string[]) =>
  asked.length === 0
    ? {}
    : {
        form: {
          fields: asked.map((variable) => ({
            id: `field-${variable}`,
            variable,
            prompt: variable,
          })),
        },
      };

describe('a value one prompt fixes that the draw cannot complete', () => {
  /**
   * A stage whose prompts fix `values`, and whose form asks `asked`: a
   * variable that no stage asks is absent, and no rule applies to it.
   */
  function pinning(
    values: Record<string, boolean>[],
    type = 'NameGenerator',
    asked: string[] = [],
  ): Stage {
    return {
      id: 'stage-pin',
      type,
      ...askedIn(asked),
      label: 'Name generator',
      subject: { entity: 'node', types: ['person'] },
      prompts: values.map((set, index) => ({
        id: `p${index + 1}`,
        text: 'Name people',
        additionalAttributes: Object.entries(set).map(([variable, value]) => ({
          variable,
          value,
        })),
      })),
      // A floor below the ceiling, so the second prompt is one the stage can
      // still have capacity for: prompts share `maxNodes` and spend it in
      // order, and a prompt the ceiling leaves nothing for creates no node on
      // any seed and fixes nothing to judge.
      behaviours: { minNodes: 1, maxNodes: 2 },
    } as unknown as Stage;
  }

  /** `age` and `retired` on [0, ceiling], with `retired` strictly above `age`. */
  function agePair(ceiling: number): StructuralCodebook {
    return codebookWith({
      age: {
        name: 'Age',
        type: 'number',
        validation: { minValue: 0, maxValue: ceiling },
      },
      retired: {
        name: 'Retired',
        type: 'number',
        validation: {
          required: true,
          minValue: 0,
          maxValue: ceiling,
          greaterThanVariable: 'age',
        },
      },
    });
  }

  it('reports a fixed value that leaves its comparator nothing to satisfy it', () => {
    // `true` reads as 1, which is inside `age`'s own bounds — so nothing about
    // the value on its own is wrong. What no seed can supply is a `retired`
    // above it that is still at or under 1.
    const conflicts = analyseFeasibility(
      agePair(1),
      [pinning([{ age: true }]), alterFormAsking('retired')],
      config,
    );

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.variableNames).toEqual(['Age', 'Retired']);
    expect(conflicts[0]?.rules).toContain('greaterThanVariable');
    expect(conflicts[0]?.rules).toContain('additionalAttributes');
    // No form asks Age, so its own bounds are not checked and its values
    // cannot be listed: the draw's own arithmetic shows that no Retired fits.
    expect(conflicts[0]?.reason).toBe(
      'a prompt fixes "Age" to true, and every value the draw can give "Retired" breaks a comparison against it',
    );
  });

  it('names the variable the protocol fixed rather than its codebook key', () => {
    // An Architect-authored protocol keys its variables by UUID, so a message
    // built from the key names nothing its author would recognise.
    const uuidKey = '5e2ba0a2-4e15-4b3b-8a3f-0a4a7a4e0b6f';
    const codebook = codebookWith({
      [uuidKey]: {
        name: 'Age',
        type: 'number',
        validation: { required: true, minValue: 0, maxValue: 1 },
      },
      retired: {
        name: 'Retired',
        type: 'number',
        validation: {
          required: true,
          minValue: 0,
          maxValue: 1,
          greaterThanVariable: uuidKey,
        },
      },
    });

    const conflicts = analyseFeasibility(
      codebook,
      [pinning([{ [uuidKey]: true }]), alterFormAsking('retired')],
      config,
    );

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.reason).toContain('"Age"');
    expect(conflicts[0]?.reason).not.toContain(uuidKey);
    expect(conflicts[0]?.variableNames).toEqual(['Age', 'Retired']);
  });

  it('accepts a fixed value the rest of the entity can be drawn around', () => {
    // The same shape with room above the fixed value: `retired` has 2 to 5 to
    // draw from, so the protocol generates and must not be refused.
    expect(
      analyseFeasibility(
        agePair(5),
        [pinning([{ age: true }]), alterFormAsking('retired')],
        config,
      ),
    ).toEqual([]);
  });

  // A component the search declines to analyse is not thereby a component
  // nothing is known about. The search declining says only that no proof was
  // found; the draw still has to produce a value, and its own arithmetic says
  // outright what it can produce. These two hold that line from both sides — an
  // undecidable component whose fold the pin empties is refused, and one whose
  // fold survives is accepted — and only the pair states it. Either alone reads
  // as a rule that could be applied everywhere.
  //
  // The codebooks differ in one rule. `retired` carries a ceiling of 0 in the
  // first and none in the second; `age` is unbounded in both, which is what
  // keeps the domain unenumerable and the search silent either way.
  const unenumerable = (
    validation: Record<string, unknown>,
  ): StructuralCodebook =>
    codebookWith({
      age: { name: 'Age', type: 'number' },
      retired: {
        name: 'Retired',
        type: 'number',
        validation: { required: true, ...validation },
      },
    });

  it('refuses a component the search declines to analyse whose fold the pin empties', () => {
    // Nothing is proven here and nothing needs to be. Folding `retired`'s
    // comparator against the pinned `age` puts its floor at 2 while its own
    // ceiling holds at 0, so the range handed to the draw is empty before the
    // clamp pulls it back — and the clamped value is one the comparison has
    // already been pushed past. Confirmed before this refusal existed: every
    // seed emitted `{ age: true, retired: 0 }` on every node, which the
    // interview's own `greaterThanVariable` validator rejects. No seed reaches
    // anything else and no roster row stands to be skipped, so the protocol is
    // turned away rather than left to generate data it cannot use.
    const codebook = unenumerable({
      maxValue: 0,
      greaterThanVariable: 'age',
    });
    const stages = [
      {
        id: 'stage-pin',
        type: 'NameGenerator',
        minNodesNotice: {
          en: '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
        },
        maxNodesNotice: {
          en: 'You have completed this task. Click the next arrow to continue.',
        },
        label: 'Name generator',
        subject: { entity: 'node', types: ['person'] },
        prompts: [
          {
            id: 'p1',
            text: 'Name people',
            additionalAttributes: [{ variable: 'age', value: true }],
          },
        ],
        behaviours: { minNodes: 2, maxNodes: 2 },
      } as unknown as Stage,
      // A later form compares Retired with the Age that each person holds.
      alterFormAsking('retired'),
    ];

    const conflicts = analyseFeasibility(codebook, stages, config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.variableNames).toEqual(['Age', 'Retired']);
    expect(conflicts[0]?.rules).toContain('greaterThanVariable');
    expect(conflicts[0]?.rules).toContain('maxValue');
    expect(conflicts[0]?.rules).toContain('additionalAttributes');
    expect(conflicts[0]?.reason).toBe(
      'a prompt fixes "Age" to true, and every value the draw can give "Retired" breaks a comparison against it',
    );

    expect(() =>
      generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed: 1,
      }),
    ).toThrow(SyntheticDataConstraintError);
  });

  it('accepts a component the search declines to analyse whose fold survives', () => {
    // The same unenumerable pair without the ceiling. The pin puts `retired`'s
    // floor at 2 and leaves its ceiling open, so the fold is a range with
    // values in it and the draw has somewhere to go. Refusing here would block
    // a protocol that generates, which is the failure this pass has to avoid
    // more than any other — so the emitted network is read back to show the
    // acceptance was earned rather than lucky.
    const codebook = unenumerable({ greaterThanVariable: 'age' });
    const stages = [pinning([{ age: true }]), alterFormAsking('retired')];

    expect(analyseFeasibility(codebook, stages, config)).toEqual([]);

    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      codebook,
      stages,
      seed: 1,
    });
    expect(network.nodes.length).toBeGreaterThan(0);
    for (const node of network.nodes) {
      const attributes = node[entityAttributesProperty];
      expect(attributes.age).toBe(true);
      expect(Number(attributes.retired)).toBeGreaterThan(1);
    }
  });

  it('judges each prompt of a stage on its own', () => {
    // `createNodesForStage` writes one prompt's `additionalAttributes` onto the
    // nodes that prompt creates and no others, so two prompts' values never meet
    // on one entity. Each of these is completable alone — the node carrying
    // `a` draws `b` false, and the node carrying `b` draws `a` false — and
    // reading them as one assignment would refuse a protocol that generates.
    const codebook = codebookWith({
      a: { name: 'A', type: 'boolean' },
      b: { name: 'B', type: 'boolean', validation: { differentFrom: 'a' } },
    });

    expect(
      analyseFeasibility(
        codebook,
        [pinning([{ a: true }, { b: true }])],
        config,
      ),
    ).toEqual([]);
  });

  it('accepts a prompt value that the form asks again', () => {
    // The form asks both Age and Retired, so the participant's answers
    // replace the values that the prompts give, and any answers that meet
    // the rules complete the form.
    expect(
      analyseFeasibility(
        agePair(1),
        [
          pinning([{ retired: true }, { age: true }], 'NameGenerator', [
            'age',
            'retired',
          ]),
        ],
        config,
      ),
    ).toEqual([]);
  });

  it('still reports the one prompt of a stage whose own values cannot be completed', () => {
    // The first prompt gives Retired, which the form does not ask, and Age
    // at 0 completes it. The second gives Age, and no Retired is above it:
    // every prompt has to be judged, not just the first.
    const conflicts = analyseFeasibility(
      agePair(1),
      [
        pinning([{ retired: false }, { age: true }]),
        alterFormAsking('retired'),
      ],
      config,
    );

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.reason).toContain('a prompt fixes "Age" to true');
  });

  it('leaves a roster stage holding rows to the draw', () => {
    // A row's own value wins over the prompt's, so whether the prompt's value
    // reaches a node depends on the row. The draw passes over the rows it
    // cannot complete instead.
    expect(
      analyseFeasibility(
        agePair(1),
        [pinning([{ age: true }], 'NameGeneratorRoster')],
        config,
        {
          'stage-pin': [
            {
              [entityPrimaryKeyProperty]: 'r1',
              type: 'person',
              [entityAttributesProperty]: { age: 0 },
            } as unknown as NcNode,
          ],
        },
      ),
    ).toEqual([]);
  });

  it('accepts the same comparator pair on an edge type', () => {
    // Nothing fixes an edge value. `additionalAttributes` belongs to a
    // name-generator prompt, whose subject is always a node, and a census
    // prompt's `edgeVariable` names an edge variable without supplying a value
    // for it — `handleDyadCensus` draws it like any other attribute. So the
    // edge scope has nothing to complete around, and the pair that is refused
    // on a node stands here.
    const census = {
      id: 'stage-ts',
      type: 'TieStrengthCensus',
      label: 'Tie strength',
      createEdge: 'friend',
      prompts: [
        {
          id: 'p1',
          text: 'How close?',
          createEdge: 'friend',
          nodeTypes: ['person'],
          edgeVariable: 'closeness',
          negativeLabel: 'Not close',
        },
      ],
    } as unknown as Stage;

    const codebook = {
      node: {
        person: {
          name: 'Person',
          color: 'node-color-seq-1',
          variables: { name: { name: 'Name', type: 'text' } },
        },
      },
      edge: {
        friend: {
          name: 'Friend',
          color: 'edge-color-seq-1',
          variables: {
            closeness: {
              name: 'Closeness',
              type: 'ordinal',
              options: [
                { label: 'Low', value: 1 },
                { label: 'High', value: 2 },
              ],
            },
            since: {
              name: 'Since',
              type: 'number',
              validation: { minValue: 0, maxValue: 1 },
            },
            until: {
              name: 'Until',
              type: 'number',
              validation: {
                minValue: 0,
                maxValue: 1,
                greaterThanVariable: 'since',
              },
            },
          },
        },
      },
    } as unknown as StructuralCodebook;

    expect(
      analyseFeasibility(codebook, [nameGenerator, census], config),
    ).toEqual([]);
  });
});

/**
 * A codebook may declare scopes the stage list never touches. Nothing draws a
 * value for such a scope's variables and nothing submits one, so a rule on them
 * is never applied — and refusing the whole protocol for it blocks interviews
 * the rules it declares are perfectly satisfiable for.
 *
 * The zeroes this pass sees are not the same zero, so these cover each in turn:
 * a node type nothing creates, an edge type whose edges exist while a variable
 * of theirs is never filled, and ego, which the network always carries while
 * its attributes stay empty until an ego-subject stage writes them.
 */
describe('a codebook scope no stage names', () => {
  const contradiction = {
    name: 'Code',
    type: 'text',
    validation: { required: true, minLength: 10, maxLength: 5 },
  };

  const person = {
    name: 'Person',
    color: 'node-color-seq-1',
    variables: { name: { name: 'Name', type: 'text' } },
  };

  const artefact = {
    name: 'Artefact',
    color: 'node-color-seq-2',
    variables: { code: contradiction },
  };

  it('accepts a contradiction on a node type no stage can create', () => {
    const codebook = {
      node: { person, artefact },
    } as unknown as StructuralCodebook;

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  it('accepts a contradiction on an edge type no stage can create', () => {
    const codebook = {
      node: { person },
      edge: {
        kin: {
          name: 'Kin',
          color: 'edge-color-seq-1',
          variables: { code: contradiction },
        },
      },
    } as unknown as StructuralCodebook;

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  it('still refuses the same contradiction on the type its stage creates', () => {
    const codebook = {
      node: {
        person: { ...person, variables: { code: contradiction } },
        artefact,
      },
    } as unknown as StructuralCodebook;

    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.entityTypeName).toBe('Person');
    expect(conflicts[0]?.reason).toBe('minLength 10 exceeds maxLength 5');
  });

  function artefactForm(): Stage {
    return {
      id: 'stage-af',
      type: 'AlterForm',
      label: 'Alter form',
      subject: { entity: 'node', types: ['artefact'] },
      form: { fields: [{ id: 'field-1', variable: 'code', prompt: 'Code' }] },
    } as unknown as Stage;
  }

  const withArtefactContradiction = {
    node: { person, artefact },
  } as unknown as StructuralCodebook;

  it('drops a node type only an alter form names', () => {
    // Nothing fabricates an artefact, so the form writes onto nobody:
    // `handleAlterForm` walks `getStageFilteredNodes`, which is empty, and its
    // loop body never runs. The interview matches it — `AlterForm.tsx` computes
    // `mode === 'form' && items.length === 0`, calls `moveForward()` from an
    // effect and returns null, so no SlidesForm mounts and no Field renders.
    // A rule nothing applies must not refuse the protocol.
    expect(
      analyseFeasibility(
        withArtefactContradiction,
        [nameGenerator, artefactForm()],
        config,
      ),
    ).toEqual([]);
  });

  it('generates that protocol rather than moving the refusal to the draw', () => {
    // The premise the acceptance rests on: the form really does reach nobody.
    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      seed: 1,
      codebook: withArtefactContradiction,
      stages: [nameGenerator, artefactForm()],
    });

    expect(network.nodes.length).toBeGreaterThan(0);
    expect(network.nodes.some((node) => node.type === 'artefact')).toBe(false);
  });

  it('still refuses once any stage creates the type the form names', () => {
    // The drop is gated on the count, not on the form: give the artefacts a
    // maker and every one of them is born holding a `code`.
    const conflicts = analyseFeasibility(
      withArtefactContradiction,
      [
        nameGenerator,
        {
          ...nameGenerator,
          id: 'stage-ng-artefact',
          subject: { entity: 'node', types: ['artefact'] },
        } as unknown as Stage,
        artefactForm(),
      ],
      config,
    );

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.entityTypeName).toBe('Artefact');
  });

  it('accepts a zero-count type that another kind of stage names', () => {
    // A Sociogram's subject keeps the type analysed, but no stage creates an
    // artefact, so the Alter Form asks `code` of nobody and none of its rules
    // is checked. A protocol is refused only where the interview checks a
    // rule, and a stage that the counter does not model proves nothing.
    const sociogram = {
      id: 'stage-socio',
      type: 'Sociogram',
      label: 'Place them',
      subject: { entity: 'node', types: ['artefact'] },
      prompts: [{ id: 'p1', text: 'Place them' }],
    } as unknown as Stage;

    const conflicts = analyseFeasibility(
      withArtefactContradiction,
      [nameGenerator, sociogram, artefactForm()],
      config,
    );

    expect(conflicts).toEqual([]);
  });

  const egoCodebook = {
    ego: {
      variables: {
        code: contradiction,
        name: { name: 'Name', type: 'text' },
      },
    },
    node: { person },
  } as unknown as StructuralCodebook;

  it('accepts a contradiction on ego when no stage writes it', () => {
    // `generateNetwork` leaves `egoAttributes` empty for a stage list with no
    // ego-subject stage, so no value of `code` is drawn and none submitted.
    expect(analyseFeasibility(egoCodebook, [nameGenerator], config)).toEqual(
      [],
    );
  });

  it('still refuses the same contradiction once an EgoForm writes ego', () => {
    const conflicts = analyseFeasibility(
      egoCodebook,
      [nameGenerator, egoFormAsking('code')],
      config,
    );

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.entity).toBe('ego');
    expect(conflicts[0]?.reason).toBe('minLength 10 exceeds maxLength 5');
  });

  it('accepts a contradiction on an ego variable that no Ego Form asks', () => {
    // `handleEgoForm` draws only the fields that its form asks, as the
    // interview writes only those, so a form still empty mid-edit, or one that
    // asks other variables, never draws `code`.
    const emptyForm = { ...egoForm, form: { fields: [] } } as unknown as Stage;

    expect(
      analyseFeasibility(egoCodebook, [nameGenerator, emptyForm], config),
    ).toEqual([]);
    expect(
      analyseFeasibility(egoCodebook, [nameGenerator, egoForm], config),
    ).toEqual([]);
  });

  it('accepts a contradiction on an ego variable held equal to one that a form asks', () => {
    // `code` declares that it must be the same as `name`, but no Ego Form asks
    // `code`, so none of its rules is checked, its contradiction included.
    const grouped = {
      ego: {
        variables: {
          code: {
            ...contradiction,
            validation: { ...contradiction.validation, sameAs: 'name' },
          },
          name: { name: 'Name', type: 'text' },
        },
      },
      node: { person },
    } as unknown as StructuralCodebook;

    expect(
      analyseFeasibility(grouped, [nameGenerator, egoForm], config),
    ).toEqual([]);
  });
});

/**
 * The same question one step coarser: not which variable of a type is written,
 * but whether the stage naming the type does anything at all. A content stage
 * names its subject through the very tags a name generator does while
 * `generateNetwork` runs no handler for it, so a type only such a stage names
 * has no entity to carry a value — and the reading has to come from the
 * dispatch, which is why each acceptance below is paired with what the
 * generator actually builds.
 */
describe('a codebook scope only a content stage names', () => {
  const contradiction = {
    name: 'Code',
    type: 'text',
    validation: { required: true, minLength: 10, maxLength: 5 },
  };

  const plainPerson = {
    name: 'Person',
    color: 'node-color-seq-1',
    variables: { name: { name: 'Name', type: 'text' } },
  };

  const person = { ...plainPerson, variables: { code: contradiction } };

  function narrative(displayed?: string[]): Stage {
    return {
      id: 'stage-nr',
      type: 'Narrative',
      label: 'Narrative',
      subject: { entity: 'node', types: ['person'] },
      presets: [
        {
          id: 'preset-1',
          label: 'Ties',
          layout: 'layout',
          ...(displayed ? { edges: { display: displayed } } : {}),
        },
      ],
    } as unknown as Stage;
  }

  const nodeCodebook = { node: { person } } as unknown as StructuralCodebook;

  it('accepts a contradiction on a node type only a Narrative displays', () => {
    expect(analyseFeasibility(nodeCodebook, [narrative()], config)).toEqual([]);
  });

  it('builds no node of that type, which is what the acceptance rests on', () => {
    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      codebook: nodeCodebook,
      stages: [narrative()],
      seed: 1,
    });

    expect(network.nodes).toEqual([]);
    expect(network.edges).toEqual([]);
  });

  it('runs no handler for any content stage type', () => {
    // The ground the classification stands on, read from the dispatch rather
    // than from intuition about stage names: a lone stage of each listed type
    // leaves the network exactly as `generateNetwork` starts it. A handler
    // taught to create or write for one of these would fail here first.
    const codebook = {
      node: { person: plainPerson },
    } as unknown as StructuralCodebook;

    for (const type of CONTENT_STAGE_TYPES) {
      const stage = {
        id: `stage-${type}`,
        type,
        label: type,
        subject: { entity: 'node', types: ['person'] },
        prompts: [{ id: 'p1', text: 'Read this' }],
      } as unknown as Stage;

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages: [stage],
        seed: 1,
      });

      expect(network.nodes, `${type} built nodes`).toEqual([]);
      expect(network.edges, `${type} built edges`).toEqual([]);
      expect(
        network.ego[entityAttributesProperty],
        `${type} wrote ego`,
      ).toEqual({});
    }
  });

  it('refuses a stage type neither the dispatch nor the list knows', () => {
    // The other half of the same switch: what keeps the content list honest is
    // that removing a type from it lands the stage here. An unrecognised type
    // is read as a writer above, so its scopes stay analysed — which costs
    // nothing, since the run refuses outright either way.
    const unknownStage = {
      id: 'stage-unknown',
      type: 'SomeNewStageType',
      label: 'Unknown',
    } as unknown as Stage;

    expect(() =>
      generateNetwork({
        ...ENGLISH_FORMS,
        codebook: {
          node: { person: plainPerson },
        } as unknown as StructuralCodebook,
        stages: [unknownStage],
        seed: 1,
      }),
    ).toThrow(/Unsupported stage type "SomeNewStageType"/);
  });

  it('still refuses the contradiction where a name generator creates the type', () => {
    const conflicts = analyseFeasibility(
      nodeCodebook,
      [nameGenerator, narrative()],
      config,
    );

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.entityTypeName).toBe('Person');
    expect(conflicts[0]?.reason).toBe('minLength 10 exceeds maxLength 5');
  });

  const edgeCodebook = {
    node: { person: plainPerson },
    edge: {
      kin: {
        name: 'Kin',
        color: 'edge-color-seq-1',
        variables: { code: contradiction },
      },
    },
  } as unknown as StructuralCodebook;

  it('accepts a contradiction on an edge type only a Narrative preset displays', () => {
    expect(
      analyseFeasibility(
        edgeCodebook,
        [nameGenerator, narrative(['kin'])],
        config,
      ),
    ).toEqual([]);
  });

  it('still refuses it for every stage that can create the edge', () => {
    const sociogram = {
      id: 'stage-sg',
      type: 'Sociogram',
      label: 'Sociogram',
      subject: { entity: 'node', types: ['person'] },
      prompts: [
        {
          id: 'p1',
          text: 'Draw ties',
          edges: { create: 'kin' },
        },
      ],
    } as unknown as Stage;

    const dyadCensus = {
      id: 'stage-dc',
      type: 'DyadCensus',
      label: 'Dyad census',
      prompts: [
        {
          id: 'p1',
          text: 'Do these two know each other?',
          createEdge: 'kin',
          nodeTypes: ['person'],
        },
      ],
    } as unknown as Stage;

    const composer = {
      id: 'stage-nc',
      type: 'NetworkComposer',
      label: 'Composer',
      nodes: [
        {
          id: 'n1',
          subject: { entity: 'node', type: 'person' },
          label: { en: 'Add a person' },
          quickAdd: 'name',
        },
      ],
      edges: [{ subject: { entity: 'edge', type: 'kin' } }],
    } as unknown as Stage;

    // A form that asks `code` on every edge, so that its rules are checked
    // wherever an edge exists.
    const kinForm = {
      id: 'stage-kin-form',
      type: 'AlterEdgeForm',
      label: 'About the tie',
      subject: { entity: 'edge', type: 'kin' },
      form: { fields: [{ id: 'field-1', variable: 'code', prompt: 'Code' }] },
    } as unknown as Stage;

    for (const creator of [sociogram, dyadCensus, composer]) {
      const conflicts = analyseFeasibility(
        edgeCodebook,
        [nameGenerator, creator, narrative(['kin']), kinForm],
        config,
      );

      expect(conflicts, `${creator.type} lost its edge scope`).toHaveLength(1);
      expect(conflicts[0]?.entityTypeName).toBe('Kin');
    }
  });
});

describe('SyntheticDataConstraintError', () => {
  it('names every conflicting variable in its message', () => {
    const error = new SyntheticDataConstraintError([
      {
        entity: 'node',
        entityType: 'person',
        variableIds: ['name'],
        variableNames: ['Name'],
        rules: ['minLength', 'maxLength'],
        reason: 'minLength 24 exceeds maxLength 10',
      },
    ]);

    expect(error.message).toContain('person');
    expect(error.message).toContain('Name');
    expect(error.message).toContain('minLength 24 exceeds maxLength 10');
    expect(error.conflicts).toHaveLength(1);
    expect(error.name).toBe('SyntheticDataConstraintError');
  });
});

/**
 * The schema bounds neither length rule, so an imported protocol can declare a
 * text floor no run can materialise. Refused from the declared rule alone —
 * before a seed is consulted, and before anything builds, pads or measures a
 * string of that length.
 */
describe('a text length beyond what a generated value can hold', () => {
  const overCap = {
    name: 'Bio',
    type: 'text',
    validation: { required: true, minLength: 1_000_000_000 },
  };

  it('refuses it without allocating a value of that length', () => {
    const codebook = codebookWith({ bio: overCap });

    const started = performance.now();
    const conflicts = analyseFeasibility(codebook, [nameGenerator], config);
    const elapsed = performance.now() - started;

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.variableNames).toEqual(['Bio']);
    expect(conflicts[0]?.rules).toEqual(['minLength']);
    expect(conflicts[0]?.reason).toBe(
      `minLength 1000000000 exceeds the ${MAX_TEXT_DRAW_LENGTH} characters a generated value can hold`,
    );
    // A billion-character `padEnd` throws `RangeError: Invalid string length`,
    // and the merely-huge floors below it allocate hundreds of megabytes. This
    // pass reads the number and stops, so neither is on its path.
    expect(elapsed).toBeLessThan(1000);
  });

  it('names the variable rather than its codebook key', () => {
    // An Architect-authored protocol keys its variables by UUID, which names
    // nothing the researcher reading the refusal would recognise.
    const key = '3f2b81c6-5a4d-42e9-9a17-6c8de4b0f512';
    const conflicts = analyseFeasibility(
      codebookWith({ [key]: overCap }),
      [nameGenerator],
      config,
    );

    expect(conflicts[0]?.variableNames).toEqual(['Bio']);
    expect(conflicts[0]?.variableIds).toEqual([key]);
  });

  it('refuses it on ego', () => {
    const codebook = {
      ego: { variables: { bio: overCap } },
    } as unknown as StructuralCodebook;

    const conflicts = analyseFeasibility(
      codebook,
      [egoFormAsking('bio')],
      config,
    );

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.entity).toBe('ego');
    expect(conflicts[0]?.variableNames).toEqual(['Bio']);
  });

  it('refuses it on an edge type', () => {
    const census = {
      id: 'stage-dc',
      type: 'DyadCensus',
      label: 'Related?',
      prompts: [
        {
          id: 'p1',
          text: 'Are they related?',
          createEdge: 'kin',
          nodeTypes: ['person'],
        },
      ],
    } as unknown as Stage;

    const edgeForm = {
      id: 'stage-aef',
      type: 'AlterEdgeForm',
      label: 'About this tie',
      subject: { entity: 'edge', type: 'kin' },
      form: { fields: [{ id: 'field-1', variable: 'bio', prompt: 'Bio' }] },
    } as unknown as Stage;

    const codebook = {
      node: {
        person: {
          name: 'Person',
          color: 'node-color-seq-1',
          variables: {
            name: {
              name: 'Name',
              type: 'text',
              validation: { required: true },
            },
          },
        },
      },
      edge: {
        kin: {
          name: 'Kin',
          color: 'edge-color-seq-1',
          variables: { bio: overCap },
        },
      },
    } as unknown as StructuralCodebook;

    const conflicts = analyseFeasibility(
      codebook,
      [nameGenerator, census, edgeForm],
      config,
    );

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.entity).toBe('edge');
    expect(conflicts[0]?.entityTypeName).toBe('Kin');
    expect(conflicts[0]?.variableNames).toEqual(['Bio']);
  });

  it('accepts a floor at the cap', () => {
    const codebook = codebookWith({
      bio: {
        name: 'Bio',
        type: 'text',
        validation: { minLength: MAX_TEXT_DRAW_LENGTH },
      },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });

  it('accepts a ceiling above the cap, which a shorter draw satisfies', () => {
    // Only `minLength` forces a length. A `maxLength` past the cap is met by
    // drawing shorter, so refusing it would turn away a protocol whose data is
    // perfectly generatable.
    const codebook = codebookWith({
      bio: {
        name: 'Bio',
        type: 'text',
        validation: { maxLength: 1_000_000_000, unique: true },
      },
    });

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([]);
  });
});

describe('roster rows whose values a later form asks, at the seam the counts feed', () => {
  // The collector judges a row by the values that no later form asks, as the
  // draw does. A later form asks Age here, so the participant can change a
  // row's age there, and every row becomes a person whatever age it gives.
  const codebook = {
    node: {
      person: {
        name: 'Person',
        color: 'node-color-seq-1',
        variables: {
          age: { name: 'Age', type: 'number', validation: { minValue: 18 } },
          member: {
            name: 'Member',
            type: 'boolean',
            validation: { required: true, unique: true },
          },
        },
      },
    },
    edge: {
      knows: {
        name: 'Knows',
        color: 'edge-color-seq-1',
        variables: {
          strength: {
            name: 'Strength',
            type: 'boolean',
            validation: { required: true, unique: true },
          },
        },
      },
    },
  } as unknown as StructuralCodebook;

  const roster = {
    id: 'stage-roster',
    type: 'NameGeneratorRoster',
    allAddedNotice: { en: 'There is nothing left to add from this list.' },
    maxNodesNotice: {
      en: 'You have completed this task. Click the next arrow to continue.',
    },
    label: 'Roster',
    subject: { entity: 'node', types: ['person'] },
    dataSource: 'roster-asset',
    prompts: [{ id: 'p1', text: 'Pick people' }],
    behaviours: { minNodes: 3, maxNodes: 3 },
  } as unknown as Stage;

  const census = {
    id: 'stage-census',
    type: 'DyadCensus',
    label: 'Census',
    prompts: [
      {
        id: 'p1',
        text: 'Do they know each other?',
        createEdge: 'knows',
        nodeTypes: ['person'],
      },
    ],
  } as unknown as Stage;

  /** Asks Strength of every edge, so that its `unique` rule is checked. */
  const strengthForm = {
    id: 'stage-strength',
    type: 'AlterEdgeForm',
    label: 'About the tie',
    subject: { entity: 'edge', type: 'knows' },
    form: {
      fields: [{ id: 'field-1', variable: 'strength', prompt: 'Strong?' }],
    },
  } as unknown as Stage;

  function ages(...values: number[]): Record<string, NcNode[]> {
    return {
      'stage-roster': values.map(
        (age, index) =>
          ({
            [entityPrimaryKeyProperty]: `r${index}`,
            type: 'person',
            [entityAttributesProperty]: { age },
          }) as unknown as NcNode,
      ),
    };
  }

  it('counts the people that rows below the floor become', () => {
    // The ages are below the floor that Age declares, but the later form lets
    // the participant change them. The roster must add three people, and the
    // later form asks each of them a unique Boolean, which has two values.
    const conflicts = analyseFeasibility(
      codebook,
      [roster, alterFormAsking('age', 'member'), census, strengthForm],
      config,
      ages(5, 6, 7),
    );

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.variableNames).toEqual(['Member']);
    expect(conflicts[0]?.reason).toMatch(/3 nodes of this type must be added/);
  });

  it('refuses when the rows give ages that the floor admits', () => {
    const conflicts = analyseFeasibility(
      codebook,
      [roster, alterFormAsking('age', 'member'), census, strengthForm],
      config,
      ages(21, 22, 23),
    );

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.variableNames).toEqual(['Member']);
    expect(conflicts[0]?.reason).toMatch(/3 nodes of this type must be added/);
  });

  it('does not refuse a unique edge answer, since no stage requires an edge', () => {
    // Three people make three pairs and a two-value unique domain cannot
    // cover them, but a participant may answer "no" for every pair.
    expect(
      analyseFeasibility(
        codebook,
        [roster, alterFormAsking('age'), census, strengthForm],
        config,
        ages(21, 22, 23),
      ),
    ).toEqual([]);
  });
});

describe('localized generation refusal metadata', () => {
  it.each([
    {
      type: 'text',
      validation: { required: true, minLength: 24, maxLength: 10 },
      code: 'invertedBounds',
      spanish: 'El mínimo supera el máximo',
    },
    {
      type: 'text',
      validation: { required: true, maxLength: 0 },
      code: 'requiredEmptyText',
      spanish: 'La longitud máxima del texto es cero',
    },
    {
      type: 'text',
      validation: { required: true, minLength: MAX_TEXT_DRAW_LENGTH + 1 },
      code: 'textGenerationLimit',
      spanish: 'La longitud mínima del texto supera el tamaño',
    },
  ])(
    'carries $code from the generator into Spanish guidance',
    ({ type, validation, code, spanish }) => {
      const codebook = codebookWith({
        name: { name: 'Researcher name', type, validation },
      });
      const conflicts = analyseFeasibility(codebook, [nameGenerator], config);
      expect(conflicts).toHaveLength(1);
      const conflict = conflicts[0];
      if (!conflict) throw new Error('Expected a generation refusal');
      expect(conflict.reasonCode).toBe(code);
      const diagnostic = conflict.reason;
      const intl = createAppIntl({
        locale: 'es',
        messages: spanishMessages,
      });
      expect(formatConstraintConflictReason(conflict, intl)).toContain(spanish);
      expect(conflict.variableNames).toEqual(['Researcher name']);
      expect(conflict.reason).toBe(diagnostic);
    },
  );
});

describe('email addresses and text patterns', () => {
  const pattern = (regex: string) => ({
    regex,
    hint: { en: 'Use the format shown.' },
    errorMessage: { en: 'Your answer does not match the format.' },
  });

  // Valid patterns that the generator finds no answer for: one that a length
  // rule contradicts, and two that some answers match ("aaa" and "123456")
  // but that use a lookahead and a backreference which the generator does
  // not read. Each such answer is left blank, on every seed, rather than the
  // protocol being refused.
  const LENGTH_CONTRADICTED = '^\\d{3}$';
  const BACKREFERENCE_IN_LOOKAHEAD = '^(?=(\\w))\\1{3}$';
  const SIX_DIGITS_LOOKAHEAD =
    '^(?=.*\\d.*\\d.*\\d.*\\d.*\\d.*\\d)[a-z0-9]{6}$';

  const blankAnswerCodebook = codebookWith({
    // `required`, with a pattern that the length rule contradicts.
    shortCode: {
      name: 'Short code',
      type: 'text',
      validation: {
        required: true,
        pattern: pattern(LENGTH_CONTRADICTED),
        minLength: 5,
      },
    },
    // `unique`, with an empty value space for eight people.
    repeated: {
      name: 'Repeated',
      type: 'text',
      validation: {
        required: true,
        unique: true,
        pattern: pattern(BACKREFERENCE_IN_LOOKAHEAD),
      },
    },
    // A `sameAs` pair shares one value, so both answers are blank.
    pin: {
      name: 'PIN',
      type: 'text',
      validation: { pattern: pattern(SIX_DIGITS_LOOKAHEAD) },
    },
    confirmPin: {
      name: 'Confirm PIN',
      type: 'text',
      validation: { required: true, sameAs: 'pin' },
    },
    // Compared against a blank answer, which the interview skips.
    nickname: {
      name: 'Nickname',
      type: 'text',
      validation: { required: true, differentFrom: 'shortCode' },
    },
    // A pattern that the generator can match is still answered.
    code: {
      name: 'Code',
      type: 'text',
      validation: {
        required: true,
        unique: true,
        pattern: pattern('^[A-Z]{2}-\\d{3}$'),
      },
    },
  });

  const blankAnswerStage = {
    id: 'stage-blank',
    type: 'NameGenerator',
    label: { en: 'Name generator' },
    subject: { entity: 'node', types: ['person'] },
    form: {
      title: { en: 'Add' },
      content: {
        en: printContentDocument(
          ['f1', 'f2', 'f3', 'f4', 'f5', 'f6'].map((fieldId) => ({
            kind: 'field' as const,
            fieldId,
          })),
        ),
      },
      fields: [
        { id: 'f1', variable: 'shortCode', prompt: { en: 'Short code?' } },
        { id: 'f2', variable: 'repeated', prompt: { en: 'Repeated?' } },
        { id: 'f3', variable: 'pin', prompt: { en: 'PIN?' } },
        { id: 'f4', variable: 'confirmPin', prompt: { en: 'Confirm PIN?' } },
        { id: 'f5', variable: 'nickname', prompt: { en: 'Nickname?' } },
        { id: 'f6', variable: 'code', prompt: { en: 'Code?' } },
      ],
    },
    prompts: [{ id: 'p1', text: { en: 'Name people' } }],
    behaviours: { minNodes: 8, maxNodes: 8 },
  } as unknown as Stage;

  it('uses valid patterns that some answers match', () => {
    expect(new RegExp(BACKREFERENCE_IN_LOOKAHEAD, 'u').test('aaa')).toBe(true);
    expect(new RegExp(SIX_DIGITS_LOOKAHEAD, 'u').test('123456')).toBe(true);
  });

  it('accepts a protocol whose pattern answers the generator cannot find', () => {
    expect(
      analyseFeasibility(blankAnswerCodebook, [blankAnswerStage], config),
    ).toEqual([]);
  });

  it.each([1, 2, 3, 42])(
    'leaves those answers blank, and answers the rest (seed %i)',
    (seed) => {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: blankAnswerCodebook,
        stages: [blankAnswerStage],
        seed,
      });

      expect(network.nodes).toHaveLength(8);
      for (const node of network.nodes) {
        const attributes = node[entityAttributesProperty];
        for (const blank of ['shortCode', 'repeated', 'pin', 'confirmPin']) {
          expect(isUnanswered(attributes[blank])).toBe(true);
        }
        expect(isUnanswered(attributes.nickname)).toBe(false);
        expect(attributes.code).toMatch(/^[A-Z]{2}-\d{3}$/);
      }
      expect(
        new Set(
          network.nodes.map((node) => node[entityAttributesProperty].code),
        ).size,
      ).toBe(8);
    },
  );

  // The value of a sameAs group meets every member's pattern, so it is drawn
  // at a length that every pattern matches, whichever member comes first. A
  // pattern that accepts any length draws, at its usual length, nothing that
  // the other pattern accepts.
  it.each([
    { first: '^\\d+$', second: '^\\d{10}$' },
    { first: '^\\d{10}$', second: '^\\d+$' },
    { first: '^\\w+$', second: '^[A-Z]{2}\\d{4}$' },
    { first: '^[A-Z]{2}\\d{4}$', second: '^\\w+$' },
    { first: '^\\d+$', second: '^.{3}$' },
    { first: '^.{30}$', second: '^\\d+$' },
  ])(
    'accepts $first and $second held equal by sameAs, and draws an answer that matches both',
    ({ first, second }) => {
      expect(
        analyseFeasibility(
          codebookWith({
            answer: {
              name: 'Answer',
              type: 'text',
              validation: { pattern: pattern(first) },
            },
            confirmation: {
              name: 'Confirmation',
              type: 'text',
              validation: { pattern: pattern(second), sameAs: 'answer' },
            },
          }),
          [nameGenerator],
          config,
        ),
      ).toEqual([]);

      const constraints = {
        required: false,
        unique: false,
        patterns: [first, second],
      };
      const draw = textFormatDrawFor(constraints);
      if (draw?.kind !== 'drawable') throw new Error('Expected a draw');
      for (const index of [0, 1, 7, 50]) {
        const value = draw.valueAt(index);
        expect(new RegExp(first, 'u').test(value)).toBe(true);
        expect(new RegExp(second, 'u').test(value)).toBe(true);
      }
    },
  );

  // An address is drawn at the length that a pattern on the whole answer
  // asks for.
  it('draws an email address as long as a pattern asks for', () => {
    const constraints = {
      required: false,
      unique: false,
      email: true,
      patterns: ['^.{30}$'],
    };
    const draw = textFormatDrawFor(constraints);
    if (draw?.kind !== 'drawable') throw new Error('Expected a draw');
    for (const index of [0, 1, 7, 50]) {
      const value = draw.valueAt(index);
      expect(value).toHaveLength(30);
      expect(textFormatRuleBroken(value, constraints)).toBeUndefined();
    }
  });

  it('reports a maximum length shorter than any email address once, as the schema does', () => {
    const conflicts = analyseFeasibility(
      codebookWith({
        email: {
          name: 'Email',
          type: 'text',
          validation: { required: true, email: true, maxLength: 5 },
        },
      }),
      [nameGenerator],
      config,
    );

    expect(conflicts).toEqual([
      expect.objectContaining({
        variableNames: ['Email'],
        reasonCode: 'maxLengthBelowEmail',
      }),
    ]);
  });

  it('counts the answers a unique pattern accepts against the nodes that need one', () => {
    const conflicts = analyseFeasibility(
      codebookWith({
        answer: {
          name: 'Answer',
          type: 'text',
          validation: {
            required: true,
            unique: true,
            pattern: pattern('^(yes|no|maybe)$'),
          },
        },
      }),
      [requiredNameGenerator],
      config,
    );

    expect(conflicts).toEqual([
      expect.objectContaining({
        variableNames: ['Answer'],
        reasonCode: 'insufficientUniqueValues',
      }),
    ]);
    expect(conflicts[0]?.reason).toMatch(/only 3 distinct values/);
  });

  // An answer exists for each of these, so generation must find one: an
  // address on the domain that a pattern asks for, and an answer as long as a
  // pattern asks for with no Minimum length rule repeating it.
  it.each([
    { validation: { email: true, pattern: pattern('\\.edu$') } },
    { validation: { email: true, pattern: pattern('northwestern\\.edu$') } },
    { validation: { email: true, pattern: pattern('edu') } },
    { validation: { email: true, pattern: pattern('\\.ac\\.uk$') } },
    { validation: { email: true, pattern: pattern('^s\\d{7}') } },
    // A pattern on the start of the address that includes the "@".
    { validation: { email: true, pattern: pattern('^\\d{8}@') } },
    { validation: { email: true, pattern: pattern('^s\\d{7}@') } },
    { validation: { email: true, pattern: pattern('^[a-z]+\\.[a-z]+@') } },
    { validation: { email: true, pattern: pattern('\\d{7}@') } },
    { validation: { email: true, pattern: pattern('@northwestern\\.edu$') } },
    { validation: { pattern: pattern('^(\\S+\\s+){49}\\S+') } },
    { validation: { pattern: pattern('^.{100,}$') } },
    { validation: { pattern: pattern('(\\S+\\s+){49}\\S+') } },
    { validation: { pattern: pattern('^\\p{L}+$') } },
    { validation: { pattern: pattern('^\\p{Lu}{3}$') } },
    // Scripts, emoji and characters outside the Basic Multilingual Plane.
    { validation: { pattern: pattern('^\\p{Script=Hiragana}+$') } },
    { validation: { pattern: pattern('^\\p{sc=Katakana}+$') } },
    { validation: { pattern: pattern('^\\p{Script=Hangul}+$') } },
    { validation: { pattern: pattern('^\\p{Script=Hebrew}+$') } },
    { validation: { pattern: pattern('^\\p{Script=Thai}+$') } },
    { validation: { pattern: pattern('^\\p{Emoji_Presentation}$') } },
    { validation: { pattern: pattern('^[😀😃]$') } },
    { validation: { pattern: pattern('^[😀-🙏]+$') } },
    // Each emoji is two UTF-16 code units long, as the length rules count.
    { validation: { pattern: pattern('^[😀-🙏]+$'), maxLength: 5 } },
    { validation: { pattern: pattern('^[\\u{1F600}-\\u{1F64F}]+$') } },
    { validation: { pattern: pattern('^[\\uD83D\\uDE00-\\uD83D\\uDE4F]+$') } },
    { validation: { pattern: pattern('^[^\\x00-\\x7F]+$') } },
    // A lookahead at the start that limits the length of the answer, with no
    // Maximum length rule repeating it.
    { validation: { pattern: pattern('^(?=.{3,10}$)\\w+$') } },
    { validation: { pattern: pattern('^(?=.{3,11}$)[a-z]+$') } },
    { validation: { pattern: pattern('^(?=.{6,8}$)[A-Za-z0-9]+$') } },
    { validation: { pattern: pattern('^(?=.{5}$)[a-z]+\\d+$') } },
    { validation: { pattern: pattern('^(?=.{3,10}$)(?!.*__)[a-z0-9_]+$') } },
    { validation: { pattern: pattern('^(?!.{9})[A-Z0-9]+$') } },
    { validation: { pattern: pattern('^(?!.{0,5}$)[a-z]+$') } },
    // A lookahead that an answer of any length can avoid limits no length.
    { validation: { pattern: pattern('^(?!\\d{9})[A-Z0-9]+$') } },
    { validation: { email: true, pattern: pattern('^(?=.{8,14}$)') } },
  ])(
    'accepts $validation.pattern.regex (email: $validation.email), and draws answers that meet every rule',
    ({ validation }) => {
      expect(
        analyseFeasibility(
          codebookWith({
            answer: { name: 'Answer', type: 'text', validation },
          }),
          [nameGenerator],
          config,
        ),
      ).toEqual([]);

      const constraints = {
        required: false,
        unique: false,
        email: 'email' in validation ? validation.email : undefined,
        patterns: [validation.pattern.regex],
      };
      const draw = textFormatDrawFor(constraints);
      if (draw?.kind !== 'drawable') throw new Error('Expected a draw');
      const expression = new RegExp(validation.pattern.regex, 'u');
      for (const index of [0, 1, 7, 50]) {
        const value = draw.valueAt(index);
        expect(expression.test(value)).toBe(true);
        expect(textFormatRuleBroken(value, constraints)).toBeUndefined();
      }
    },
  );

  // A backreference is read as empty when the answers of a pattern are
  // counted, so every answer drawn from `\d{4}([-/.])\d{2}\1\d{2}` is one
  // character longer than the length that it is counted at. A rule on the
  // answer's length (a lookahead, a Minimum length rule, or another pattern
  // of a `sameAs` group) must not rule out that counted length.
  it.each([
    { patterns: ['^(?=.{10}$)\\d{4}([-/.])\\d{2}\\1\\d{2}$'] },
    { patterns: ['^(?=.{12}$)\\d{3}([- ])\\d{3}\\1\\d{4}$'] },
    { patterns: ['^(?=.{4}$)(\\d)\\1{3}$'] },
    { patterns: ['^(?=.{2,6}$)(\\d)\\1+$'] },
    { patterns: ['^\\d{4}([-/.])\\d{2}\\1\\d{2}$'], minLength: 10 },
    { patterns: ['^\\d{4}([-/.])\\d{2}\\1\\d{2}$', '^.{10}$'] },
  ])(
    'draws answers for $patterns (Minimum length: $minLength), which has a backreference',
    ({ patterns, minLength }) => {
      if (patterns.length === 1 && patterns[0] !== undefined) {
        expect(
          analyseFeasibility(
            codebookWith({
              answer: {
                name: 'Answer',
                type: 'text',
                validation: {
                  pattern: pattern(patterns[0]),
                  ...(minLength === undefined ? {} : { minLength }),
                },
              },
            }),
            [nameGenerator],
            config,
          ),
        ).toEqual([]);
      }

      const constraints = {
        required: false,
        unique: false,
        patterns,
        minLength,
      };
      const draw = textFormatDrawFor(constraints);
      if (draw?.kind !== 'drawable') throw new Error('Expected a draw');
      const expressions = patterns.map((regex) => new RegExp(regex, 'u'));
      for (const index of [0, 1, 7, 50]) {
        const value = draw.valueAt(index);
        for (const expression of expressions) {
          expect(expression.test(value)).toBe(true);
        }
        expect(value.length).toBeGreaterThanOrEqual(minLength ?? 1);
        expect(textFormatRuleBroken(value, constraints)).toBeUndefined();
      }
    },
  );

  // A unique draw walks the values from the first: each must be new. In
  // `.edu$` the dot is any character, so most addresses drawn with it are
  // not addresses, and the ones that are must still differ.
  it.each(['.edu$', '.edu', '\\.edu$'])(
    'draws distinct addresses for a unique answer with the pattern %s',
    (regex) => {
      const constraints = {
        required: true,
        unique: true,
        email: true,
        patterns: [regex],
      };
      const draw = textFormatDrawFor(constraints);
      if (draw?.kind !== 'drawable') throw new Error('Expected a draw');
      const values = Array.from({ length: 200 }, (_, index) =>
        draw.valueAt(index),
      );
      expect(new Set(values).size).toBe(200);
      expect(draw.count).toBeGreaterThanOrEqual(200);
      for (const value of values) {
        expect(textFormatRuleBroken(value, constraints)).toBeUndefined();
      }

      const codebook = codebookWith({
        email: {
          name: 'Email',
          type: 'text',
          validation: {
            email: true,
            unique: true,
            required: true,
            pattern: pattern(regex),
          },
        },
      });
      const stage = {
        id: 'stage-email',
        type: 'NameGenerator',
        label: { en: 'Name generator' },
        subject: { entity: 'node', types: ['person'] },
        form: {
          title: { en: 'Add' },
          content: {
            en: printContentDocument([{ kind: 'field', fieldId: 'f1' }]),
          },
          fields: [{ id: 'f1', variable: 'email', prompt: { en: 'Email?' } }],
        },
        prompts: [{ id: 'p1', text: { en: 'Name people' } }],
        behaviours: { minNodes: 8, maxNodes: 8 },
      } as unknown as Stage;
      for (const seed of [1, 2, 3]) {
        const { network } = generateNetwork({
          ...ENGLISH_FORMS,
          codebook,
          stages: [stage],
          seed,
        });
        const drawn = network.nodes.map(
          (node) => node[entityAttributesProperty].email,
        );
        expect(drawn).toHaveLength(8);
        expect(new Set(drawn).size).toBe(8);
      }
    },
  );

  it('accepts a pattern and an email address that answers can meet', () => {
    expect(
      analyseFeasibility(
        codebookWith({
          code: {
            name: 'Code',
            type: 'text',
            validation: {
              unique: true,
              pattern: pattern('^[A-Z]{2}-\\d{3}$'),
            },
          },
          email: {
            name: 'Email',
            type: 'text',
            validation: { unique: true, email: true, maxLength: 6 },
          },
        }),
        [nameGenerator],
        config,
      ),
    ).toEqual([]);
  });
});
