import { describe, expect, it } from 'vitest';

import { loadCatalog } from '@codaco/app-i18n/locales';
import { createAppIntl } from '@codaco/app-i18n/messages';
import type { IntlShape } from '@codaco/app-i18n/messages';
import {
  findValidationContradictions,
  VARIABLE_TYPE_VALIDATIONS,
} from '@codaco/protocol-validation';

import { protocolBuilderCatalogLoaders } from '../../locales/catalogs.ts';
import { enIntl, readMessage } from '../../testing/i18n.ts';
import { testTypeId, testVariableId } from '../../testing/testId.ts';
import { ValidationContradictionError } from '../editing.ts';
import { variableRoleKey } from '../variableRoles.ts';
import {
  buildProspectiveVariables,
  completeRuleValues,
  describeContradiction,
  crossClassPickErrors,
  draftAdditionalAttributeVariableIds,
  draftFormFieldVariableIds,
  draftVariableId,
  findDraftContradictions,
  findLegalReferenceTargets,
  floorIssue,
  getValidationOptionsForVariableType,
  heldRuleValues,
  incompleteRuleIssue,
  isRuleValueComplete,
  makeFieldEditorValidate,
  parseForRule,
  ruleMapIssue,
  ruleMapIssueForWrite,
  ruleMapPrecheck,
  validatedElsewhereMessage,
  writableRuleValues,
  type RuleMapContext,
} from '../variableValidation.ts';

const SUBJECT = { entity: 'node', type: testTypeId('person') } as const;
const SUBJECT_ID = testVariableId('subject');
const A = testVariableId('a');
const B = testVariableId('b');
const C = testVariableId('c');
const D = testVariableId('d');
const X = testVariableId('x');
const BELOW = testVariableId('below');
const ABOVE = testVariableId('above');
const COLORS = testVariableId('colors');
const CATEGORY = testVariableId('category');
const MET_ON = testVariableId('metOn');
const BORN_ON = testVariableId('bornOn');
const VALIDATED = testVariableId('validated');
const FIRST = testVariableId('first');
const SECOND = testVariableId('second');
const PREVIOUS = testVariableId('previous');
const OTHER = testVariableId('other');

const spanishMessages = await loadCatalog('es', protocolBuilderCatalogLoaders);

const numberVariable = (
  name: string,
  validation: Record<string, unknown> = {},
) => ({ name, type: 'number', validation });

const ruleContext = (
  overrides: Partial<RuleMapContext> = {},
): RuleMapContext => ({
  allVariables: {},
  currentVariableId: SUBJECT_ID,
  variableType: 'number',
  ...overrides,
});

describe('variable validation options', () => {
  it.each(Object.entries(VARIABLE_TYPE_VALIDATIONS))(
    'offers exactly the canonical %s rules',
    (variableType, rules) => {
      expect(
        getValidationOptionsForVariableType(variableType, 'node', enIntl).map(
          ({ value }) => value,
        ),
      ).toEqual(Object.keys(rules));
    },
  );

  it('keeps host-only passphrases narrow and removes unique for ego', () => {
    expect(
      getValidationOptionsForVariableType('passphrase', 'node', enIntl).map(
        ({ value }) => value,
      ),
    ).toEqual(['minLength', 'maxLength']);
    expect(
      getValidationOptionsForVariableType('text', 'ego', enIntl).map(
        ({ value }) => value,
      ),
    ).not.toContain('unique');
    expect(
      getValidationOptionsForVariableType('unknown', 'node', enIntl),
    ).toEqual([]);
  });

  /**
   * Two formatters for one language are not one formatter.
   *
   * `AppI18nProvider` builds a new `IntlShape` whenever its `messages` change,
   * and the locale tag does not have to change with them: a host swapping in a
   * catalog it has just loaded, a module replacement in development, or a
   * nested provider mounted over the same language all produce a second
   * formatter reading a different catalog under the same tag. The list
   * carries already-formatted rule names, so a cache that files it under the
   * tag hands the second formatter the first one's words.
   */
  it('gives each formatter its own words, however the catalog behind it changed', () => {
    const catalog = spanishMessages;
    const namesFor = (intl: IntlShape) =>
      getValidationOptionsForVariableType('number', 'node', intl).map(
        ({ label }) => label,
      );

    const shipped = createAppIntl({ locale: 'es', messages: catalog });
    const revised = createAppIntl({
      locale: 'es',
      messages: {
        ...catalog,
        'protocolValidation.rule.required': 'Respuesta revisada',
      },
    });

    expect(namesFor(shipped)).not.toContain('Respuesta revisada');
    expect(namesFor(revised)).toContain('Respuesta revisada');
    // Asked for again, so a cache that filed the revision under the language
    // cannot pass by answering the first reader correctly once.
    expect(namesFor(shipped)).not.toContain('Respuesta revisada');
  });
});

