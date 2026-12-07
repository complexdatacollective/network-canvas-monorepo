import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  type Variables,
} from '@codaco/protocol-validation';
import type { VariableValue } from '@codaco/shared-consts';

import { ENGLISH_FORMS } from '../../../__tests__/englishForms.ts';
import { testId } from '../../../__tests__/testId.ts';
import { ValueGenerator } from '../../../ValueGenerator.ts';
import { resolveGenerationConfig } from '../../config.ts';
import type { GenerationContext } from '../../context.ts';
import { buildEntityConstraints } from '../buildConstraints.ts';
import { resolveGenerationOrder } from '../dependencyOrder.ts';
import { generateEntityAttributes } from '../generateEntityAttributes.ts';
import {
  differentFromGroups,
  groupComparatorEdges,
  intersectGroupConstraints,
  propagateComparatorBounds,
} from '../groupConstraints.ts';
import { solvableComponents, solveComponent } from '../solver.ts';
import type { EntityConstraints } from '../types.ts';
import { UniqueRegistry, valueKey } from '../uniqueRegistry.ts';
import { valueSpaceSize } from '../valueSpace.ts';

const TODAY = '2026-07-27';
const ref = asEntityAttributeReference;

/** The same pipeline feasibility and generation run before consulting the solver. */
function analysed(entity: EntityConstraints) {
  const { order, membersOf, groupOf } = resolveGenerationOrder(entity);
  const { groups: propagated } = propagateComparatorBounds(
    intersectGroupConstraints(entity, membersOf),
    order,
    groupComparatorEdges(entity, groupOf),
  );
  return {
    propagated,
    components: solvableComponents(
      propagated,
      order,
      groupComparatorEdges(entity, groupOf),
      differentFromGroups(entity, groupOf),
    ),
  };
}

function componentsOf(entity: EntityConstraints) {
  return analysed(entity).components;
}

function build(variables: Variables): EntityConstraints {
  return buildEntityConstraints(variables, TODAY);
}

/** A generation context whose whole random stream comes from one seed. */
function contextSeeded(seed: number): GenerationContext {
  return {
    codebook: {},
    valueGen: new ValueGenerator(seed, TODAY),
    config: resolveGenerationConfig({ today: TODAY }),
    usedRosterUids: new Set(),
    externalData: undefined,
    respectSkipLogicAndFiltering: false,
    formLanguage: ENGLISH_FORMS.formLanguage,
    formLocalization: ENGLISH_FORMS.localization,
    uniqueRegistry: new UniqueRegistry(),
    entityConstraints: { ego: new Map(), node: new Map(), edge: new Map() },
    edgeVariablesAskedWhenShown: new Map(),
  };
}

function attributesFor(
  entity: EntityConstraints,
  seed: number,
): Record<string, VariableValue> {
  return generateEntityAttributes(
    entity,
    contextSeeded(seed),
    { entity: 'node', type: 'person' },
    0,
  );
}

