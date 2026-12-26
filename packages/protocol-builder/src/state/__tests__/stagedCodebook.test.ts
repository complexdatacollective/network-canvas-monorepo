import { describe, expect, it } from 'vitest';

import { protocolSections } from '@codaco/protocol-builder-core/sections/protocol-sections';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import { VariableSchema } from '@codaco/protocol-validation';

import { defaultControlFill } from '../../codebook/useCodebookVariableEdits.ts';
import {
  codebookWithStaged,
  mergeEdit,
  mergeSection,
  NOTHING_STAGED,
  overlaySection,
  overlaySections,
  stageSectionChange,
} from '../stagedCodebook.ts';

const NAME = testVariableId('name');
const AGE = testVariableId('age');

const PERSON = sectionId({
  kind: 'codebookNode',
  typeId: testTypeId('person'),
});
const PLACE = sectionId({ kind: 'codebookNode', typeId: testTypeId('place') });

const person = (validation?: Record<string, unknown>) => ({
  name: 'Person',
  color: 'node-color-seq-1',
  variables: {
    [NAME]: {
      name: 'name',
      type: 'text',
      ...(validation === undefined ? {} : { validation }),
    },
    [AGE]: { name: 'age', type: 'number' },
  },
});

describe('mergeEdit', () => {
  it('lays the edit over the current section, key by key', () => {
    const base = person({ unique: true });
    const edited = person({ unique: true, required: true });
    // A collaborator renamed the type and gave another attribute a rule of
    // their own while the edit was held.
    const current = {
      ...person({ unique: true }),
      name: 'Respondent',
      variables: {
        ...person({ unique: true }).variables,
        [AGE]: { name: 'age', type: 'number', validation: { minValue: 0 } },
      },
    };

    expect(mergeEdit(base, edited, current)).toEqual({
      ...current,
      variables: {
        ...current.variables,
        [NAME]: person({ unique: true, required: true }).variables[NAME],
      },
    });
  });

  it('merges an attribute’s rules rule by rule', () => {
    const base = person({ unique: true });
    const edited = person({ required: true });
    // A collaborator set a maximum length on the same attribute meanwhile.
    const current = person({ unique: true, maxLength: 20 });

    expect(mergeEdit(base, edited, current)).toEqual(
      person({ required: true, maxLength: 20 }),
    );
  });

  it('removes only the rules the edit removed when it removed the last one', () => {
    // The researcher switched off the attribute's one rule, which writes it
    // without rules at all; a collaborator added a rule of their own meanwhile.
    const base = person({ required: true });
    const edited = person();
    const current = person({ required: true, maxLength: 20 });

    expect(mergeEdit(base, edited, current)).toEqual(person({ maxLength: 20 }));
  });

  it('leaves an attribute without rules when the edit removed all it had', () => {
    const base = person({ required: true });
    expect(mergeEdit(base, person(), person({ required: true }))).toEqual(
      person(),
    );
  });

  it('takes the mapping a shape is drawn from whole', () => {
    const shaped = (dynamic: Record<string, unknown>) => ({
      ...person(),
      shape: { default: 'circle', dynamic },
    });
    const base = shaped({ variable: AGE, type: 'discrete', map: [] });
    const edited = shaped({
      variable: testVariableId('sex'),
      type: 'discrete',
      map: ['a'],
    });
    const current = shaped({
      variable: AGE,
      type: 'breakpoints',
      map: ['b'],
    });

    expect(mergeEdit(base, edited, current)).toEqual(edited);
  });

  it('leaves an attribute deleted by a collaborator deleted, edited or not', () => {
    const base = person();
    const edited = person({ required: true });
    const { [NAME]: _name, ...withoutName } = person().variables;
    const current = { ...person(), variables: withoutName };

    expect(mergeEdit(base, edited, current)).toEqual(current);
  });

  it('keeps a collaborator’s removal of something the edit did not touch', () => {
    const base = person({ unique: true });
    const edited = { ...person({ unique: true }), color: 'node-color-seq-4' };
    const { [AGE]: _age, ...withoutAge } = person({ unique: true }).variables;
    const current = { ...person({ unique: true }), variables: withoutAge };

    expect(mergeEdit(base, edited, current)).toEqual({
      ...current,
      color: 'node-color-seq-4',
    });
  });

  it('takes the edit’s value where both sides changed a value', () => {
    expect(
      mergeEdit({ shape: 'circle' }, { shape: 'square' }, { shape: 'diamond' }),
    ).toEqual({ shape: 'square' });
  });

  it('treats a list as one value', () => {
    expect(
      mergeEdit(
        { options: [1, 2] },
        { options: [1, 2, 3] },
        { options: [1, 2, 4] },
      ),
    ).toEqual({ options: [1, 2, 3] });
  });

  it('is the current section when the edit changed nothing', () => {
    const current = person({ maxLength: 3 });
    expect(mergeEdit(person(), person(), current)).toBe(current);
  });
});