describe('rule draft values', () => {
  it('preserves cleared values as null and reports them as incomplete', () => {
    expect(parseForRule('minValue', '')).toBeNull();
    expect(parseForRule('sameAs', '')).toBeNull();
    expect(isRuleValueComplete('minValue', null)).toBe(false);
    expect(isRuleValueComplete('required', null)).toBe(false);
    // The issue crossed a string-only contract, so it is read back the way the
    // editor renders it rather than compared as an opaque encoded string.
    const precheck = ruleMapPrecheck({ minValue: null, maxValue: 2 });
    expect(precheck.complete).toEqual({});
    expect(readMessage(precheck.issue ?? '')).toBe(
      'Enter a value for "Minimum value", or uncheck the rule.',
    );
  });

  it('keeps zero and false while dropping only incomplete values', () => {
    expect(
      completeRuleValues({ maxLength: 0, required: false, sameAs: null }),
    ).toEqual({ maxLength: 0, required: false });
  });

  it('rejects fractional counts before contradiction analysis', () => {
    expect(readMessage(ruleMapPrecheck({ minLength: 1.5 }).issue ?? '')).toBe(
      'minLength must be a whole number',
    );
    expect(readMessage(ruleMapPrecheck({ maxSelected: -1 }).issue ?? '')).toBe(
      'maxSelected must be at least 0',
    );
  });
});

describe('the rules of a map on screen that are written', () => {
  const PATTERN = {
    regex: '^A',
    hint: { en: 'Starts with A' },
    errorMessage: { en: 'Start with A' },
  };

  it('writes every finished rule, whatever is half-set beside it', () => {
    expect(
      writableRuleValues({ required: true, pattern: { regex: '^A' } }, {}),
    ).toEqual({ required: true });
  });

  it('keeps the attribute’s own rule under a name being changed, until the change is finished', () => {
    const next = { required: true, pattern: { regex: '^B' } };
    expect(writableRuleValues(next, { pattern: PATTERN })).toEqual({
      required: true,
      pattern: PATTERN,
    });
    expect(heldRuleValues(next)).toEqual({ pattern: { regex: '^B' } });
  });

  it('holds back a rule that is refused by itself, and not the others', () => {
    expect(
      writableRuleValues({ unique: true, minLength: 1.5 }, { minLength: 1 }),
    ).toEqual({ unique: true, minLength: 1 });
  });
});

describe('rules added to schema 9', () => {
  it('lets a number bound be a decimal, as a number answer can be', () => {
    expect(ruleMapPrecheck({ minValue: 1.5, maxValue: 2.75 })).toEqual({
      complete: { minValue: 1.5, maxValue: 2.75 },
    });
  });

  it('treats Email address as a rule that takes no value', () => {
    expect(parseForRule('email', '')).toBe(true);
    expect(isRuleValueComplete('email', true)).toBe(true);
  });

  it('asks for all three parts of a text pattern', () => {
    const hint = { 'en-US': 'Five digits' };
    const errorMessage = { 'en-US': 'Enter five digits.' };
    expect(isRuleValueComplete('pattern', null)).toBe(false);
    expect(isRuleValueComplete('pattern', { regex: '^\\d{5}$', hint })).toBe(
      false,
    );
    expect(
      isRuleValueComplete('pattern', {
        regex: '^\\d{5}$',
        hint,
        errorMessage: { 'en-US': '  ' },
      }),
    ).toBe(false);
    expect(
      isRuleValueComplete('pattern', { regex: '^\\d{5}$', hint, errorMessage }),
    ).toBe(true);
    expect(
      readMessage(incompleteRuleIssue({ pattern: { regex: 'a' } }) ?? ''),
    ).toBe(
      'Enter the regular expression, the hint and the error message for "Text pattern", or uncheck the rule.',
    );
  });

  it('refuses an expression that cannot be read', () => {
    const hint = { 'en-US': 'Five digits' };
    const errorMessage = { 'en-US': 'Enter five digits.' };
    expect(
      readMessage(
        floorIssue('pattern', { regex: '[0-9', hint, errorMessage }) ?? '',
      ),
    ).toBe('This is not a valid regular expression.');
    expect(
      floorIssue('pattern', { regex: '[0-9]', hint, errorMessage }),
    ).toBeUndefined();
  });
});

