import { describe, expect, it } from 'vitest';

import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import getFilter, { filteredNetwork } from '../filter';
import { operators } from '../predicate';
import { generateRuleConfig, getEntityGenerator, readsOf } from './helpers';

const generateEntity = getEntityGenerator();

const network = {
  nodes: [
    generateEntity({
      name: 'William',
      age: 19,
      favoriteColor: 'green',
      likesFish: true,
    }),
    generateEntity({
      name: 'Theodore',
      age: 18,
      favoriteColor: 'red',
      likesFish: false,
    }),
    generateEntity({
      name: 'Rufus',
      age: 51,
      favoriteColor: 'red',
      likesFish: null,
    }),
    generateEntity({ name: 'Phone Box' }, null, 'node', 'publicUtility'),
  ],
  edges: [
    generateEntity(
      { booleanVariable: true },
      { from: 1, to: 2 },
      'edge',
      'friend',
    ),
    generateEntity(
      { booleanVariable: true },
      { from: 2, to: 3 },
      'edge',
      'friend',
    ),
    generateEntity(
      { booleanVariable: false },
      { from: 1, to: 3 },
      'edge',
      'friend',
    ),
    generateEntity(
      { booleanVariable: false },
      { from: 1, to: 2 },
      'edge',
      'band',
    ),
  ],
};

const network2 = {
  nodes: [
    generateEntity(
      { name: 'Person 1', is_Person: true, is_Organization: null },
      null,
      'node',
      'person',
    ),
    generateEntity(
      { name: 'Person 2', is_Person: true, is_Organization: null },
      null,
      'node',
      'person',
    ),
    generateEntity(
      { name: 'Org 1', is_Person: null, is_Organization: true },
      null,
      'node',
      'person',
    ),
    generateEntity(
      { name: 'Org 2', is_Person: null, is_Organization: true },
      null,
      'node',
      'person',
    ),
  ],
  edges: [
    generateEntity({}, { from: 5, to: 6 }, 'edge', 'friend'),
    generateEntity({}, { from: 6, to: 7 }, 'edge', 'helps'),
    // generateEntity({}, { from: 7, to: 8 }, 'edge', 'helps'),
  ],
};