describe('solvableComponents', () => {
  it('collects each connected set of constrained groups into one component', () => {
    const entity = build({
      a: {
        name: 'A',
        type: 'number',
        validation: { minValue: 0, maxValue: 3 },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: { minValue: 0, maxValue: 3, greaterThanVariable: ref('a') },
      },
      c: { name: 'C', type: 'boolean' },
      d: {
        name: 'D',
        type: 'boolean',
        validation: { differentFrom: ref('c') },
      },
      lone: {
        name: 'Lone',
        type: 'number',
        validation: { minValue: 0, maxValue: 1 },
      },
    });

    const components = componentsOf(entity);

    expect(components).toHaveLength(2);
    expect(components.map((component) => component.groups.toSorted())).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });

  it('enumerates integer, boolean, ordinal, scalar and datetime domains', () => {
    const entity = build({
      n: {
        name: 'N',
        type: 'number',
        validation: { minValue: 3, maxValue: 5, differentFrom: ref('m') },
      },
      m: {
        name: 'M',
        type: 'number',
        validation: { minValue: 4, maxValue: 4 },
      },
      flag: {
        name: 'Flag',
        type: 'boolean',
        component: 'Boolean',
        options: [
          {
            label: { 'en-US': 'Yes' },
            value: true,
          },
        ],
        validation: { differentFrom: ref('other') },
      },
      other: { name: 'Other', type: 'boolean' },
      band: {
        name: 'Band',
        type: 'ordinal',
        options: [
          {
            id: testId('solver/option-2'),
            label: { 'en-US': 'Low' },
            value: 1,
          },
          {
            id: testId('solver/option-3'),
            label: { 'en-US': 'High' },
            value: 2,
          },
        ],
        validation: { differentFrom: ref('twin') },
      },
      twin: {
        name: 'Twin',
        type: 'ordinal',
        options: [
          {
            id: testId('solver/option-4'),
            label: { 'en-US': 'Low' },
            value: 1,
          },
          {
            id: testId('solver/option-5'),
            label: { 'en-US': 'High' },
            value: 2,
          },
        ],
      },
      s: {
        name: 'S',
        type: 'scalar',
        component: 'VisualAnalogScale',
        validation: { lessThanVariable: ref('cap') },
      },
      cap: {
        name: 'Cap',
        type: 'number',
        validation: { minValue: 1, maxValue: 1 },
      },
      when: {
        name: 'When',
        type: 'datetime',
        component: 'DatePicker',
        parameters: { type: 'full', min: '2020-01-01', max: '2020-01-03' },
        validation: { differentFrom: ref('later') },
      },
      later: {
        name: 'Later',
        type: 'datetime',
        component: 'DatePicker',
        parameters: { type: 'full', min: '2020-01-01', max: '2020-01-03' },
      },
    });

    const components = componentsOf(entity);
    const domainOf = (group: string): VariableValue[] | undefined => {
      const component = components.find((candidate) =>
        candidate.groups.includes(group),
      );
      return component?.tractable?.domains.get(group);
    };

    expect(domainOf('n')).toEqual([3, 4, 5]);
    expect(domainOf('m')).toEqual([4]);
    expect(domainOf('flag')).toEqual([true]);
    expect(domainOf('other')).toEqual([false, true]);
    expect(domainOf('band')).toEqual([1, 2]);
    // The scalar is capped below 1 by the comparator, so its propagated grid
    // runs 0.00-0.99.
    expect(domainOf('s')).toHaveLength(100);
    expect(domainOf('s')?.[0]).toBe(0);
    expect(domainOf('s')?.[99]).toBe(0.99);
    expect(domainOf('when')).toEqual([
      '2020-01-01',
      '2020-01-02',
      '2020-01-03',
    ]);
  });

  it('enumerates a number range holding no integer on the grid its draw walks', () => {
    // [10.5, 10.7] holds no whole value, so the draw rounds to two decimal
    // places inside it — the same 21 values a scalar of that width would be
    // drawn from, and the ones `valueSpaceSize` counts.
    const bounds = { minValue: 10.5, maxValue: 10.7 };
    const entity = build({
      frac: {
        name: 'Frac',
        type: 'number',
        validation: { ...bounds, differentFrom: ref('twin') },
      },
      twin: {
        name: 'Twin',
        type: 'number',
        validation: bounds,
      },
    });

    const [component] = componentsOf(entity);
    const domain = component?.tractable?.domains.get('frac');

    expect(domain).toHaveLength(21);
    expect(domain?.[0]).toBe(10.5);
    expect(domain?.[1]).toBe(10.51);
    expect(domain?.[20]).toBe(10.7);
  });

  it('enumerates a range at the decimal places of its bounds', () => {
    // [0.001, 0.009] holds neither a whole value nor a two-decimal one, and
    // is drawn in thousandths, as its bounds are written: every thousandth
    // in it is in the domain, not its two ends alone.
    const bounds = { minValue: 0.001, maxValue: 0.009 };
    const entity = build({
      tiny: {
        name: 'Tiny',
        type: 'number',
        validation: { ...bounds, differentFrom: ref('twin') },
      },
      twin: {
        name: 'Twin',
        type: 'number',
        validation: bounds,
      },
    });

    const [component] = componentsOf(entity);

    expect(component?.tractable?.domains.get('tiny')).toEqual([
      0.001, 0.002, 0.003, 0.004, 0.005, 0.006, 0.007, 0.008, 0.009,
    ]);
  });

  it('enumerates each end of a mixed integer and fractional component by its own draw', () => {
    // The draw gives whole values first wherever a variable with whole bounds
    // has one, so the domain searched first for the whole end is its whole
    // values (it reaches the decimals only when the search finds no answer in
    // them), while the fractional end takes the grid: one component, two
    // different sets of values.
    const entity = build({
      frac: {
        name: 'Frac',
        type: 'number',
        validation: { minValue: 0.1, maxValue: 0.9 },
      },
      whole: {
        name: 'Whole',
        type: 'number',
        validation: {
          minValue: 1,
          maxValue: 3,
          greaterThanVariable: ref('frac'),
        },
      },
    });

    const [component] = componentsOf(entity);

    expect(component?.tractable?.domains.get('whole')).toEqual([1, 2, 3]);
    const fractional = component?.tractable?.domains.get('frac');
    expect(fractional).toHaveLength(81);
    expect(fractional?.[0]).toBe(0.1);
    expect(fractional?.at(-1)).toBe(0.9);
    for (const value of fractional ?? []) {
      expect(Number.isInteger(value)).toBe(false);
    }
  });

  it('enumerates categorical subsets within the selection bounds', () => {
    const options = [
      { id: testId('solver/option-6'), label: { 'en-US': 'X' }, value: 'x' },
      { id: testId('solver/option-7'), label: { 'en-US': 'Y' }, value: 'y' },
      { id: testId('solver/option-8'), label: { 'en-US': 'Z' }, value: 'z' },
    ];
    const entity = build({
      tags: {
        name: 'Tags',
        type: 'categorical',
        options,
        validation: {
          minSelected: 2,
          maxSelected: 2,
          differentFrom: ref('twin'),
        },
      },
      twin: {
        name: 'Twin',
        type: 'categorical',
        options,
        validation: { minSelected: 2, maxSelected: 2 },
      },
    });

    const [component] = componentsOf(entity);
    const domain = component?.tractable?.domains.get('tags');

    expect(domain?.map((value) => valueKey(value)).toSorted()).toEqual([
      valueKey(['x', 'y']),
      valueKey(['x', 'z']),
      valueKey(['y', 'z']),
    ]);
  });

  it('leaves a component intractable when a domain cannot be enumerated', () => {
    const unboundedNumber = build({
      a: {
        name: 'A',
        type: 'number',
        validation: { differentFrom: ref('b') },
      },
      b: { name: 'B', type: 'number' },
    });
    const text = build({
      a: {
        name: 'A',
        type: 'text',
        validation: { differentFrom: ref('b') },
      },
      b: { name: 'B', type: 'text' },
    });

    for (const entity of [unboundedNumber, text]) {
      const [component] = componentsOf(entity);
      expect(component?.groups.toSorted()).toEqual(['a', 'b']);
      expect(component?.tractable).toBeUndefined();
    }
  });

  it('leaves a component intractable when the domain product exceeds the cap', () => {
    const entity = build({
      a: {
        name: 'A',
        type: 'number',
        validation: { minValue: 0, maxValue: 999, differentFrom: ref('b') },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: { minValue: 0, maxValue: 999 },
      },
    });

    const [component] = componentsOf(entity);

    expect(component?.groups.toSorted()).toEqual(['a', 'b']);
    expect(component?.tractable).toBeUndefined();
  });

  it('leaves a component intractable beyond the variable-count cap', () => {
    const variables: Variables = {};
    for (let i = 0; i < 9; i++) {
      variables[`v${i}`] = {
        name: `V${i}`,
        type: 'number',
        validation: {
          minValue: 0,
          maxValue: 1,
          ...(i > 0 ? { differentFrom: ref(`v${i - 1}`) } : {}),
        },
      };
    }

    const [component] = componentsOf(build(variables));

    expect(component?.groups).toHaveLength(9);
    expect(component?.tractable).toBeUndefined();
  });

  it('mirrors the draw default of at most two selections in a categorical domain', () => {
    // A non-unique categorical without maxSelected draws one or two options;
    // a solved value must come from the same sizes, or adding a rule would
    // change what the data looks like.
    const options = Array.from({ length: 4 }, (_v, i) => ({
      id: testId(`option-${i}`),
      label: { 'en-US': `O${i}` },
      value: i,
    }));
    const entity = build({
      tags: {
        name: 'Tags',
        type: 'categorical',
        options,
        validation: { differentFrom: ref('twin') },
      },
      twin: {
        name: 'Twin',
        type: 'categorical',
        options,
      },
    });

    const [component] = componentsOf(entity);
    const domain = component?.tractable?.domains.get('tags');

    expect(domain).toHaveLength(10);
    for (const value of domain ?? []) {
      expect(Array.isArray(value) && value.length).toBeLessThanOrEqual(2);
    }
  });

  it('widens a unique categorical domain to every selection size', () => {
    const options = Array.from({ length: 4 }, (_v, i) => ({
      id: testId(`option-${i}`),
      label: { 'en-US': `O${i}` },
      value: i,
    }));
    const entity = build({
      tags: {
        name: 'Tags',
        type: 'categorical',
        options,
        validation: { unique: true, differentFrom: ref('twin') },
      },
      twin: {
        name: 'Twin',
        type: 'categorical',
        options,
      },
    });

    const [component] = componentsOf(entity);

    expect(component?.tractable?.domains.get('tags')).toHaveLength(15);
  });

  it('keeps a minSelected above the default cap as the one selection size', () => {
    // The draw clamps its selection count up to minSelected even when that
    // sits above the default ceiling of two, so the domain holds exactly the
    // size-three subsets.
    const options = Array.from({ length: 4 }, (_v, i) => ({
      id: testId(`option-${i}`),
      label: { 'en-US': `O${i}` },
      value: i,
    }));
    const entity = build({
      tags: {
        name: 'Tags',
        type: 'categorical',
        options,
        validation: { minSelected: 3, differentFrom: ref('twin') },
      },
      twin: {
        name: 'Twin',
        type: 'categorical',
        options,
      },
    });

    const [component] = componentsOf(entity);
    const domain = component?.tractable?.domains.get('tags');

    expect(domain).toHaveLength(4);
    for (const value of domain ?? []) {
      expect(Array.isArray(value) && value.length).toBe(3);
    }
  });

  it('drops duplicate option values before enumerating selections', () => {
    // An imported protocol may list one value under two labels; the draw
    // deduplicates every selection, so the domain must never hold a multiset
    // like ['x','x'] that no participant control can produce.
    const options = [
      {
        id: testId('solver/option-9'),
        label: { 'en-US': 'First X' },
        value: 'x',
      },
      {
        id: testId('solver/option-10'),
        label: { 'en-US': 'Second X' },
        value: 'x',
      },
      { id: testId('solver/option-11'), label: { 'en-US': 'Y' }, value: 'y' },
    ];
    const entity = build({
      tags: {
        name: 'Tags',
        type: 'categorical',
        options,
        validation: { differentFrom: ref('twin') },
      },
      twin: {
        name: 'Twin',
        type: 'categorical',
        options,
      },
    });

    const [component] = componentsOf(entity);
    const domain = component?.tractable?.domains.get('tags');

    expect(domain?.map((value) => valueKey(value)).toSorted()).toEqual(
      [valueKey(['x']), valueKey(['x', 'y']), valueKey(['y'])].toSorted(),
    );
  });

  it('declines a categorical whose materialised elements overflow the budget', () => {
    // C(20,8) = 125,970 subsets sits below the product cap, but each subset
    // holds eight values — roughly a million elements built for every
    // generated entity. Work is proportional to elements, not subsets, so
    // the budget must count them.
    const options = Array.from({ length: 20 }, (_v, i) => ({
      id: testId(`option-${i}`),
      label: { 'en-US': `O${i}` },
      value: i,
    }));
    const entity = build({
      wide: {
        name: 'Wide',
        type: 'categorical',
        options,
        validation: {
          minSelected: 8,
          maxSelected: 8,
          differentFrom: ref('narrow'),
        },
      },
      narrow: {
        name: 'Narrow',
        type: 'categorical',
        options: [
          {
            id: testId('solver/option-12'),
            label: { 'en-US': 'A' },
            value: 'a',
          },
          {
            id: testId('solver/option-13'),
            label: { 'en-US': 'B' },
            value: 'b',
          },
        ],
        validation: { minSelected: 2, maxSelected: 2 },
      },
    });

    const [component] = componentsOf(entity);

    expect(component?.groups.toSorted()).toEqual(['narrow', 'wide']);
    expect(component?.tractable).toBeUndefined();
  });

  it('declines a categorical whose combination space overflows the budget', () => {
    const options = Array.from({ length: 24 }, (_v, i) => ({
      id: testId(`option-${i}`),
      label: { 'en-US': `O${i}` },
      value: i,
    }));
    const entity = build({
      tags: {
        name: 'Tags',
        type: 'categorical',
        options,
        validation: { maxSelected: 12, differentFrom: ref('twin') },
      },
      twin: {
        name: 'Twin',
        type: 'categorical',
        options,
        validation: { maxSelected: 2 },
      },
    });

    const [component] = componentsOf(entity);

    expect(component?.groups.toSorted()).toEqual(['tags', 'twin']);
    expect(component?.tractable).toBeUndefined();
  });

  it('agrees with valueSpaceSize about the size of every enumerated domain', () => {
    // The unique-feasibility check counts a variable's space with
    // valueSpaceSize; the solver enumerates it. If the two drift apart, a
    // unique variable could pass the count and then run out of solved values,
    // or be refused values the solver could in fact reach.
    const options = Array.from({ length: 4 }, (_v, i) => ({
      id: testId(`option-${i}`),
      label: { 'en-US': `O${i}` },
      value: i,
    }));
    const window = {
      type: 'datetime',
      component: 'DatePicker',
      parameters: { type: 'full', min: '2024-03-01', max: '2024-03-05' },
    } as const;
    const entity = build({
      // Numbers with whole bounds, whose whole values are searched first and
      // which can be drawn on every hundredth between their bounds.
      a: {
        name: 'A',
        type: 'number',
        validation: { minValue: 2, maxValue: 3 },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: {
          minValue: 0,
          maxValue: 4,
          greaterThanVariable: ref('a'),
        },
      },
      s1: {
        name: 'S1',
        type: 'scalar',
        component: 'VisualAnalogScale',
        validation: { lessThanVariable: ref('s2') },
      },
      s2: {
        name: 'S2',
        type: 'scalar',
        component: 'VisualAnalogScale',
      },
      // Numbers whose ranges hold no whole value, which the draw takes on the
      // decimal grid instead. Both shapes of that grid are here: one holding
      // grid points, and one whose bounds have more decimal places than the
      // grid is drawn at, so that it holds none and is drawn as its two
      // clamped ends alone.
      fracLow: {
        name: 'Frac Low',
        type: 'number',
        validation: {
          minValue: 0.1,
          maxValue: 0.9,
          lessThanVariable: ref('fracHigh'),
        },
      },
      fracHigh: {
        name: 'Frac High',
        type: 'number',
        validation: { minValue: 0.1, maxValue: 0.9 },
      },
      narrowHi: {
        name: 'Narrow Hi',
        type: 'number',
        validation: {
          minValue: 0.00000000001,
          maxValue: 0.00000000009,
          differentFrom: ref('narrowLo'),
        },
      },
      narrowLo: {
        name: 'Narrow Lo',
        type: 'number',
        validation: { minValue: 0.00000000001, maxValue: 0.00000000009 },
      },
      w: { name: 'W', ...window },
      x: {
        name: 'X',
        ...window,
        validation: { greaterThanVariable: ref('w') },
      },
      band: {
        name: 'Band',
        type: 'ordinal',
        options,
        validation: { differentFrom: ref('flag') },
      },
      // One value under two labels, which the schema permits and an imported
      // protocol can carry. The draw only ever reaches the single value they
      // collapse to, so counting entries here would put the solver's domain
      // above valueSpaceSize — the drift this test exists to catch, and which
      // a fixture of distinct values cannot expose.
      repeated: {
        name: 'Repeated',
        type: 'ordinal',
        options: [
          {
            id: testId('solver/option-14'),
            label: { 'en-US': 'One' },
            value: 1,
          },
          {
            id: testId('solver/option-15'),
            label: { 'en-US': 'Uno' },
            value: 1,
          },
        ],
        validation: { differentFrom: ref('band') },
      },
      flag: { name: 'Flag', type: 'boolean' },
      tags: {
        name: 'Tags',
        type: 'categorical',
        options,
        validation: { unique: true, differentFrom: ref('twin') },
      },
      twin: {
        name: 'Twin',
        type: 'categorical',
        options,
      },
    });

    const { propagated, components } = analysed(entity);
    const checked: string[] = [];
    for (const component of components) {
      const tractable = component.tractable;
      expect(tractable).toBeDefined();
      for (const group of component.groups) {
        const variable = propagated.get(group);
        expect(variable).toBeDefined();
        if (variable === undefined) continue;
        // Every value the draw can reach is searched, if not at first.
        const every = tractable?.partial
          ? tractable.completeDomains
          : tractable?.domains;
        expect(every?.get(group)?.length).toBe(
          valueSpaceSize(variable, Number.MAX_SAFE_INTEGER),
        );
        checked.push(group);
      }
    }

    expect(checked.toSorted()).toEqual([
      'a',
      'b',
      'band',
      'flag',
      'fracHigh',
      'fracLow',
      'narrowHi',
      'narrowLo',
      'repeated',
      's1',
      's2',
      'tags',
      'twin',
      'w',
      'x',
    ]);
  });

  it('declines a comparator between dates at different resolutions', () => {
    // The greedy fold skips such an edge; a complete search cannot claim to
    // decide a rule the draw does not enforce.
    const entity = build({
      start: {
        name: 'Start',
        type: 'datetime',
        component: 'DatePicker',
        parameters: { type: 'full', min: '2026-01-01', max: '2026-01-20' },
      },
      end: {
        name: 'End',
        type: 'datetime',
        component: 'DatePicker',
        parameters: { type: 'month', min: '2026-01', max: '2026-06' },
        validation: { greaterThanVariable: ref('start') },
      },
    });

    const [component] = componentsOf(entity);

    expect(component?.groups.toSorted()).toEqual(['end', 'start']);
    expect(component?.tractable).toBeUndefined();
  });

  it('narrows a held-equal group domain to the options every member offers', () => {
    const entity = build({
      a: {
        name: 'A',
        type: 'ordinal',
        options: [
          {
            id: testId('solver/option-16'),
            label: { 'en-US': 'One' },
            value: 1,
          },
          {
            id: testId('solver/option-17'),
            label: { 'en-US': 'Two' },
            value: 2,
          },
          {
            id: testId('solver/option-18'),
            label: { 'en-US': 'Three' },
            value: 3,
          },
        ],
      },
      b: {
        name: 'B',
        type: 'ordinal',
        options: [
          {
            id: testId('solver/option-19'),
            label: { 'en-US': 'Two' },
            value: 2,
          },
          {
            id: testId('solver/option-20'),
            label: { 'en-US': 'Three' },
            value: 3,
          },
          {
            id: testId('solver/option-21'),
            label: { 'en-US': 'Four' },
            value: 4,
          },
        ],
        validation: { sameAs: ref('a') },
      },
      c: {
        name: 'C',
        type: 'ordinal',
        options: [
          {
            id: testId('solver/option-22'),
            label: { 'en-US': 'Two' },
            value: 2,
          },
          {
            id: testId('solver/option-23'),
            label: { 'en-US': 'Three' },
            value: 3,
          },
        ],
        validation: { differentFrom: ref('a') },
      },
    });

    const [component] = componentsOf(entity);
    const groupId = component?.groups.find((group) => group !== 'c');

    expect(component?.tractable?.domains.get(groupId ?? '')).toEqual([2, 3]);
  });

  it('leaves a component intractable across an incomparable comparator', () => {
    // A number ordered against a date cannot be stepped or compared; the
    // greedy path ignores the rule, so the solver must not claim to decide it.
    const entity = build({
      n: {
        name: 'N',
        type: 'number',
        validation: {
          minValue: 0,
          maxValue: 3,
          greaterThanVariable: ref('when'),
        },
      },
      when: {
        name: 'When',
        type: 'datetime',
        component: 'DatePicker',
        parameters: { type: 'full', min: '2020-01-01', max: '2020-01-03' },
      },
    });

    const [component] = componentsOf(entity);

    expect(component?.groups.toSorted()).toEqual(['n', 'when']);
    expect(component?.tractable).toBeUndefined();
  });
});