describe('overlaySection', () => {
  it('drops the edits to a section the protocol no longer holds', () => {
    expect(
      overlaySection(
        { base: person(), edited: person({ required: true }) },
        undefined,
      ),
    ).toBeUndefined();
  });

  it('shows a section the edit created', () => {
    const created = { name: 'Place', color: 'node-color-seq-2', variables: {} };
    expect(overlaySection({ base: null, edited: created }, undefined)).toBe(
      created,
    );
  });

  it('keeps what a collaborator put in a section the edit also created', () => {
    expect(
      overlaySection(
        { base: null, edited: { variables: { mine: { name: 'mine' } } } },
        { variables: { theirs: { name: 'theirs' } } },
      ),
    ).toEqual({
      variables: { mine: { name: 'mine' }, theirs: { name: 'theirs' } },
    });
  });
});

describe('stageSectionChange', () => {
  const withRequired = (document: Record<string, unknown>) => ({
    ...document,
    variables: {
      ...(document.variables as Record<string, unknown>),
      [NAME]: { name: 'name', type: 'text', validation: { required: true } },
    },
  });

  it('keeps a change against the section as the protocol holds it', () => {
    const current = person();
    const staged = stageSectionChange(
      NOTHING_STAGED,
      PERSON,
      current,
      withRequired,
    );

    expect(staged).toEqual({
      [PERSON]: { base: current, edited: withRequired(current) },
    });
  });

  it('lays a second change over the first', () => {
    const current = person();
    const first = stageSectionChange(
      NOTHING_STAGED,
      PERSON,
      current,
      withRequired,
    );
    if (first === 'gone') throw new Error('unreachable');
    const second = stageSectionChange(first, PERSON, current, (document) => ({
      ...document,
      color: 'node-color-seq-5',
    }));

    expect(second).toEqual({
      [PERSON]: {
        base: current,
        edited: { ...withRequired(current), color: 'node-color-seq-5' },
      },
    });
  });

  it('stops holding a section once it is back as the protocol holds it', () => {
    const current = person();
    const first = stageSectionChange(
      NOTHING_STAGED,
      PERSON,
      current,
      withRequired,
    );
    if (first === 'gone') throw new Error('unreachable');

    expect(stageSectionChange(first, PERSON, current, () => current)).toEqual(
      {},
    );
  });

  it('refuses a change to a section the protocol does not hold', () => {
    expect(
      stageSectionChange(NOTHING_STAGED, PLACE, undefined, withRequired),
    ).toBe('gone');
  });

  it('brings a section into being from what the caller starts it with', () => {
    expect(
      stageSectionChange(NOTHING_STAGED, PLACE, undefined, withRequired, {}),
    ).toEqual({ [PLACE]: { base: null, edited: withRequired({}) } });
  });

  it('leaves what it holds alone when the change is refused', () => {
    expect(() =>
      stageSectionChange(NOTHING_STAGED, PERSON, person(), () => {
        throw new Error('refused');
      }),
    ).toThrow('refused');
  });
});

