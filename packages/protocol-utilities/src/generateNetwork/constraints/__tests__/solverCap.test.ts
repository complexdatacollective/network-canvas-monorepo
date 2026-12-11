import { describe, expect, it, vi } from 'vitest';

import {
  asEntityAttributeReference,
  type Stage,
  type StructuralCodebook,
  type Variables,
} from '@codaco/protocol-validation';

import { ENGLISH_FORMS } from '../../../__tests__/englishForms.ts';
import { ValueGenerator } from '../../../ValueGenerator.ts';
import { resolveGenerationConfig } from '../../config.ts';
import type { GenerationContext } from '../../context.ts';
import { buildEntityConstraints } from '../buildConstraints.ts';
import { analyseFeasibility } from '../feasibility.ts';
import { generateEntityAttributes } from '../generateEntityAttributes.ts';
import { UniqueRegistry } from '../uniqueRegistry.ts';

// A three-node search budget: any component of five or more variables
// provably exceeds it, since a solution alone needs one node per variable.
// Only the search budget shrinks; every other limit keeps its real value.
vi.mock(import('../solverLimits.ts'), async (importOriginal) => ({
  ...(await importOriginal()),
  MAX_SEARCH_NODES: 3,
}));

const TODAY = '2026-07-27';
const config = resolveGenerationConfig({ today: TODAY });

const nameGenerator = {
  id: 'stage-1',
  type: 'NameGenerator',
  maxNodesNotice: {
    en: 'You have completed this task. Click the next arrow to continue.',
  },
  label: 'Name generator',
  subject: { entity: 'node', type: 'person' },
  prompts: [{ id: 'p1', text: 'Name people' }],
  behaviours: { maxNodes: 8 },
} as unknown as Stage;

/** Five required booleans in a ring of differentFrom: an odd cycle, unsatisfiable. */
function oddRingVariables(): Record<string, unknown> {
  const variables: Record<string, unknown> = {};
  for (let i = 0; i < 5; i++) {
    variables[`v${i}`] = {
      name: `V${i}`,
      type: 'boolean',
      validation: { required: true, differentFrom: i > 0 ? `v${i - 1}` : 'v4' },
    };
  }
  return variables;
}

describe('solver search budget exhaustion', () => {
  it('keeps delegated contradiction proofs independent of the search budget', () => {
    // The generation solver reaches "unknown" under this budget, but
    // protocol-validation proves Boolean parity directly. Delegating that
    // proof must not weaken it according to a generation-only search limit.
    const codebook = {
      node: {
        person: { color: 'node-color-seq-1', variables: oddRingVariables() },
      },
    } as unknown as StructuralCodebook;

    expect(analyseFeasibility(codebook, [nameGenerator], config)).toEqual([
      expect.objectContaining({
        rules: ['differentFrom'],
        variableNames: ['V0', 'V1', 'V2', 'V3', 'V4'],
      }),
    ]);
  });

  it('generates through the greedy path when the search budget runs out', () => {
    // Six values in a ring over [0, 4] is satisfiable but needs at least six
    // nodes; under the tiny budget the solve reports unknown and the greedy
    // path must still produce a complete entity.
    const variables: Variables = {};
    for (let i = 0; i < 6; i++) {
      variables[`v${i}`] = {
        name: `V${i}`,
        type: 'number',
        validation: {
          minValue: 0,
          maxValue: 4,
          differentFrom: asEntityAttributeReference(i > 0 ? `v${i - 1}` : 'v5'),
        },
      };
    }
    const entity = buildEntityConstraints(variables, TODAY);

    const ctx: GenerationContext = {
      codebook: {},
      valueGen: new ValueGenerator(1, TODAY),
      config,
      usedRosterUids: new Set(),
      externalData: undefined,
      respectSkipLogicAndFiltering: false,
      formLanguage: ENGLISH_FORMS.formLanguage,
      formLocalization: ENGLISH_FORMS.localization,
      uniqueRegistry: new UniqueRegistry(),
      entityConstraints: { ego: new Map(), node: new Map(), edge: new Map() },
      edgeVariablesAskedWhenShown: new Map(),
    };

    const spy = vi.spyOn(ctx.valueGen, 'randomInt');
    const attrs = generateEntityAttributes(
      entity,
      ctx,
      { entity: 'node', type: 'person' },
      0,
    );

    expect(Object.keys(attrs)).toHaveLength(6);
    for (let i = 0; i < 6; i++) {
      const value = Number(attrs[`v${i}`]);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(4);
    }

    // One draw seeded the abandoned solve and one first-attempt draw fell to
    // each of the six greedy values: the stream moves the same distance
    // whether the search succeeded, failed, or ran out of budget.
    expect(spy).toHaveBeenCalledTimes(7);
    spy.mockRestore();
  });
});
