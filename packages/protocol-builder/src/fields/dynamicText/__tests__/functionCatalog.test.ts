import { describe, expect, it } from 'vitest';

import {
  createAppIntl,
  FIRST_STRONG_ISOLATE as FSI,
  POP_DIRECTIONAL_ISOLATE as PDI,
  RIGHT_TO_LEFT_ISOLATE as RLI,
} from '@codaco/app-i18n/messages';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { FUNCTION_KINDS, type FunctionUse } from '@codaco/protocol-validation';

import { enIntl, esIntl } from '../../../testing/i18n.ts';
import {
  CONTEXT_FREE_FUNCTIONS,
  ENTITY_FUNCTIONS,
  firstLettersOf,
  functionDescription,
  functionMenuLabel,
  functionReading,
  functionsOf,
  functionPieces,
  functionUseText,
  initialsOf,
} from '../functionCatalog.ts';
import { draftOfUse } from '../functionDraft.ts';

describe('the examples of First letters and Initials', () => {
  it('keeps the first letters, counting a letter with an accent as one', () => {
    expect(firstLettersOf('Alice', 3, 'en')).toBe('Ali');
    expect(firstLettersOf('Zoé Smith', 3, 'en')).toBe('Zoé');
  });

  it('takes the first letter of each word', () => {
    expect(initialsOf('  Alice   Smith ', 'en')).toBe('AS');
  });
});

// Rules, parameters and dynamic attributes list the functions too, where
// nothing is shown and a value is the same in every language.
describe('what a function gives', () => {
  it.each(FUNCTION_KINDS)(
    'is described as data, not as words that are shown: %s',
    (kind) => {
      expect(functionDescription(enIntl, kind)).not.toMatch(
        /\b(shows?|shown|written in|language)\b/i,
      );
    },
  );
});

describe('a use of a function', () => {
  const NUMBER = testId('function/number');
  const nodeNumber: FunctionUse = { function: 'nodeNumber', about: 'node' };

  it('is read leniently: an invalid one is left out', () => {
    expect(
      functionsOf({
        [NUMBER]: nodeNumber,
        broken: { function: 'firstLetters', count: { number: 0 } },
      }),
    ).toEqual({ [NUMBER]: nodeNumber });
    expect(functionsOf('not a record')).toEqual({});
  });

  it('is named with its parameters in brackets', () => {
    const names = {
      valueName: () => 'Nickname',
      nodeTypeName: () => 'Person',
      edgeTypeName: () => 'Friend',
    };
    expect(
      functionUseText(
        enIntl,
        draftOfUse({
          function: 'findAttribute',
          about: 'node',
          search: { text: 'name' },
        }),
        names,
      ),
    ).toBe('Find attribute (name)');
    expect(
      functionUseText(
        enIntl,
        draftOfUse({
          function: 'findAttribute',
          about: 'node',
          search: { pattern: '^name$' },
        }),
        names,
      ),
    ).toBe('Find attribute (/^name$/)');
    expect(
      functionUseText(
        enIntl,
        { function: 'findAttribute', parameters: {} },
        names,
      ),
    ).toBe('Find attribute (text to look for)');
    expect(
      functionUseText(
        enIntl,
        draftOfUse({
          function: 'firstLetters',
          from: { value: 'node_x' },
          count: { number: 3 },
        }),
        names,
      ),
    ).toBe('First letters (Nickname, 3)');
    expect(
      functionUseText(
        enIntl,
        draftOfUse({ function: 'numberOfNodes', nodeType: 'person' }),
        names,
      ),
    ).toBe('Number of nodes (Person)');
    expect(
      functionUseText(
        enIntl,
        draftOfUse({
          function: 'numberOfEdges',
          about: 'node',
          edgeType: 'friend',
        }),
        names,
      ),
    ).toBe('Number of edges (Friend)');
    // Without a type, the edges of every type are counted.
    expect(
      functionUseText(
        enIntl,
        draftOfUse({ function: 'numberOfEdges', about: 'node' }),
        names,
      ),
    ).toBe('Number of edges (any type)');
    expect(functionUseText(enIntl, draftOfUse(nodeNumber), names)).toBe(
      'Node number',
    );
  });

  // Spanish writes "e" for "y" before an /i/ sound: the words that join the
  // parameters are chosen by what the parameters show.
  it('joins its parameters by the words that they show', () => {
    const named = (count: string) =>
      functionUseText(
        esIntl,
        draftOfUse({
          function: 'firstLetters',
          from: { value: 'node_name' },
          count: { value: 'node_count' },
        }),
        {
          valueName: (name) => (name === 'node_name' ? 'Nombre' : count),
          nodeTypeName: () => 'Persona',
          edgeTypeName: () => 'Friend',
        },
      );

    expect(named('Hijos')).toContain('(Nombre e Hijos)');
    expect(named('Ingresos')).toContain('(Nombre e Ingresos)');
    expect(named('Edad')).toContain('(Nombre y Edad)');
  });

  it('is listed in the menu with the names of its parameters', () => {
    expect(functionMenuLabel(enIntl, 'firstLetters')).toBe(
      'First letters (text, how many)',
    );
    expect(functionMenuLabel(enIntl, 'nodeNumber')).toBe('Node number');
    expect(functionMenuLabel(enIntl, 'today')).toBe('Today’s date');
    // A list of values has two of them before the researcher adds more.
    expect(functionMenuLabel(enIntl, 'add')).toBe('Add (value, value)');
    expect(functionMenuLabel(enIntl, 'yearsSince')).toBe('Years since (date)');
  });

  it('is named with every value of a list, and with a decimal and a date', () => {
    const names = {
      valueName: () => 'Age',
      nodeTypeName: () => 'Person',
      edgeTypeName: () => 'Friend',
    };
    const text = (kind: FunctionUse['function'], parameters: object) =>
      functionUseText(
        enIntl,
        { function: kind, parameters: { ...parameters } },
        names,
      );
    expect(
      text('add', {
        values: [{ value: 'node_x' }, { number: 1.5 }, { number: 2 }],
      }),
    ).toBe('Add (Age, 1.5, 2)');
    expect(text('average', { values: [{ value: 'node_x' }] })).toBe(
      'Average (Age, value)',
    );
    expect(text('yearsSince', { date: { date: '2001-02-03' } })).toBe(
      'Years since (February 3, 2001)',
    );
  });
});