describe('solveComponent', () => {
  it('finds a witness for the regression shape greedy drawing painted into a corner', () => {
    // A: [3,4] differentFrom B; B: [3,4]; D: [2,4], D <= A, D >= B.
    // B=3, A=4, D∈[3,4] satisfies everything.
    const entity = build({
      a: {
        name: 'A',
        type: 'number',
        validation: { minValue: 3, maxValue: 4, differentFrom: ref('b') },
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
          lessThanOrEqualToVariable: ref('a'),
          greaterThanOrEqualToVariable: ref('b'),
        },
      },
    });

    const [component] = componentsOf(entity);
    expect(component?.tractable).toBeDefined();

    const verdict = solveComponent(component!.tractable!, {});
    expect(verdict.kind).toBe('sat');
    if (verdict.kind !== 'sat') return;

    const a = Number(verdict.assignment.get('a'));
    const b = Number(verdict.assignment.get('b'));
    const d = Number(verdict.assignment.get('d'));
    expect(a).not.toBe(b);
    expect(d).toBeLessThanOrEqual(a);
    expect(d).toBeGreaterThanOrEqual(b);
  });

  it('proves the pinned differentFrom shape unsatisfiable', () => {
    // a: [3,4] differentFrom b; b: [4,5] <= a. Propagation pins both to 4,
    // and 4 cannot differ from 4.
    const entity = build({
      a: {
        name: 'A',
        type: 'number',
        validation: { minValue: 3, maxValue: 4, differentFrom: ref('b') },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: {
          minValue: 4,
          maxValue: 5,
          lessThanOrEqualToVariable: ref('a'),
        },
      },
    });

    const [component] = componentsOf(entity);

    expect(component?.tractable).toBeDefined();
    expect(solveComponent(component!.tractable!, {}).kind).toBe('unsat');
  });

  it('proves a pigeonhole of three mutually different values over two unsatisfiable', () => {
    // Two hundredths, which are all that the draw reaches between them.
    const bounds = { minValue: 0, maxValue: 0.01 };
    const entity = build({
      a: {
        name: 'A',
        type: 'number',
        validation: { ...bounds, differentFrom: ref('b') },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: { ...bounds, differentFrom: ref('c') },
      },
      c: {
        name: 'C',
        type: 'number',
        validation: { ...bounds, differentFrom: ref('a') },
      },
    });

    const [component] = componentsOf(entity);

    expect(solveComponent(component!.tractable!, {}).kind).toBe('unsat');
  });

  // A number is answered with any value between its bounds. Here the bounds
  // that propagation writes for B (above A, below C) leave no whole number,
  // so B is searched over its hundredths from the start.
  it('answers with decimals what whole numbers cannot answer', () => {
    const entity = build({
      a: {
        name: 'A',
        type: 'number',
        validation: { minValue: 0, maxValue: 1 },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: { minValue: 0, maxValue: 1, greaterThanVariable: ref('a') },
      },
      c: {
        name: 'C',
        type: 'number',
        validation: { minValue: 1, maxValue: 1, greaterThanVariable: ref('b') },
      },
    });

    const [component] = componentsOf(entity);
    const verdict = solveComponent(component!.tractable!, {});

    expect(verdict.kind).toBe('sat');
    if (verdict.kind !== 'sat') return;
    const [a, b, c] = ['a', 'b', 'c'].map((group) =>
      Number(verdict.assignment.get(group)),
    );
    expect(a).toBeLessThan(b!);
    expect(b).toBeLessThan(c!);
    expect(Number.isInteger(b)).toBe(false);
  });

  // Whole numbers cannot give three different answers where one of them is
  // 1 and the others lie between 0 and 1, and no bound says so: the search
  // itself goes on to the hundredths, which are few enough to search.
  it('searches the decimals itself where whole numbers cannot answer', () => {
    const entity = build({
      a: {
        name: 'A',
        type: 'number',
        validation: { minValue: 0, maxValue: 1, differentFrom: ref('b') },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: { minValue: 0, maxValue: 1, differentFrom: ref('c') },
      },
      c: {
        name: 'C',
        type: 'number',
        validation: { minValue: 1, maxValue: 1, differentFrom: ref('a') },
      },
    });

    const [component] = componentsOf(entity);
    const tractable = component!.tractable!;

    expect(tractable.partial).toBe(true);
    expect([...tractable.domains.values()].flat().every(Number.isInteger)).toBe(
      true,
    );
    const verdict = solveComponent(tractable, {});
    expect(verdict.kind).toBe('sat');
    if (verdict.kind !== 'sat') return;
    const [a, b, c] = ['a', 'b', 'c'].map((group) =>
      Number(verdict.assignment.get(group)),
    );
    expect(new Set([a, b, c]).size).toBe(3);
    expect([a, b].some((value) => !Number.isInteger(value))).toBe(true);
  });

  // The values searched first leave out the decimals of a number that
  // prefers whole numbers, so their exhaustion proves nothing: where the
  // decimals are too many to search too, the verdict is unknown, which sends
  // the component to the greedy draw.
  it('proves nothing where whole numbers fail and the decimals are too many to search', () => {
    // Three answers between 0 and 1 that must all differ: two whole numbers
    // cannot answer them, and their hundredths together are more than a
    // search may hold.
    const entity = build({
      a: {
        name: 'A',
        type: 'number',
        validation: { minValue: 0, maxValue: 1, differentFrom: ref('b') },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: { minValue: 0, maxValue: 1, differentFrom: ref('c') },
      },
      c: {
        name: 'C',
        type: 'number',
        validation: { minValue: 0, maxValue: 1, differentFrom: ref('a') },
      },
    });

    const [component] = componentsOf(entity);
    const tractable = component!.tractable!;

    expect(tractable.partial).toBe(true);
    expect(tractable.completeDomains).toBeUndefined();
    expect([...tractable.domains.values()].flat().every(Number.isInteger)).toBe(
      true,
    );
    expect(solveComponent(tractable, {}).kind).toBe('unknown');
  });

  it('honours pins, a domain restriction, and a value ordering', () => {
    const entity = build({
      a: {
        name: 'A',
        type: 'number',
        validation: { minValue: 0, maxValue: 5, differentFrom: ref('b') },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: { minValue: 0, maxValue: 5 },
      },
    });
    const [component] = componentsOf(entity);
    const tractable = component!.tractable!;

    const pinned = solveComponent(tractable, {
      pins: new Map([['b', 3]]),
      orderDomain: (_group, values) => [...values],
    });
    expect(pinned.kind).toBe('sat');
    if (pinned.kind === 'sat') {
      expect(pinned.assignment.get('b')).toBe(3);
      expect(pinned.assignment.get('a')).not.toBe(3);
    }

    const restricted = solveComponent(tractable, {
      pins: new Map([['b', 3]]),
      restrict: (group, value) => group !== 'a' || value === 3 || value === 4,
    });
    expect(restricted.kind).toBe('sat');
    if (restricted.kind === 'sat')
      expect(restricted.assignment.get('a')).toBe(4);

    const ordered = solveComponent(tractable, {
      orderDomain: (_group, values) => [...values].toReversed(),
    });
    expect(ordered.kind).toBe('sat');
    if (ordered.kind === 'sat') {
      // `b` generates first; both domains run 5..0, so b takes 5 and the
      // pruned `a` takes the next value down.
      expect(ordered.assignment.get('b')).toBe(5);
      expect(ordered.assignment.get('a')).toBe(4);
    }
  });

  it('reports unsatisfiable when a pin conflicts with another pin', () => {
    const entity = build({
      a: {
        name: 'A',
        type: 'number',
        validation: { minValue: 0, maxValue: 3, differentFrom: ref('b') },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: { minValue: 0, maxValue: 3 },
      },
    });
    const [component] = componentsOf(entity);

    const verdict = solveComponent(component!.tractable!, {
      pins: new Map<string, VariableValue>([
        ['a', 2],
        ['b', 2],
      ]),
    });

    expect(verdict.kind).toBe('unsat');
  });

  it('drops constraints to excluded groups rather than enforcing them', () => {
    // Mirrors a partial regeneration where the counterpart holds no value:
    // the greedy path has nothing to resolve the rule against and ignores it.
    const entity = build({
      a: {
        name: 'A',
        type: 'number',
        validation: { minValue: 0, maxValue: 0, differentFrom: ref('b') },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: { minValue: 0, maxValue: 0 },
      },
    });
    const [component] = componentsOf(entity);

    const verdict = solveComponent(component!.tractable!, {
      exclude: new Set(['b']),
    });

    expect(verdict.kind).toBe('sat');
    if (verdict.kind === 'sat') {
      expect(verdict.assignment.get('a')).toBe(0);
      expect(verdict.assignment.has('b')).toBe(false);
    }
  });

  it('returns unknown when the search cap is exhausted', () => {
    // A ring of six mutually-different values needs at least six assignments,
    // so a three-node budget runs out before any verdict is possible.
    const variables: Variables = {};
    for (let i = 0; i < 6; i++) {
      variables[`v${i}`] = {
        name: `V${i}`,
        type: 'number',
        validation: {
          minValue: 0,
          maxValue: 4,
          differentFrom: ref(i > 0 ? `v${i - 1}` : 'v5'),
        },
      };
    }

    const [component] = componentsOf(build(variables));

    expect(component?.tractable).toBeDefined();
    expect(solveComponent(component!.tractable!, { maxNodes: 3 }).kind).toBe(
      'unknown',
    );
  });

  it('solves a mixed scalar and number chain on the scalar grid', () => {
    // m [0,0] < s (scalar) < n [1,1]: the only integer endpoints pin m=0, n=1,
    // and s must land strictly between on the 0.01 grid.
    const entity = build({
      m: {
        name: 'M',
        type: 'number',
        validation: { minValue: 0, maxValue: 0 },
      },
      s: {
        name: 'S',
        type: 'scalar',
        component: 'VisualAnalogScale',
        validation: {
          greaterThanVariable: ref('m'),
          lessThanVariable: ref('n'),
        },
      },
      n: {
        name: 'N',
        type: 'number',
        validation: { minValue: 1, maxValue: 1 },
      },
    });

    const [component] = componentsOf(entity);
    const verdict = solveComponent(component!.tractable!, {});

    expect(verdict.kind).toBe('sat');
    if (verdict.kind !== 'sat') return;
    const s = Number(verdict.assignment.get('s'));
    expect(s).toBeGreaterThan(0);
    expect(s).toBeLessThan(1);
  });

  it('solves date chains by string comparison at the shared resolution', () => {
    const window = {
      type: 'datetime',
      component: 'DatePicker',
      parameters: { type: 'full', min: '2020-01-01', max: '2020-01-03' },
    } as const;
    const entity = build({
      w: { name: 'W', ...window },
      x: {
        name: 'X',
        ...window,
        validation: { greaterThanVariable: ref('w') },
      },
      y: {
        name: 'Y',
        ...window,
        validation: { greaterThanVariable: ref('x') },
      },
    });

    const [component] = componentsOf(entity);
    const verdict = solveComponent(component!.tractable!, {});

    expect(verdict.kind).toBe('sat');
    if (verdict.kind !== 'sat') return;
    expect(verdict.assignment.get('w')).toBe('2020-01-01');
    expect(verdict.assignment.get('x')).toBe('2020-01-02');
    expect(verdict.assignment.get('y')).toBe('2020-01-03');
  });

  it('solves a fractional chain on the same grid the draw walks', () => {
    // Three numbers over [0.1, 0.2], which holds no whole value: the draw and
    // the domain are both the eleven two-decimal values inside it, and a
    // strict chain has to step three of them apart.
    const bounds = { minValue: 0.1, maxValue: 0.2 };
    const entity = build({
      lo: {
        name: 'Lo',
        type: 'number',
        validation: bounds,
      },
      mid: {
        name: 'Mid',
        type: 'number',
        validation: { ...bounds, greaterThanVariable: ref('lo') },
      },
      hi: {
        name: 'Hi',
        type: 'number',
        validation: { ...bounds, greaterThanVariable: ref('mid') },
      },
    });

    const [component] = componentsOf(entity);
    expect(component?.tractable).toBeDefined();

    const verdict = solveComponent(component!.tractable!, {});
    expect(verdict.kind).toBe('sat');
    if (verdict.kind !== 'sat') return;

    const values = ['lo', 'mid', 'hi'].map((group) =>
      Number(verdict.assignment.get(group)),
    );
    expect(values[0]).toBeLessThan(values[1]!);
    expect(values[1]).toBeLessThan(values[2]!);
    for (const value of values) {
      expect(value).toBeGreaterThanOrEqual(0.1);
      expect(value).toBeLessThanOrEqual(0.2);
      expect(Number(value.toFixed(2))).toBe(value);
    }
  });

  it('is deterministic for a fixed value ordering', () => {
    const entity = build({
      a: {
        name: 'A',
        type: 'number',
        validation: { minValue: 0, maxValue: 9, differentFrom: ref('b') },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: { minValue: 0, maxValue: 9 },
      },
    });
    const [component] = componentsOf(entity);

    const first = solveComponent(component!.tractable!, {});
    const second = solveComponent(component!.tractable!, {});

    expect(first).toEqual(second);
  });
});