describe('prospective contradiction analysis', () => {
  it('uses a collision-free id for a newly created variable', () => {
    const allVariables = {
      '__draft-variable__': numberVariable('Existing'),
      '__draft-variable__2': numberVariable('Existing2'),
    };

    expect(draftVariableId(allVariables)).toBe('__draft-variable__3');
    expect(
      buildProspectiveVariables({
        allVariables,
        currentVariableId: '',
        variableType: 'number',
        validation: { required: true },
        draftVariableName: 'Draft',
      })['__draft-variable__3'],
    ).toMatchObject({ name: 'Draft', validation: { required: true } });
  });

  it('reports an inverted bound introduced by the draft', () => {
    expect(
      findDraftContradictions({
        allVariables: { [SUBJECT_ID]: numberVariable('Subject') },
        currentVariableId: SUBJECT_ID,
        variableType: 'number',
        validation: { minValue: 10, maxValue: 2 },
      }),
    ).not.toHaveLength(0);
  });

  it('finds a contradiction introduced between two other variables', () => {
    const allVariables = {
      [A]: numberVariable('A', { sameAs: B }),
      [B]: numberVariable('B', { lessThanVariable: C }),
      [C]: numberVariable('C', { required: true, maxValue: 10 }),
    };

    expect(
      findDraftContradictions({
        allVariables,
        currentVariableId: A,
        variableType: 'number',
        validation: { required: true, sameAs: B, minValue: 10 },
      }),
    ).not.toHaveLength(0);
  });
});

describe('legal comparison targets', () => {
  it('excludes a target made impossible by propagated draft bounds', () => {
    const allVariables = {
      [A]: numberVariable('A'),
      [B]: numberVariable('B', { lessThanVariable: C }),
      [C]: numberVariable('C', { required: true, maxValue: 10 }),
      [D]: numberVariable('D'),
    };

    expect(
      findLegalReferenceTargets({
        allVariables,
        currentVariableId: A,
        variableType: 'number',
        validation: { required: true, minValue: 10 },
        ruleKey: 'sameAs',
        candidateIds: [B, D],
      }),
    ).toEqual(new Set([D]));
  });

  it("retains another variable's incoming constraint on the edited variable", () => {
    const allVariables = {
      [X]: numberVariable('X', {
        minValue: 10,
        maxValue: 10,
        lessThanVariable: A,
      }),
      [A]: numberVariable('A'),
      [BELOW]: numberVariable('Below', { minValue: 5, maxValue: 5 }),
      [ABOVE]: numberVariable('Above', { minValue: 100, maxValue: 100 }),
    };

    expect(
      findLegalReferenceTargets({
        allVariables,
        currentVariableId: A,
        variableType: 'number',
        validation: {},
        ruleKey: 'lessThanVariable',
        candidateIds: [BELOW, ABOVE],
      }),
    ).toEqual(new Set([ABOVE]));
  });

  it('treats __proto__ as an ordinary variable record id', () => {
    const allVariables = Object.fromEntries([
      [A, numberVariable('A')],
      ['__proto__', numberVariable('Prototype')],
    ]);

    expect(
      findLegalReferenceTargets({
        allVariables,
        currentVariableId: A,
        variableType: 'number',
        validation: {},
        ruleKey: 'lessThanVariable',
        candidateIds: ['__proto__'],
      }),
    ).toEqual(new Set(['__proto__']));
  });
});