describe('the functions', () => {
  it('are each in one group of the menu, by what they are read on', () => {
    // These are contextual attributes, and no list offers them as functions.
    const contextual = ['nodeNumber', 'existingOrder', 'today'];
    const inMenu = FUNCTION_KINDS.filter((kind) => !contextual.includes(kind));
    expect([...ENTITY_FUNCTIONS, ...CONTEXT_FREE_FUNCTIONS].toSorted()).toEqual(
      inMenu.toSorted(),
    );
    expect(
      inMenu.filter((kind) => functionReading(kind) === 'none').toSorted(),
    ).toEqual([...CONTEXT_FREE_FUNCTIONS].toSorted());
  });

  it.each(FUNCTION_KINDS)('describes %s', (kind) => {
    expect(functionDescription(enIntl, kind)).toMatch(/\.$/);
  });
});

/**
 * A parameter is formatted as a marker that has no direction of its own, and
 * then replaced by its words. Each is isolated as its words would be, not as
 * the marker would be.
 */
describe('the parameters of a function in a sentence of another direction', () => {
  const arabic = createAppIntl({ locale: 'ar' });
  const names = {
    valueName: (name: string) => name,
    nodeTypeName: () => 'Person',
    edgeTypeName: () => 'Friend',
  };
  const search = (text: string) =>
    draftOfUse({ function: 'findAttribute', about: 'node', search: { text } });

  it('shows a Latin parameter in its own direction in a right-to-left sentence', () => {
    const text = functionUseText(arabic, search('Team!'), names);
    expect(text).toContain(`${FSI}Team!${PDI}`);
    expect(text).not.toContain(`${RLI}Team!`);
  });

  it('isolates an Arabic parameter in a left-to-right sentence', () => {
    expect(functionUseText(enIntl, search('سارة!'), names)).toBe(
      `Find attribute (${FSI}سارة!${PDI})`,
    );
  });

  it('leaves a left-to-right parameter in English exactly as it was', () => {
    expect(functionUseText(enIntl, search('Team!'), names)).toBe(
      'Find attribute (Team!)',
    );
  });

  it('isolates the place of each parameter in a pill as its words would be', () => {
    const pieces = functionPieces(arabic, 'findAttribute', ['Team!']);
    const place = pieces.indexOf(0);
    expect(place).toBeGreaterThan(0);
    expect(String(pieces[place - 1]).endsWith(FSI)).toBe(true);
    expect(String(pieces[place + 1]).startsWith(PDI)).toBe(true);
  });
});