/**
 * What admitting fractional number domains is worth, and what it costs.
 *
 * Every value below is one the draw itself can reach — the two branches read
 * one descriptor — so a search that exhausts these domains has covered the
 * whole space the greedy path draws from. Both halves of that are checked
 * here: a component the search settles is generated valid whatever the seed,
 * and the one it refuses is one the greedy path fails at just as consistently.
 */
describe('fractional number components in generation', () => {
  /** A: [0.1, 0.11] differentFrom B; D: [0.09, 0.11], B <= D <= A. */
  function cornerVariables(): Variables {
    const pair = { minValue: 0.1, maxValue: 0.11 };
    return {
      b: {
        name: 'B',
        type: 'number',
        validation: pair,
      },
      d: {
        name: 'D',
        type: 'number',
        validation: {
          minValue: 0.09,
          maxValue: 0.11,
          greaterThanOrEqualToVariable: ref('b'),
          lessThanOrEqualToVariable: ref('a'),
        },
      },
      a: {
        name: 'A',
        type: 'number',
        validation: { ...pair, differentFrom: ref('b') },
      },
    };
  }

  it('generates ordered values for every seed once the component is solved', () => {
    // B and A hold two values apiece, and the only assignment satisfying all
    // three rules is B at the bottom and A at the top. Drawing B first and
    // greedily leaves A nothing to differ from half the time, which is what
    // enumerating these domains is for.
    const entity = build(cornerVariables());
    const [component] = componentsOf(entity);
    expect(component?.tractable).toBeDefined();

    for (let seed = 1; seed <= 40; seed++) {
      const attributes = attributesFor(entity, seed);
      const b = Number(attributes.b);
      const d = Number(attributes.d);
      const a = Number(attributes.a);

      expect(b).toBe(0.1);
      expect(a).toBe(0.11);
      expect([0.1, 0.11]).toContain(d);
      expect(d).toBeGreaterThanOrEqual(b);
      expect(d).toBeLessThanOrEqual(a);
      expect(a).not.toBe(b);
    }
  });

  it('proves a pigeonhole over two fractional values unsatisfiable', () => {
    // [0, 0.01] is drawn in hundredths, so its two ends are all three
    // variables have; three values required to differ from each other cannot
    // fit in two. No comparator narrows anything here, so interval
    // propagation sees nothing wrong and the proof is the search's.
    const bounds = { minValue: 0, maxValue: 0.01 };
    const entity = build({
      a: {
        name: 'A',
        type: 'number',
        validation: { ...bounds, differentFrom: ref('b') },
      },
      b: {
        name: 'B',
        type: 'number',
        validation: { ...bounds, differentFrom: ref('c') },
      },
      c: {
        name: 'C',
        type: 'number',
        validation: { ...bounds, differentFrom: ref('a') },
      },
    });

    const [component] = componentsOf(entity);
    expect(component?.tractable?.domains.get('a')).toEqual([0, 0.01]);
    expect(solveComponent(component!.tractable!, {}).kind).toBe('unsat');

    // And the refusal costs nothing that was available: the greedy path runs
    // out of values on this shape for every seed, never for some of them, and
    // leaves an answer blank rather than giving two of them one value.
    for (let seed = 1; seed <= 12; seed++) {
      const values = attributesFor(entity, seed);
      expect(Object.keys(values)).toHaveLength(2);
      expect(new Set(Object.values(values)).size).toBe(2);
    }
  });
});