describe('rule-map and field-editor save gates', () => {
  it('reports the same incomplete draft from both gates', () => {
    const allVariables = { [SUBJECT_ID]: numberVariable('Subject') };
    const validation = { minValue: null };

    expect(
      makeFieldEditorValidate(allVariables)({
        variable: SUBJECT_ID,
        component: 'Number',
        validation,
      }).validation,
    ).toBe(
      ruleMapIssue(
        validation,
        ruleContext({ allVariables, currentVariableId: SUBJECT_ID }),
      ),
    );
  });

  it('infers a new variable type from the canonical component map', () => {
    // The repair guidance a researcher reads, named for the attribute they are
    // still inventing — not the analyser's own diagnostic (`Attribute
    // "NewVariable": minValue (10) is greater than maxValue (1)`), which names
    // the schema's rule keys and is written for a validation report.
    expect(
      readMessage(
        makeFieldEditorValidate({})({
          variable: 'NewVariable',
          _createNewVariable: 'NewVariable',
          component: 'Number',
          validation: { minValue: 10, maxValue: 1 },
        }).validation ?? '',
      ),
    ).toBe(
      'The minimum and maximum rules for NewVariable leave no permitted answer. Adjust the bounds or the required-answer rule.',
    );
  });

  it('reports a contradiction introduced by shrinking categorical options', () => {
    const allVariables = {
      [COLORS]: {
        name: 'Colors',
        type: 'categorical',
        options: [
          { label: 'Red', value: 'red' },
          { label: 'Blue', value: 'blue' },
          { label: 'Green', value: 'green' },
        ],
        validation: { minSelected: 3 },
      },
    };

    expect(
      makeFieldEditorValidate(allVariables)({
        variable: COLORS,
        validation: { minSelected: 3 },
        options: [
          { label: 'Red', value: 'red' },
          { label: 'Blue', value: 'blue' },
        ],
      }).validation,
    ).toContain('minSelected');
  });

  it('checks every independently resolved stage-effective form view', () => {
    const allVariables = {
      [A]: {
        name: 'A',
        type: 'datetime',
        component: 'DatePicker',
        validation: {},
      },
      [B]: {
        name: 'B',
        type: 'datetime',
        component: 'DatePicker',
        validation: {},
      },
    };
    const validate = makeFieldEditorValidate(
      allVariables,
      undefined,
      undefined,
      undefined,
      [
        {
          renderedVariableIds: new Set([A, B]),
          overlay: {
            [A]: { component: 'DatePicker', parameters: { type: 'year' } },
            [B]: { component: 'DatePicker', parameters: { type: 'year' } },
          },
        },
        {
          renderedVariableIds: new Set([A, B]),
          overlay: {
            [A]: { component: 'DatePicker', parameters: { type: 'year' } },
            [B]: { component: 'DatePicker', parameters: {} },
          },
        },
      ],
    );

    expect(
      readMessage(
        validate({
          variable: A,
          validation: { sameAs: B },
          component: 'DatePicker',
          parameters: {},
        }).validation ?? '',
      ),
    ).toBe(
      'The comparisons for A and B cannot be satisfied within their allowed ranges. Adjust the ranges, comparisons, or input controls.',
    );
  });

  it('applies the unchanged-pick escape to its cross-class save backstop', () => {
    const allVariables = {
      [COLORS]: {
        name: 'Colors',
        type: 'categorical',
        options: [
          { label: 'Red', value: 'red' },
          { label: 'Blue', value: 'blue' },
        ],
        validation: {},
      },
    };
    const validate = makeFieldEditorValidate(
      allVariables,
      undefined,
      undefined,
      () => true,
    );

    expect(
      validate(
        { variable: COLORS, validation: {} },
        { initialValues: { variable: COLORS } },
      ),
    ).toEqual({});
    expect(
      validate(
        { variable: COLORS, validation: {} },
        { initialValues: { variable: OTHER } },
      ).variable,
    ).toBeDefined();
  });
});

describe('draft writer roles and cross-class picks', () => {
  it('collects live form and additional-attribute writers', () => {
    expect(
      draftFormFieldVariableIds([{ variable: VALIDATED }, { variable: null }]),
    ).toEqual(new Set([VALIDATED]));
    expect(
      draftAdditionalAttributeVariableIds([
        { additionalAttributes: [{ variable: FIRST }] },
        { additionalAttributes: [{ variable: SECOND }] },
      ]),
    ).toEqual(new Set([FIRST, SECOND]));
  });

  it('rejects a changed nested pick claimed by the opposite writer class', () => {
    const key = variableRoleKey(SUBJECT, CATEGORY);
    const roleMap = Object.fromEntries([
      [key, { validated: 1, unvalidated: 0 }],
    ]);
    const allVariables = {
      [CATEGORY]: { name: 'Category', type: 'categorical' },
    };

    expect(
      crossClassPickErrors({
        values: { highlight: { variable: CATEGORY } },
        initialValues: { highlight: { variable: PREVIOUS } },
        picks: [{ path: 'highlight.variable', writerClass: 'unvalidated' }],
        subject: SUBJECT,
        roleMap,
        allVariables,
      }),
    ).toEqual({
      'highlight.variable': validatedElsewhereMessage('Category'),
    });
  });

  it('allows an unchanged pre-existing cross-class conflict', () => {
    const key = variableRoleKey(SUBJECT, CATEGORY);
    const roleMap = Object.fromEntries([
      [key, { validated: 1, unvalidated: 0 }],
    ]);
    const row = { highlight: { variable: CATEGORY } };

    expect(
      crossClassPickErrors({
        values: row,
        initialValues: row,
        picks: [{ path: 'highlight.variable', writerClass: 'unvalidated' }],
        subject: SUBJECT,
        roleMap,
        allVariables: {
          [CATEGORY]: { name: 'Category', type: 'categorical' },
        },
      }),
    ).toBeUndefined();
  });
});