describe('filter', () => {
  // A side panel's filter can test the participant, who is there while the
  // panel is shown. A rule about the participant keeps or drops the whole
  // network.
  describe('rules about the participant', () => {
    const withEgo = (age) => ({
      ...network,
      ego: {
        [entityPrimaryKeyProperty]: 'ego',
        [entityAttributesProperty]: { age },
      },
    });
    const egoOlderThan = (value) =>
      generateRuleConfig('ego', {
        operator: operators.GREATER_THAN,
        attribute: 'age',
        value,
      });
    const young = generateRuleConfig('node', {
      type: 'person',
      operator: operators.LESS_THAN,
      attribute: 'age',
      value: 20,
    });
    const run = (rules, join, age) =>
      getFilter({ rules, join }, readsOf(withEgo(age)))(withEgo(age)).nodes
        .length;

    it('keeps the whole network under OR when the participant matches, and nothing when no rule matches', () => {
      expect(run([egoOlderThan(10)], 'OR', 50)).toEqual(4);
      expect(run([egoOlderThan(100)], 'OR', 50)).toEqual(0);
    });

    it('keeps what the other rules keep under OR when the participant does not match', () => {
      expect(run([egoOlderThan(10), young], 'OR', 50)).toEqual(4);
      expect(run([egoOlderThan(100), young], 'OR', 50)).toEqual(2);
    });

    it('keeps the whole network under AND only when the participant matches', () => {
      expect(run([egoOlderThan(10)], 'AND', 50)).toEqual(4);
      expect(run([egoOlderThan(100)], 'AND', 50)).toEqual(0);
    });

    it('applies the other rules under AND only when the participant matches', () => {
      expect(run([egoOlderThan(10), young], 'AND', 50)).toEqual(2);
      expect(run([egoOlderThan(100), young], 'AND', 50)).toEqual(0);
    });
  });

  describe('single rule', () => {
    it('nodes match the rule', () => {
      const filterConfig = {
        rules: [
          generateRuleConfig('node', {
            type: 'person',
            operator: operators.LESS_THAN,
            attribute: 'age',
            value: 20,
          }),
        ],
        join: 'OR',
      };

      const filter = getFilter(filterConfig, readsOf(network));
      const result = filter(network);
      expect(result.nodes.length).toEqual(2);
    });
  });

  describe('Boolean edge cases', () => {
    it('"exactly" operator excludes null values', () => {
      const filterConfig = {
        rules: [
          generateRuleConfig('node', {
            type: 'person',
            operator: operators.EXACTLY,
            attribute: 'likesFish',
            value: false,
          }),
        ],
        join: 'OR',
      };

      const filter = getFilter(filterConfig, readsOf(network));
      const { nodes, edges } = filter(network);
      const names = nodes.map((node) => node[entityAttributesProperty].name);
      expect(names).toEqual(['Theodore']);
      expect(edges.length).toEqual(0);

      const filterConfig2 = {
        rules: [
          generateRuleConfig('node', {
            type: 'person',
            operator: operators.EXACTLY,
            attribute: 'likesFish',
            value: true,
          }),
        ],
        join: 'OR',
      };

      const filter2 = getFilter(filterConfig2, readsOf(network));
      const result2 = filter2(network);
      expect(result2.nodes.length).toEqual(1);
    });
  });

  describe('OR', () => {
    const filterConfig = {
      rules: [
        generateRuleConfig('node', {
          type: 'person',
          operator: operators.LESS_THAN,
          attribute: 'age',
          value: 20,
        }),
        generateRuleConfig('node', {
          type: 'publicUtility',
          operator: operators.EXISTS,
        }),
      ],
      join: 'OR',
    };

    it('matches are combined', () => {
      const filter = getFilter(filterConfig, readsOf(network));
      const result = filter(network);
      const names = result.nodes.map(
        (node) => node[entityAttributesProperty].name,
      );
      expect(names).toEqual(['William', 'Theodore', 'Phone Box']);
      expect(result.edges.length).toEqual(2);
    });

    it('orphaned edges are removed', () => {
      const filter = getFilter(filterConfig, readsOf(network));
      const result = filter(network);
      expect(result.edges.length).toEqual(2);
    });

    it('does not include duplicates', () => {
      // This filter matches the same two nodes for both rules.
      const filterConfig2 = {
        rules: [
          generateRuleConfig('node', {
            type: 'person',
            operator: operators.LESS_THAN,
            attribute: 'age',
            value: 60,
          }),
          generateRuleConfig('node', {
            type: 'person',
            operator: operators.EXACTLY,
            attribute: 'favoriteColor',
            value: 'red',
          }),
        ],
        join: 'OR',
      };

      const filter = getFilter(filterConfig2, readsOf(network));
      const result = filter(network);
      expect(result.nodes.length).toEqual(3);
    });
  });

  describe('AND', () => {
    const filterConfig = {
      rules: [
        generateRuleConfig('node', {
          type: 'person',
          operator: operators.LESS_THAN,
          attribute: 'age',
          value: 20,
        }),
        generateRuleConfig('node', {
          type: 'person',
          operator: operators.EXACTLY,
          attribute: 'favoriteColor',
          value: 'red',
        }),
      ],
      join: 'AND',
    };

    const filter = getFilter(filterConfig, readsOf(network));

    it('matches are refined', () => {
      const result = filter(network);
      const names = result.nodes.map(
        (node) => node[entityAttributesProperty].name,
      );
      expect(names).toEqual(['Theodore']);
      expect(result.edges.length).toEqual(0);
    });

    it('orphaned edges are removed', () => {
      const result = filter(network);
      expect(result.edges.length).toEqual(0);
    });
  });

  describe('Edges', () => {
    it('can filter edges by type', () => {
      const filterConfig = {
        rules: [
          generateRuleConfig('edge', {
            type: 'friend',
            operator: operators.EXISTS,
          }),
        ],
      };

      const filter = getFilter(filterConfig, readsOf(network));

      const result = filter(network);
      const names = result.nodes.map(
        (node) => node[entityAttributesProperty].name,
      );
      expect(names).toEqual(['William', 'Theodore', 'Rufus']);
      expect(result.edges.length).toEqual(3);
    });

    it('can filter edges by attribute', () => {
      const filterConfig = {
        rules: [
          generateRuleConfig('edge', {
            type: 'friend',
            operator: operators.EXACTLY,
            attribute: 'booleanVariable',
            value: true,
          }),
        ],
      };

      const filter = getFilter(filterConfig, readsOf(network));

      const result = filter(network);
      expect(result.edges.length).toEqual(2);
    });
  });
});