describe('a value that the editor fills on its own initiative', () => {
  const COMPONENT = ['variables', AGE, 'component'];
  const withControl =
    (component: string) => (document: Record<string, unknown>) => {
      const variables = document.variables as Record<
        string,
        Record<string, unknown>
      >;
      return {
        ...document,
        variables: {
          ...variables,
          [AGE]: { ...variables[AGE], component },
        },
      };
    };
  const componentIn = (document: unknown) =>
    (document as { variables: Record<string, { component?: string }> })
      .variables[AGE]?.component;

  // A collaborator gives the attribute a control before the stage is saved.
  const chosenMeanwhile = withControl('Toggle')(person());

  it('gives way to a value that a collaborator writes there meanwhile', () => {
    const staged = stageSectionChange(
      NOTHING_STAGED,
      PERSON,
      person(),
      withControl('Number'),
      undefined,
      [{ path: COMPONENT }],
    );
    if (staged === 'gone') throw new Error('unreachable');
    const entry = staged[PERSON];
    if (entry === undefined) throw new Error('nothing staged');

    expect(componentIn(overlaySection(entry, person()))).toBe('Number');
    expect(componentIn(overlaySection(entry, chosenMeanwhile))).toBe('Toggle');
  });

  it('stays a fill through a later change by the researcher to something else', () => {
    const first = stageSectionChange(
      NOTHING_STAGED,
      PERSON,
      person(),
      withControl('Number'),
      undefined,
      [{ path: COMPONENT }],
    );
    if (first === 'gone') throw new Error('unreachable');
    const second = stageSectionChange(first, PERSON, person(), (document) => ({
      ...document,
      color: 'node-color-seq-5',
    }));
    if (second === 'gone') throw new Error('unreachable');
    const entry = second[PERSON];
    if (entry === undefined) throw new Error('nothing staged');

    const shown = overlaySection(entry, chosenMeanwhile);
    expect(componentIn(shown)).toBe('Toggle');
    expect(shown?.color).toBe('node-color-seq-5');
  });

  it('is the researcher’s choice once the researcher writes another value there', () => {
    const first = stageSectionChange(
      NOTHING_STAGED,
      PERSON,
      person(),
      withControl('Number'),
      undefined,
      [{ path: COMPONENT }],
    );
    if (first === 'gone') throw new Error('unreachable');
    const chosen = stageSectionChange(
      first,
      PERSON,
      person(),
      withControl('VisualAnalogScale'),
    );
    if (chosen === 'gone') throw new Error('unreachable');
    const entry = chosen[PERSON];
    if (entry === undefined) throw new Error('nothing staged');

    expect(entry.fills).toBeUndefined();
    expect(componentIn(overlaySection(entry, chosenMeanwhile))).toBe(
      'VisualAnalogScale',
    );
  });
});

