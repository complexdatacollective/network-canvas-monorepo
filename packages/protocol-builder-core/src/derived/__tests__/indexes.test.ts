import { describe, expect, it } from 'vitest';

import type { CurrentProtocol } from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import developmentProtocol from '@codaco/protocols/development';
import allInterfacesProtocol from '@codaco/protocols/e2e/all-interfaces/protocol.json';
import sampleProtocol from '@codaco/protocols/sample';

import {
  assetIndexOf,
  buildSearch,
  edgeIndexOf,
  entityTypeUsageHitsByIdOf,
  nodeIndexOf,
  variableIndexOf,
  variableUsageHitsOf,
} from '../indexes.ts';
import indexesProtocol from './indexesProtocol.json' with { type: 'json' };

// The fixtures have only the parts of a protocol that the indexes read.
const asProtocol = (parts: object) => parts as CurrentProtocol;

const testProtocol = asProtocol(indexesProtocol);
const DEVELOPMENT = asProtocol(developmentProtocol);
const ALL_INTERFACES = asProtocol(allInterfacesProtocol);
const SAMPLE = asProtocol(sampleProtocol);

// Every validation rule that references another variable by id. A variable
// targeted only by one of these must still count as "in use".
const CROSS_VARIABLE_VALIDATIONS = [
  'sameAs',
  'differentFrom',
  'greaterThanVariable',
  'lessThanVariable',
  'greaterThanOrEqualToVariable',
  'lessThanOrEqualToVariable',
] as const;

/**
 * Every dotted path under `stages` whose value is a string equal to some
 * codebook variable id — derived from the protocol JSON alone, with no
 * knowledge of which fields the schema tags. This is deliberately independent
 * of the thing it is used to test. Variable ids are UUIDs, so a string that
 * names something else, such as a GeoJSON feature property, cannot equal one.
 */
const enumerateVariableIdOccurrences = (
  protocol: CurrentProtocol,
): string[] => {
  const ids = new Set<string>();
  for (const entity of ['node', 'edge'] as const) {
    for (const definition of Object.values(protocol.codebook[entity] ?? {})) {
      for (const id of Object.keys(definition.variables ?? {})) ids.add(id);
    }
  }
  for (const id of Object.keys(protocol.codebook.ego?.variables ?? {}))
    ids.add(id);

  // A column mapping's `column` is a heading of the data file, which may
  // spell a variable id; its `variable` is the reference.
  const isMappedColumnHeading = (path: (string | number)[]) =>
    path.at(-1) === 'column' && path.at(-3) === 'columnMapping';

  const found: string[] = [];
  const walk = (value: unknown, path: (string | number)[]) => {
    if (typeof value === 'string') {
      if (ids.has(value) && !isMappedColumnHeading(path)) {
        found.push(path.join('.'));
      }
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item, itemIndex) => walk(item, [...path, itemIndex]));
      return;
    }
    if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
        walk(child, [...path, key]);
      }
    }
  };
  walk(protocol.stages, ['stages']);
  return found;
};

const buildStateWithValidationRef = (
  entity: 'ego' | 'node' | 'edge',
  validationKey: string,
) => {
  const referencedVariableId = 'referenced-variable-id';
  const variables = {
    'owner-variable-id': {
      name: 'owner',
      type: 'number',
      validation: { [validationKey]: referencedVariableId },
    },
    [referencedVariableId]: { name: 'referenced', type: 'number' },
  };

  const codebook =
    entity === 'ego'
      ? { ego: { variables } }
      : { [entity]: { 'entity-type-id': { variables } } };

  const protocol = { schemaVersion: 9, name: 'test', codebook, stages: [] };

  return {
    state: asProtocol(protocol),
    referencedVariableId,
  };
};

