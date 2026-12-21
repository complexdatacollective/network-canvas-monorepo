import { describe, expect, it } from 'vitest';

import { textDefinitionsHistory } from '../definitionsHistory.ts';
import type { TextDefinitions } from '../editorEnvironment.ts';

/** An owner's definitions, held as a store holds them. */
const ownerHolding = (initial: TextDefinitions) => {
  let held = initial;
  const value = textDefinitionsHistory({
    read: () => held,
    write: (next) => {
      held = next;
    },
  });
  return { value, held: () => held };
};

const rule = (operator: string) => ({ rules: [{ operator }] });

describe('textDefinitionsHistory', () => {
  it('reads the definitions as they are now', () => {
    const definitions = { conditions: { a: rule('EXISTS') }, functions: {} };
    const { value } = ownerHolding(definitions);

    expect(value.read()).toBe(definitions);
  });

  it('puts back only what a step changed, keeping a change made meanwhile', () => {
    const { value, held } = ownerHolding({
      conditions: { a: rule('NOT_EXISTS'), b: rule('EXISTS') },
      functions: { f: { function: 'count' } },
    });

    // The step changed condition `a`; condition `b` and function `f` were
    // changed or added since, by another editor.
    value.write(
      { conditions: { a: rule('EXISTS') }, functions: {} },
      { conditions: { a: rule('NOT_EXISTS') }, functions: {} },
    );

    expect(held()).toEqual({
      conditions: { a: rule('EXISTS'), b: rule('EXISTS') },
      functions: { f: { function: 'count' } },
    });
  });

  it('takes out a condition that the step being taken back added, and puts back one that it took out', () => {
    const { value, held } = ownerHolding({
      conditions: { added: rule('EXISTS') },
      functions: {},
    });

    value.write(
      { conditions: { removed: rule('EXISTS') }, functions: {} },
      { conditions: { added: rule('EXISTS') }, functions: {} },
    );

    expect(held()).toEqual({
      conditions: { removed: rule('EXISTS') },
      functions: {},
    });
  });

  it('writes nothing for a value that is not the definitions', () => {
    const initial = { conditions: { a: rule('EXISTS') }, functions: {} };
    const { value, held } = ownerHolding(initial);

    value.write(undefined, initial);

    expect(held()).toBe(initial);
  });
});