describe('a default control that gives way to a collaborator’s', () => {
  const ATTRIBUTE = testVariableId('attribute');
  const section = (attribute: Record<string, unknown>) => ({
    name: 'Person',
    color: 'node-color-seq-1',
    variables: { [ATTRIBUTE]: { name: 'attribute', ...attribute } },
  });
  const attributeIn = (document: unknown) =>
    (document as { variables: Record<string, Record<string, unknown>> })
      .variables[ATTRIBUTE];
  const withAttribute =
    (change: Record<string, unknown>) =>
    (document: Record<string, unknown>) => ({
      ...document,
      variables: {
        [ATTRIBUTE]: { ...attributeIn(document), ...change },
      },
    });

  /**
   * The researcher's edit: the field gives the attribute (`held`) its
   * default control, as the editor records it (`defaultControlFill`), then
   * the researcher writes `then`.
   */
  const edit = (
    held: Record<string, unknown>,
    component: string,
    then: Record<string, unknown>,
  ) => {
    const base = section(held);
    const filled = stageSectionChange(
      NOTHING_STAGED,
      PERSON,
      base,
      withAttribute({ component }),
      undefined,
      [defaultControlFill(ATTRIBUTE)],
    );
    if (filled === 'gone') throw new Error('unreachable');
    const written = stageSectionChange(
      filled,
      PERSON,
      base,
      withAttribute(then),
    );
    if (written === 'gone') throw new Error('unreachable');
    const entry = written[PERSON];
    if (entry === undefined) throw new Error('nothing staged');
    return entry;
  };

  it('keeps the collaborator’s date control with its own settings, not the default’s dates', () => {
    const entry = edit({ type: 'datetime' }, 'DatePicker', {
      parameters: { min: '2000-01-02' },
    });
    const saved = attributeIn(
      mergeSection(
        entry,
        section({
          type: 'datetime',
          component: 'RelativeDatePicker',
          parameters: { before: 30 },
        }),
      ),
    );

    expect(saved).toEqual({
      name: 'attribute',
      type: 'datetime',
      component: 'RelativeDatePicker',
      parameters: { before: 30 },
    });
    expect(VariableSchema.safeParse(saved).success).toBe(true);
    // Where nobody else chose a control, the researcher's dates are kept.
    expect(
      attributeIn(mergeSection(entry, section({ type: 'datetime' }))),
    ).toMatchObject({
      component: 'DatePicker',
      parameters: { min: '2000-01-02' },
    });
  });

  it('keeps the collaborator’s switch without the answers written for the default’s choice', () => {
    const answers = [
      { label: { 'en-US': 'Yes' }, value: true },
      { label: { 'en-US': 'No' }, value: false },
    ];
    const entry = edit({ type: 'boolean' }, 'Boolean', { options: answers });
    const saved = attributeIn(
      mergeSection(entry, section({ type: 'boolean', component: 'Toggle' })),
    );

    expect(saved).toEqual({
      name: 'attribute',
      type: 'boolean',
      component: 'Toggle',
    });
    expect(VariableSchema.safeParse(saved).success).toBe(true);
  });

  it('keeps the researcher’s options of a categorical attribute, whatever its control', () => {
    const options = [
      { label: { 'en-US': 'Red' }, value: 'red' },
      { label: { 'en-US': 'Blue' }, value: 'blue' },
    ];
    const entry = edit({ type: 'categorical', options: [] }, 'CheckboxGroup', {
      options,
    });

    expect(
      attributeIn(
        mergeSection(
          entry,
          section({
            type: 'categorical',
            component: 'ToggleButtonGroup',
            options: [],
          }),
        ),
      ),
    ).toMatchObject({ component: 'ToggleButtonGroup', options });
  });
});

