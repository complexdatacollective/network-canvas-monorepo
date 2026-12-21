import { describe, expect, it } from 'vitest';

import { removeRules } from '../rule-removal.ts';

const kept = { id: 'kept', type: 'node' };
const removed = { id: 'removed', type: 'ego' };
const isRemoved = (rule: unknown) => rule === removed;

describe('removeRules', () => {
  it('removes only the matching rules, keeping the others and the join', () => {
    const stage = { filter: { join: 'AND', rules: [removed, kept] } };
    removeRules(stage, 'filter', isRemoved);
    expect(stage).toEqual({ filter: { join: 'AND', rules: [kept] } });
  });

  it.each([{ join: 'AND' }, { join: 'OR' }, {}])(
    'removes a filter left with no rules, whatever its join ($join)',
    (join) => {
      const panel = { id: 'panel', filter: { ...join, rules: [removed] } };
      removeRules(panel, 'filter', isRemoved);
      expect(panel).toEqual({ id: 'panel' });
    },
  );

  it('removes skip logic whose filter is left with no rules', () => {
    const stage = {
      id: 'stage',
      skipLogic: { action: 'SHOW', filter: { join: 'OR', rules: [removed] } },
    };
    removeRules(stage, 'skipLogic', isRemoved);
    expect(stage).toEqual({ id: 'stage' });
  });

  it('keeps skip logic that still has rules', () => {
    const stage = {
      skipLogic: { action: 'SKIP', filter: { rules: [kept, removed] } },
    };
    removeRules(stage, 'skipLogic', isRemoved);
    expect(stage).toEqual({
      skipLogic: { action: 'SKIP', filter: { rules: [kept] } },
    });
  });

  it('leaves a filter that already had no rules for validation to report', () => {
    const stage = { filter: { join: 'OR', rules: [] } };
    removeRules(stage, 'filter', isRemoved);
    expect(stage).toEqual({ filter: { join: 'OR', rules: [] } });
  });

  it('changes nothing when no rule matches', () => {
    const stage = { filter: { join: 'OR', rules: [kept] } };
    removeRules(stage, 'filter', isRemoved);
    expect(stage).toEqual({ filter: { join: 'OR', rules: [kept] } });
  });
});