/**
 * The two readings a rule authored on a stage has to pass before it is
 * written: the form's own controls, and the codebook record it is saved on.
 *
 * Every surface that writes a rule map asks this one function
 * (`VariableValidationEditor`'s per-row verdict, `CodebookVariableValidationSection`'s
 * write gate, `DraftValidationRulesField`'s row refusal), and the researcher
 * has to be told WHICH of the two refused: "these dates cannot overlap", in
 * front of two fields that plainly do overlap, reads as the application being
 * wrong about what is on the screen.
 */
describe('the rule-map gate that reads a stage and the codebook', () => {
  const dateWindow = (min: string, max: string) => ({
    component: 'DatePicker',
    parameters: { type: 'year', min, max },
  });

  it('names the codebook record when only the form’s controls accept the rule', () => {
    const allVariables = {
      [MET_ON]: {
        name: 'metOn',
        type: 'datetime',
        ...dateWindow('1990', '1995'),
      },
      [BORN_ON]: {
        name: 'bornOn',
        type: 'datetime',
        ...dateWindow('2020', '2025'),
      },
    };

    // Both fields of the form render the same window, so the comparison is
    // satisfiable in front of the researcher — and the codebook's own windows,
    // which are what the write is judged by, are disjoint.
    const issue = ruleMapIssueForWrite(
      { sameAs: BORN_ON },
      { allVariables, currentVariableId: MET_ON, variableType: 'datetime' },
      {
        ...dateWindow('2020', '2025'),
        overlay: { [BORN_ON]: dateWindow('2020', '2025') },
      },
    );

    expect(readMessage(issue ?? '')).toBe(
      'These rules are saved on the attribute itself, so the codebook’s own input controls decide whether they can be met — not this form’s. The comparisons for metOn and bornOn cannot be satisfied within their allowed ranges. Adjust the ranges, comparisons, or input controls.',
    );
  });

  it('states the form’s own contradiction in its own words, unprefixed', () => {
    const allVariables = {
      [MET_ON]: {
        name: 'metOn',
        type: 'datetime',
        ...dateWindow('1990', '1995'),
      },
      [BORN_ON]: {
        name: 'bornOn',
        type: 'datetime',
        ...dateWindow('1990', '1995'),
      },
    };

    // Satisfiable in the codebook; impossible only through the window this
    // field puts on it. The researcher can act on that where they stand, so
    // the sentence is not about the record at all.
    const issue = ruleMapIssueForWrite(
      { sameAs: BORN_ON },
      { allVariables, currentVariableId: MET_ON, variableType: 'datetime' },
      { ...dateWindow('2020', '2025') },
    );

    expect(readMessage(issue ?? '')).toBe(
      'The comparisons for metOn and bornOn cannot be satisfied within their allowed ranges. Adjust the ranges, comparisons, or input controls.',
    );
  });

  it('accepts a rule both readings can hold', () => {
    const allVariables = {
      [MET_ON]: {
        name: 'metOn',
        type: 'datetime',
        ...dateWindow('2020', '2025'),
      },
      [BORN_ON]: {
        name: 'bornOn',
        type: 'datetime',
        ...dateWindow('2020', '2025'),
      },
    };

    expect(
      ruleMapIssueForWrite(
        { sameAs: BORN_ON },
        { allVariables, currentVariableId: MET_ON, variableType: 'datetime' },
        { ...dateWindow('2020', '2025') },
      ),
    ).toBeUndefined();
  });
});

describe('the sentence about a contradiction that a codebook write refuses', () => {
  // One sentence for a contradiction, wherever it is found: a write that it
  // refuses names an attribute as the validation section does.
  it('names an attribute that has no name as the validation section does', () => {
    const variables = {
      [testVariableId('unnamed')]: {
        name: '',
        type: 'number',
        validation: { minValue: 10, maxValue: 2 },
      },
    };
    const [contradiction] = findValidationContradictions(variables);
    if (contradiction === undefined) throw new Error('No contradiction');

    const refusal = readMessage(
      new ValidationContradictionError(contradiction, variables).refusal,
    );
    expect(refusal).toBe(
      readMessage(describeContradiction(contradiction, variables)),
    );
    expect(refusal).toContain('this attribute');
    expect(refusal).not.toContain(testVariableId('unnamed'));
  });
});