describe('a record whose parts only mean something together', () => {
  const pattern = (regex: string, hint: string, errorMessage: string) => ({
    regex,
    hint: { en: hint },
    errorMessage: { en: errorMessage },
  });
  const withRule = (rule: unknown) => ({
    variables: { [NAME]: { name: 'name', type: 'text', validation: rule } },
  });

  it('keeps a text pattern rule whole, as one person wrote it', () => {
    const base = withRule({
      pattern: pattern('^\\d{5}$', 'Five digits', 'Enter five digits'),
    });
    // The researcher changes only the expression.
    const edited = withRule({
      pattern: pattern('^\\d{5}-\\d{4}$', 'Five digits', 'Enter five digits'),
    });
    const current = withRule({
      pattern: pattern(
        '^[A-Z]{3}$',
        'Three capital letters',
        'Enter three capital letters',
      ),
      required: true,
    });

    expect(mergeEdit(base, edited, current)).toEqual(
      withRule({
        pattern: pattern('^\\d{5}-\\d{4}$', 'Five digits', 'Enter five digits'),
        required: true,
      }),
    );
  });

  it('keeps a date picker’s settings whole, so its dates match its resolution', () => {
    const picker = (parameters: Record<string, unknown>) => ({
      variables: {
        [AGE]: {
          name: 'met_on',
          type: 'datetime',
          component: 'DatePicker',
          parameters,
        },
      },
    });
    const merged = mergeEdit(
      picker({}),
      picker({ min: '2000-01-02' }),
      picker({ type: 'year', min: '2001' }),
    );

    expect(merged).toEqual(picker({ min: '2000-01-02' }));
    expect(
      VariableSchema.safeParse(
        (merged as { variables: Record<string, unknown> }).variables[AGE],
      ).success,
    ).toBe(true);
  });

  it('keeps a collaborator’s change to a part of a date picker’s settings that the researcher left, at the same resolution', () => {
    const picker = (parameters: Record<string, unknown>) => ({
      variables: {
        [AGE]: {
          name: 'met_on',
          type: 'datetime',
          component: 'DatePicker',
          parameters,
        },
      },
    });

    expect(
      mergeEdit(
        picker({}),
        picker({ min: '2000-01-01' }),
        picker({ max: '2020-12-31' }),
      ),
    ).toEqual(picker({ min: '2000-01-01', max: '2020-12-31' }));
  });

  it('keeps the translations of a Visual Analog Scale’s labels that a collaborator added', () => {
    const scale = (parameters: Record<string, unknown>) => ({
      variables: {
        [AGE]: {
          name: 'closeness',
          type: 'scalar',
          component: 'VisualAnalogScale',
          parameters,
        },
      },
    });
    const merged = mergeEdit(
      scale({ minLabel: { en: 'Not close' }, maxLabel: { en: 'Very close' } }),
      // The researcher changes only the English minimum label.
      scale({
        minLabel: { en: 'Not at all close' },
        maxLabel: { en: 'Very close' },
      }),
      scale({
        minLabel: { en: 'Not close', es: '[es] Not close' },
        maxLabel: { en: 'Very close', es: '[es] Very close' },
      }),
    );

    expect(merged).toEqual(
      scale({
        minLabel: { en: 'Not at all close', es: '[es] Not close' },
        maxLabel: { en: 'Very close', es: '[es] Very close' },
      }),
    );
  });

  it('keeps the translations of a text pattern rule’s messages that a collaborator added, for the same expression', () => {
    const base = withRule({
      pattern: pattern('^\\d{5}$', 'Five digits', 'Enter five digits'),
    });
    // The researcher changes only the English hint.
    const edited = withRule({
      pattern: pattern('^\\d{5}$', 'A five-digit code', 'Enter five digits'),
    });
    const current = withRule({
      pattern: {
        regex: '^\\d{5}$',
        hint: { en: 'Five digits', es: '[es] Five digits' },
        errorMessage: { en: 'Enter five digits', es: '[es] Enter five digits' },
      },
    });

    expect(mergeEdit(base, edited, current)).toEqual(
      withRule({
        pattern: {
          regex: '^\\d{5}$',
          hint: { en: 'A five-digit code', es: '[es] Five digits' },
          errorMessage: {
            en: 'Enter five digits',
            es: '[es] Enter five digits',
          },
        },
      }),
    );
  });
});