describe('indexes', () => {
  describe('buildSearch()', () => {
    it('correctly builds the Set', () => {
      const index1: Record<string, string> = {
        foo: '1',
        bar: '2',
        bazz: '3',
        fizz: '4',
      };

      const index2: Record<string, string> = {
        foo: '3',
        bar: '4',
        bazz: '5',
        fizz: '6',
      };

      const excludeList = ['3'];

      const search = buildSearch([index1, index2], [excludeList]);

      expect(search).toEqual(new Set(['1', '2', '4', '5', '6']));
    });
  });

  describe('variableIndexOf()', () => {
    it('extracts variables into index', () => {
      const subject = variableIndexOf(testProtocol);

      expect(subject).toMatchSnapshot();
    });

    describe.each(['ego', 'node', 'edge'] as const)(
      'tracks cross-variable validation references on %s variables',
      (entity) => {
        it.each(CROSS_VARIABLE_VALIDATIONS)(
          'counts a variable referenced via validation.%s as used',
          (validationKey) => {
            const { state, referencedVariableId } = buildStateWithValidationRef(
              entity,
              validationKey,
            );

            const index = variableIndexOf(state);

            expect(Object.values(index)).toContain(referencedVariableId);
          },
        );
      },
    );

    it('counts a variable used only as a prompt sort key as used', () => {
      const sortVariableId = 'sort-only-variable-id';
      const protocol = {
        schemaVersion: 9,
        name: 'test',
        codebook: {
          node: {
            'person-type-id': withDefaultNodeLabel({
              name: 'Person',
              variables: { [sortVariableId]: { name: 'age', type: 'number' } },
            }),
          },
        },
        stages: [
          {
            id: 's1',
            type: 'OrdinalBin',
            label: 'Bin',
            subject: { entity: 'node', types: ['person-type-id'] },
            prompts: [
              {
                id: 'p1',
                variable: sortVariableId,
                binSortOrder: [{ property: sortVariableId, direction: 'asc' }],
              },
            ],
          },
        ],
      };
      const state = asProtocol(protocol);

      expect(Object.values(variableIndexOf(state))).toContain(sortVariableId);
    });

    it('includes stage prompt variable references from the shipped development protocol', () => {
      const index = variableIndexOf(DEVELOPMENT);

      // stages.10.prompts.0.variable in protocols/development/protocol.json
      expect(Object.values(index)).toContain(
        '1096204b-48fe-444c-b642-4ab211f7f57c',
      );
    });

    // `getIsUsed` reads this index's VALUES to gate deletion. Nothing reads
    // its keys any more — `variableUsageHitsOf` carries the structured paths
    // the "Used In" display needs — but one entry per reference SITE is still
    // what makes the values a complete usage set, so the key format is pinned:
    // a key in some other shape is a sign the collector changed under it.
    it('keys every entry in the dotted-array format its collector produces', () => {
      const index = variableIndexOf(DEVELOPMENT);

      const malformed = Object.keys(index).filter(
        (key) => key.includes('[') || key.includes(']'),
      );
      expect(malformed).toEqual([]);
      expect(Object.keys(index).length).toBeGreaterThan(0);
      for (const key of Object.keys(index)) {
        expect(['stages', 'codebook']).toContain(key.split('.')[0]);
      }
    });

    // The independent enumeration. Everything else in this file asks the index
    // about references the index itself chose to collect, which cannot catch a
    // reference site nobody tagged. This walks the raw protocol JSON instead
    // and asserts the index covers every place a codebook variable id actually
    // appears inside a stage — the check that fails when a new stage type, or
    // an existing one's data-source options, hold a variable id at an untagged
    // path. `NameGeneratorRoster`'s three column fields were exactly that.
    it.each([
      // Every interface type Architect ships an editor for, between them.
      ['development', DEVELOPMENT, 50],
      ['all-interfaces e2e fixture', ALL_INTERFACES, 20],
      ['sample', SAMPLE, 20],
    ])(
      'covers every codebook variable id appearing under stages of the %s protocol',
      (_label, protocol, minimumOccurrences) => {
        const index = variableIndexOf(protocol);

        const occurrences = enumerateVariableIdOccurrences(protocol);
        // A protocol whose stages named no variables would make this vacuous.
        expect(occurrences.length).toBeGreaterThan(minimumOccurrences);

        const uncovered = occurrences.filter((path) => !(path in index));
        expect(uncovered).toEqual([]);
      },
    );

    it('counts a variable referenced only by a roster search column as used', () => {
      const index = variableIndexOf(DEVELOPMENT);

      // venue.Abbreviated_Name — its ONLY appearance in the development
      // protocol is stages.18.searchOptions.matchProperties.0. Untagged, it
      // read "not in use" on the Codebook page and offered its own delete
      // button, while the roster still displayed it.
      expect(Object.values(index)).toContain(
        '1e9ce62c-44c5-484d-9c26-0d20cc7d7238',
      );
    });

    it("counts a variable that a roster's card, sort and search settings name by its id as used", () => {
      const protocol = ALL_INTERFACES;
      const [personId, person] =
        Object.entries(protocol.codebook.node ?? {}).find(
          ([, type]) => type.name === 'person',
        ) ?? [];
      const ageId = Object.entries(person?.variables ?? {}).find(
        ([, variable]) => variable.name === 'age',
      )?.[0];
      expect(personId).toBeDefined();
      expect(ageId).toBeDefined();

      // person.age is named only by the roster's card, sort and search
      // settings, which name the attribute that its column mapping stores.
      const usage = variableUsageHitsOf(protocol, ageId ?? '');
      expect(usage.map(({ path }) => path.slice(2).join('.'))).toEqual(
        expect.arrayContaining([
          'cardOptions.additionalProperties.0.variable',
          'sortOptions.sortOrder.0.property',
          'sortOptions.sortableProperties.0.variable',
          'searchOptions.matchProperties.1',
        ]),
      );
      expect(Object.values(variableIndexOf(protocol))).not.toContain('age');
    });

    it('counts a variable referenced only by prompt sort keys as used', () => {
      const index = variableIndexOf(DEVELOPMENT);

      // person.last_name — referenced only by `bucketSortOrder`/`binSortOrder`
      // properties, which is why its "Used In" cell was empty while its delete
      // button was disabled as in-use.
      expect(Object.values(index)).toContain(
        '0ff25001-a2b8-46de-82a9-53143aa00d10',
      );
    });

    it('does not index the nomination-order sort key as a variable', () => {
      const index = variableIndexOf(DEVELOPMENT);

      expect(Object.values(index)).not.toContain('*');
    });
  });

  describe('variableUsageHitsOf()', () => {
    // A schema 9 codebook record key is a UUID (`VariableIdSchema`,
    // `EntityTypeIdSchema`), so a valid protocol has no dotted ids. These
    // dotted ids show that the hits keep a segment boundary whatever the key
    // contains.
    const dottedIdProtocol = () =>
      asProtocol({
        schemaVersion: 9,
        name: 'test',
        codebook: {
          node: {
            person: withDefaultNodeLabel({
              name: 'Person',
              color: 'node-color-seq-1',
              shape: { default: 'circle' },
              variables: {
                'owner.id': {
                  name: 'owner',
                  type: 'number',
                  validation: { sameAs: 'target.id' },
                },
                'target.id': { name: 'target', type: 'number' },
              },
            }),
          },
        },
        stages: [],
      });

    it('returns the collector hits for one variable, path and subject intact', () => {
      const hits = variableUsageHitsOf(dottedIdProtocol(), 'target.id');

      expect(hits).toHaveLength(1);
      expect(hits[0]?.path).toEqual([
        'codebook',
        'node',
        'person',
        'variables',
        'owner.id',
        'validation',
        'sameAs',
      ]);
      expect(hits[0]?.subject).toEqual({ entity: 'node', type: 'person' });
    });

    // The reason this function exists. `variableIndexOf` joins that same path
    // into `codebook.node.person.variables.owner.id.validation.sameAs`, in
    // which the boundary after `owner.id` is gone: splitting on '.' recovers
    // `owner`, which names no variable.
    it('preserves a segment boundary the joined index destroys', () => {
      const state = dottedIdProtocol();
      const joinedKey = Object.keys(variableIndexOf(state))[0];

      expect(joinedKey).toBe(
        'codebook.node.person.variables.owner.id.validation.sameAs',
      );
      expect(joinedKey?.split('.')).not.toEqual(
        variableUsageHitsOf(state, 'target.id')[0]?.path,
      );
    });

    // Referential stability, not a claim about which memoisation strategy is
    // used: the Codebook asks this once per variable per render, so an
    // unmemoised `hits.filter(...)` would hand every consumer a new array each
    // time and defeat any `useSelector`/`useMemo` equality guard downstream.
    // Interleaved ids because that is the real access pattern — one row after
    // another, hit and miss mixed.
    it('hands back a stable array per variable, interleaved ids included', () => {
      const state = dottedIdProtocol();

      const target = variableUsageHitsOf(state, 'target.id');
      const owner = variableUsageHitsOf(state, 'owner.id');

      expect(variableUsageHitsOf(state, 'target.id')).toBe(target);
      expect(owner).toEqual([]);
      expect(variableUsageHitsOf(state, 'owner.id')).toBe(owner);
    });

    it('answers nothing for a variable id that collides with an object prototype key', () => {
      expect(variableUsageHitsOf(dottedIdProtocol(), 'constructor')).toEqual(
        [],
      );
      expect(variableUsageHitsOf(dottedIdProtocol(), 'toString')).toEqual([]);
    });
  });

  describe('entityTypeUsageHitsByIdOf()', () => {
    it('groups the structured type-reference hits by type id', () => {
      const protocol = {
        schemaVersion: 9,
        name: 'test',
        codebook: { edge: { 'friendship-type-id': { name: 'Friendship' } } },
        stages: [
          {
            id: 's1',
            type: 'NetworkComposer',
            label: 'Composer',
            nodes: [
              {
                id: 'composer-node-1',
                subject: { entity: 'node', type: 'person-type-id' },
                label: { en: 'Add a person' },
                quickAdd: 'name-variable-id',
              },
            ],
            edges: [
              {
                id: 'composer-edge-1',
                subject: { entity: 'edge', type: 'friendship-type-id' },
                label: { en: 'Connection' },
              },
            ],
          },
        ],
      };
      const state = asProtocol(protocol);

      expect(
        entityTypeUsageHitsByIdOf(state).get('friendship-type-id'),
      ).toEqual([
        {
          path: ['stages', 0, 'edges', 0, 'subject', 'type'],
          typeId: 'friendship-type-id',
          entity: 'edge',
        },
      ]);
    });
  });

  describe('assetIndexOf()', () => {
    it('extracts asset references into index', () => {
      const subject = assetIndexOf(testProtocol);

      expect(subject).toMatchSnapshot();
    });

    /**
     * Every place a protocol may name an asset, each on the stage type whose
     * SCHEMA declares that field. The index is derived from the schema's own
     * `assetReference` tags now, so this doubles as the coverage check the
     * hand-kept path list it replaced could never have: a site missing its tag
     * reports its asset as unused, and the Resource Library offers an unused
     * resource for deletion.
     */
    it.each([
      [
        'a roster data source',
        {
          id: 's1',
          type: 'NameGeneratorRoster',
          allAddedNotice: {
            en: 'There is nothing left to add from this list.',
          },
          label: 'Roster',
          subject: { entity: 'node', types: ['person'] },
          dataSource: 'asset-under-test',
        },
      ],
      [
        'a name generator panel data source',
        {
          id: 's1',
          type: 'NameGenerator',
          label: 'Generator',
          subject: { entity: 'node', types: ['person'] },
          panels: [
            { id: 'p1', title: 'Roster', dataSource: 'asset-under-test' },
          ],
        },
      ],
      [
        'a sociogram background image',
        {
          id: 's1',
          type: 'Sociogram',
          label: 'Sociogram',
          subject: { entity: 'node', types: ['person'] },
          background: { image: 'asset-under-test' },
        },
      ],
      [
        "the Geospatial map's token",
        {
          id: 's1',
          type: 'Geospatial',
          outsideAreasLabel: { en: 'Outside Selectable Areas' },
          label: 'Map',
          subject: { entity: 'node', types: ['person'] },
          mapOptions: { tokenAssetId: 'asset-under-test' },
        },
      ],
      [
        "the Geospatial map's data source",
        {
          id: 's1',
          type: 'Geospatial',
          outsideAreasLabel: { en: 'Outside Selectable Areas' },
          label: 'Map',
          subject: { entity: 'node', types: ['person'] },
          mapOptions: { dataSourceAssetId: 'asset-under-test' },
        },
      ],
      [
        'an Information asset item',
        {
          id: 's1',
          type: 'Information',
          label: 'Info',
          content: {
            en: '# Welcome\n\n![A map](asset:asset-under-test)',
          },
        },
      ],
    ])('counts %s as used', (_label: string, stage: object) => {
      const state = asProtocol({
        schemaVersion: 9,
        name: 'test',
        codebook: { node: {} },
        stages: [stage],
      });

      expect(Object.values(assetIndexOf(state))).toContain('asset-under-test');
    });

    /**
     * `'existing'` sits in a panel's `dataSource` without being an asset id —
     * it names the interview network. Indexing it would put a resource that
     * cannot exist in the "in use" set.
     */
    it("does not index a panel's 'existing' data source as an asset", () => {
      const state = asProtocol({
        schemaVersion: 9,
        name: 'test',
        codebook: { node: {} },
        stages: [
          {
            id: 's1',
            type: 'NameGenerator',
            label: 'Generator',
            subject: { entity: 'node', types: ['person'] },
            panels: [
              { id: 'p1', title: 'Already added', dataSource: 'existing' },
            ],
          },
        ],
      });

      expect(Object.values(assetIndexOf(state))).not.toContain('existing');
    });

    // #1393's acceptance criterion "Resource usage remains correct through
    // Save/Cancel/Undo" needed no code change: a file that stops being shown
    // stops being referenced, so the asset is honestly reported as unused
    // rather than deleted or still counted. Pinned here so the filed
    // description cannot silently become true: an asset's id written in the
    // text of an Information stage without being shown as a block (a code
    // span, or a link) would leave a researcher believing an orphaned
    // resource is still in use.
    it('does not count an asset an Information text only names', () => {
      const assetId = 'converted-asset-id';
      const state = asProtocol({
        schemaVersion: 9,
        name: 'test',
        codebook: { node: {} },
        stages: [
          {
            id: 's1',
            type: 'Information',
            label: 'Info',
            content: { en: `Not shown: \`![x](asset:${assetId})\`` },
          },
        ],
      });

      expect(Object.values(assetIndexOf(state))).not.toContain(assetId);
    });
  });

  describe('nodeIndexOf()', () => {
    it('extracts subject references into type index', () => {
      const subject = nodeIndexOf(testProtocol);

      expect(subject).toMatchSnapshot();
    });
  });

  describe('edgeIndexOf()', () => {
    it('extracts subject references into type index', () => {
      const subject = edgeIndexOf(testProtocol);

      expect(subject).toMatchSnapshot();
    });

    it('detects edge types used by a NetworkComposer stage (edges[].subject)', () => {
      const protocol = {
        schemaVersion: 9,
        name: 'test',
        codebook: { edge: { 'friendship-type-id': { name: 'Friendship' } } },
        stages: [
          {
            id: 's1',
            type: 'NetworkComposer',
            label: 'Composer',
            nodes: [
              {
                id: 'composer-node-1',
                subject: { entity: 'node', type: 'person-type-id' },
                label: { en: 'Add a person' },
                quickAdd: 'name-variable-id',
              },
            ],
            edges: [
              {
                id: 'composer-edge-1',
                subject: { entity: 'edge', type: 'friendship-type-id' },
                label: { en: 'Connection' },
              },
            ],
          },
        ],
      };
      const state = asProtocol(protocol);

      expect(Object.values(edgeIndexOf(state))).toContain('friendship-type-id');
    });
  });
});