/**
 * A filter rule that an attribute exists keeps the nodes on which it has been
 * answered. A text answer that was typed and then deleted was stored as '' by
 * interviews saved before a form unset it, and it is no answer.
 */
describe('a filter on whether an attribute has been answered', () => {
  const nicknames = {
    nodes: [
      generateEntity({ name: 'Ann', nickname: 'Annie' }),
      generateEntity({ name: 'Bea', nickname: '' }),
      generateEntity({ name: 'Cal', nickname: '  ' }),
      generateEntity({ name: 'Dee', nickname: null }),
    ],
    edges: [],
  };
  const names = (operator) =>
    getFilter(
      {
        rules: [
          generateRuleConfig('node', {
            type: 'person',
            operator,
            attribute: 'nickname',
          }),
        ],
        join: 'AND',
      },
      readsOf(nicknames),
    )(nicknames).nodes.map((node) => node[entityAttributesProperty].name);

  it('keeps only the nodes with an answer', () => {
    expect(names(operators.EXISTS)).toEqual(['Ann']);
  });

  it('keeps the nodes without one, including a blank answer', () => {
    expect(names(operators.NOT_EXISTS)).toEqual(['Bea', 'Cal', 'Dee']);
  });
});

describe('Edge cases', () => {
  it('Includes edges between nodes that match separate rules', () => {
    const filterConfig = {
      rules: [
        generateRuleConfig('node', {
          type: 'person',
          operator: operators.EXACTLY,
          attribute: 'is_Person',
          value: true,
        }),
        generateRuleConfig('node', {
          type: 'person',
          operator: operators.EXACTLY,
          attribute: 'is_Organization',
          value: true,
        }),
      ],
      join: 'OR',
    };

    const filter = getFilter(filterConfig, readsOf(network2));

    const result = filter(network2);
    const names = result.nodes.map(
      (node) => node[entityAttributesProperty].name,
    );
    expect(names).toEqual(['Person 1', 'Person 2', 'Org 1', 'Org 2']);
    expect(result.edges.length).toEqual(2);
  });
});

describe('filteredNetwork', () => {
  it('gives the network itself without a filter', () => {
    const reads = readsOf(network);
    expect(filteredNetwork(network, undefined, reads)).toBe(network);
    expect(filteredNetwork(network, null, reads)).toBe(network);
  });

  it('gives what the filter keeps', () => {
    const config = {
      rules: [
        generateRuleConfig('node', {
          type: 'person',
          operator: operators.EXACTLY,
          attribute: 'name',
          value: 'Rufus',
        }),
      ],
      join: 'OR',
    };
    const reads = readsOf(network);
    const kept = filteredNetwork(network, config, reads);
    expect(kept.nodes).toEqual([network.nodes[2]]);
    expect(kept).toEqual(getFilter(config, reads)(network));
  });
});