describe('the values written for an attribute’s control', () => {
  const dated = (attribute: Record<string, unknown>) => ({
    variables: {
      [AGE]: { name: 'met_on', type: 'datetime', ...attribute },
    },
  });
  const savedAttribute = (merged: unknown) =>
    (merged as { variables: Record<string, unknown> }).variables[AGE];

  it('keeps the settings of the control that the researcher chose, not the old control’s that a collaborator wrote', () => {
    const merged = mergeEdit(
      dated({ component: 'DatePicker', parameters: { min: '2000-01-01' } }),
      dated({ component: 'RelativeDatePicker', parameters: { before: 30 } }),
      dated({
        component: 'DatePicker',
        parameters: { min: '2000-01-01', max: '2010-01-01' },
      }),
    );

    expect(merged).toEqual(
      dated({ component: 'RelativeDatePicker', parameters: { before: 30 } }),
    );
    expect(VariableSchema.safeParse(savedAttribute(merged)).success).toBe(true);
  });

  it('does not keep the old control’s settings where the attribute had none before the edit', () => {
    const merged = mergeEdit(
      dated({ component: 'DatePicker' }),
      dated({ component: 'RelativeDatePicker', parameters: { before: 30 } }),
      dated({ component: 'DatePicker', parameters: { max: '2010-01-01' } }),
    );

    expect(merged).toEqual(
      dated({ component: 'RelativeDatePicker', parameters: { before: 30 } }),
    );
  });

  it('does not keep the old control’s settings where the researcher wrote none for the new control', () => {
    expect(
      mergeEdit(
        dated({ component: 'DatePicker' }),
        dated({ component: 'RelativeDatePicker' }),
        dated({ component: 'DatePicker', parameters: { max: '2010-01-01' } }),
      ),
    ).toEqual(dated({ component: 'RelativeDatePicker' }));
  });

  it('keeps a collaborator’s control with its own settings, not the researcher’s settings for the old control', () => {
    const merged = mergeEdit(
      dated({ component: 'DatePicker', parameters: { min: '2000-01-01' } }),
      dated({
        component: 'DatePicker',
        parameters: { min: '2000-01-01', max: '2010-01-01' },
      }),
      dated({
        component: 'RelativeDatePicker',
        parameters: { anchor: '2020-06-01' },
      }),
    );

    expect(merged).toEqual(
      dated({
        component: 'RelativeDatePicker',
        parameters: { anchor: '2020-06-01' },
      }),
    );
    expect(VariableSchema.safeParse(savedAttribute(merged)).success).toBe(true);
  });

  // Clearing a control's last setting writes the attribute without
  // `parameters`; a setting that a collaborator added meanwhile was never
  // cleared by the researcher.
  it('keeps a collaborator’s setting where the researcher cleared the control’s only setting', () => {
    const merged = mergeEdit(
      dated({ component: 'DatePicker', parameters: { min: '2000-01-01' } }),
      dated({ component: 'DatePicker' }),
      dated({
        component: 'DatePicker',
        parameters: { min: '2000-01-01', max: '2010-01-01' },
      }),
    );

    expect(merged).toEqual(
      dated({ component: 'DatePicker', parameters: { max: '2010-01-01' } }),
    );
    expect(VariableSchema.safeParse(savedAttribute(merged)).success).toBe(true);
  });

  it('keeps a collaborator’s days where the researcher cleared a Relative Date Picker’s only setting', () => {
    expect(
      mergeEdit(
        dated({
          component: 'RelativeDatePicker',
          parameters: { anchor: '2020-06-01' },
        }),
        dated({ component: 'RelativeDatePicker' }),
        dated({
          component: 'RelativeDatePicker',
          parameters: { anchor: '2020-06-01', before: 30 },
        }),
      ),
    ).toEqual(
      dated({ component: 'RelativeDatePicker', parameters: { before: 30 } }),
    );
  });

  it('leaves no settings where the researcher cleared the only one and nobody added another', () => {
    expect(
      mergeEdit(
        dated({ component: 'DatePicker', parameters: { min: '2000-01-01' } }),
        dated({ component: 'DatePicker' }),
        dated({ component: 'DatePicker', parameters: { min: '2000-01-01' } }),
      ),
    ).toEqual(dated({ component: 'DatePicker' }));
  });

  it('does not keep a collaborator’s date written at another resolution where the researcher cleared the only setting', () => {
    expect(
      mergeEdit(
        dated({ component: 'DatePicker', parameters: { min: '2000-01-01' } }),
        dated({ component: 'DatePicker' }),
        dated({
          component: 'DatePicker',
          parameters: { type: 'year', max: '2010' },
        }),
      ),
    ).toEqual(dated({ component: 'DatePicker' }));
  });

  it('keeps a Boolean Choice’s answers that the researcher wrote, where a collaborator chose a switch before the researcher chose the choice', () => {
    const answers = [
      { label: { en: 'Yes' }, value: true },
      { label: { en: 'No' }, value: false },
    ];
    const answered = (attribute: Record<string, unknown>) => ({
      variables: { [AGE]: { name: 'smokes', type: 'boolean', ...attribute } },
    });
    const merged = mergeEdit(
      answered({ component: 'Toggle' }),
      answered({ component: 'Boolean', options: answers }),
      answered({ component: 'Toggle' }),
    );

    expect(merged).toEqual(
      answered({ component: 'Boolean', options: answers }),
    );
  });
});

describe('codebookWithStaged', () => {
  const SOCIOGRAM = testVariableId('sociogram layout');
  const MAP = testVariableId('map layout');
  const layoutSection = (layoutId: string) =>
    sectionId({ kind: 'codebookLayout', layoutId });

  it('shows a layout the stage created beside the layouts the codebook has', () => {
    const codebook = {
      node: { [testTypeId('person')]: person() },
      layouts: { [SOCIOGRAM]: { name: 'sociogram' } },
    };
    expect(
      codebookWithStaged(codebook, {
        [layoutSection(MAP)]: { base: null, edited: { name: 'map' } },
      }).layouts,
    ).toEqual({ [SOCIOGRAM]: { name: 'sociogram' }, [MAP]: { name: 'map' } });
  });

  it('shows a layout the stage renamed, and keeps the layouts a stage left alone', () => {
    const codebook = { layouts: { [SOCIOGRAM]: { name: 'sociogram' } } };
    expect(
      codebookWithStaged(codebook, {
        [layoutSection(SOCIOGRAM)]: {
          base: { name: 'sociogram' },
          edited: { name: 'positions' },
        },
      }).layouts,
    ).toEqual({ [SOCIOGRAM]: { name: 'positions' } });
    expect(
      codebookWithStaged(
        { ...codebook, node: { [testTypeId('person')]: person() } },
        { [PERSON]: { base: person(), edited: person({ required: true }) } },
      ).layouts,
    ).toEqual(codebook.layouts);
  });

  it('adds no layouts to a codebook that has none and stages none', () => {
    expect(
      codebookWithStaged(
        { node: { [testTypeId('person')]: person() } },
        { [PERSON]: { base: person(), edited: person({ required: true }) } },
      ),
    ).not.toHaveProperty('layouts');
  });

  it('keeps an empty layouts record that the codebook has', () => {
    const staged = codebookWithStaged(
      { node: { [testTypeId('person')]: person() }, layouts: {} },
      { [PERSON]: { base: person(), edited: person({ required: true }) } },
    );
    // The staged edit is applied, so the codebook was rebuilt rather than
    // returned as it came.
    expect(staged.node?.[testTypeId('person')]).toEqual(
      person({ required: true }),
    );
    expect(staged).toHaveProperty('layouts', {});
  });
});

describe('the interview, whose section is absent while it is empty', () => {
  const INTERVIEW = sectionId({ kind: 'codebookInterview' });
  const total = { dynamicAttributes: { a: { name: 'total' } } };
  const both = {
    dynamicAttributes: { a: { name: 'total' }, b: { name: 'mean' } },
  };

  it('is added to the codebook by a staged dynamic attribute, and removed with the last', () => {
    expect(
      codebookWithStaged({}, { [INTERVIEW]: { base: null, edited: total } }),
    ).toHaveProperty('interview', total);
    expect(
      codebookWithStaged(
        { interview: total },
        { [INTERVIEW]: { base: total, edited: {} } },
      ).interview,
    ).toBeUndefined();
  });

  it('keeps a staged addition when a collaborator removed the rest of the section', () => {
    expect(
      overlaySections({ [INTERVIEW]: { base: total, edited: both } }, {})[
        INTERVIEW
      ],
    ).toEqual({ dynamicAttributes: { b: { name: 'mean' } } });
  });

  it('is not staged by an edit that leaves it empty', () => {
    expect(
      stageSectionChange(NOTHING_STAGED, INTERVIEW, undefined, () => ({}), {}),
    ).toEqual(NOTHING_STAGED);
  });
});

describe('protocolSections', () => {
  it('splits the interview into a section of its own', () => {
    const interview = { dynamicAttributes: { a: { name: 'total' } } };
    expect(
      protocolSections({ codebook: { interview }, stages: [] }).get(
        sectionId({ kind: 'codebookInterview' }),
      ),
    ).toEqual(interview);
  });

  it('splits each layout into a section of its own', () => {
    const layoutId = testVariableId('sociogram layout');
    const sections = protocolSections({
      codebook: { layouts: { [layoutId]: { name: 'sociogram' } } },
      stages: [],
    });
    expect(
      sections.get(sectionId({ kind: 'codebookLayout', layoutId })),
    ).toEqual({ name: 'sociogram' });
  });
});
