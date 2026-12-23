import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { VARIABLE_TYPE_VALIDATIONS } from '@codaco/protocol-validation';

import { enIntl } from '../../../testing/i18n.ts';
import {
  getValidationLabel,
  type ValidationMap,
} from '../../variableValidation.ts';
import VariableValidationEditor from '../VariableValidationEditor.tsx';

/**
 * An expression that Unicode mode refuses, for which the part that it refuses
 * is treated as not found, since no expression is known for which the
 * locator cannot find it.
 */
const PART_NOT_FOUND = String.raw`^\@$`;

vi.mock('../../unicodeModeFault.ts', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../unicodeModeFault.ts')>();
  return {
    ...actual,
    unicodeModeRefusedPart: (source: string) =>
      source === PART_NOT_FOUND
        ? undefined
        : actual.unicodeModeRefusedPart(source),
  };
});

/** The guidance under the box in which a pattern's expression is typed. */
const REGEX_GUIDANCE =
  'The answer must contain a match for this expression. To match the whole answer, start the expression with ^ and end it with $.';

const NOT_VALID_IN_UNICODE_MODE =
  'Network Canvas reads every regular expression in Unicode mode, and this one is not valid in that mode.';
const SEE_FIELD_VALIDATION =
  'To learn more, see "Text Field Validation" on the "Field Validation" page of the Network Canvas documentation.';

/** The refusal of an expression whose first part refused in Unicode mode is `part`. */
const refusedPart = (part: string): string =>
  `${NOT_VALID_IN_UNICODE_MODE} The first part of the expression that Unicode mode does not accept is "${part}". ${SEE_FIELD_VALIDATION}`;

/** A rule checkbox's name: the text of the element that labels it. */
const accessibleName = (element: Element): string =>
  document.getElementById(element.getAttribute('aria-labelledby') ?? '')
    ?.textContent ?? '';

const variables = {
  age: { name: 'Age', type: 'number', component: 'Number' },
  height: { name: 'Height', type: 'number', component: 'Number' },
  nickname: { name: 'Nickname', type: 'text', component: 'Text' },
};

describe('VariableValidationEditor', () => {
  it('preserves a cleared numeric rule as an incomplete null draft', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(
      <VariableValidationEditor
        entity="node"
        variableType="number"
        currentVariableId="age"
        allVariables={variables}
        value={{}}
        onChange={onChange}
      />,
    );

    await user.click(screen.getByRole('checkbox', { name: 'Minimum value' }));
    expect(onChange).toHaveBeenLastCalledWith({ minValue: 0 });

    rerender(
      <VariableValidationEditor
        entity="node"
        variableType="number"
        currentVariableId="age"
        allVariables={variables}
        value={{ minValue: 0 }}
        onChange={onChange}
      />,
    );
    await user.clear(screen.getByRole('spinbutton', { name: 'Minimum value' }));
    // Typing is held as a draft, so nothing has been written yet — the box is
    // empty on screen and the rule still carries the number it had.
    expect(onChange).toHaveBeenLastCalledWith({ minValue: 0 });
    await user.tab();

    expect(onChange).toHaveBeenLastCalledWith({ minValue: null });
    rerender(
      <VariableValidationEditor
        entity="node"
        variableType="number"
        currentVariableId="age"
        allVariables={variables}
        value={{ minValue: null }}
        onChange={onChange}
      />,
    );
    expect(
      screen.getByRole('spinbutton', { name: 'Minimum value' }),
    ).toHaveAccessibleDescription(
      'Enter a value for "Minimum value", or uncheck the rule.',
    );
  });

  // A rule switched on starts at a value that the rules already set accept,
  // where one exists, so that nothing is refused before anything is typed.
  it.each<{
    what: string;
    variableType: string;
    variable: Readonly<Record<string, unknown>>;
    others: Readonly<Record<string, unknown>>;
    value: ValidationMap;
    rule: string;
    written: ValidationMap;
  }>([
    {
      what: 'a maximum length with the email address rule',
      variableType: 'text',
      variable: { name: 'Contact', type: 'text', component: 'Text' },
      others: {},
      value: { email: true },
      rule: 'Maximum text length',
      written: { email: true, maxLength: 6 },
    },
    {
      what: 'a maximum length above a minimum length shorter than an email address',
      variableType: 'text',
      variable: { name: 'Contact', type: 'text', component: 'Text' },
      others: {},
      value: { email: true, minLength: 3 },
      rule: 'Maximum text length',
      written: { email: true, minLength: 3, maxLength: 6 },
    },
    {
      what: 'a maximum length of a required answer with a minimum length of 0',
      variableType: 'text',
      variable: { name: 'Contact', type: 'text', component: 'Text' },
      others: {},
      value: { required: true, minLength: 0 },
      rule: 'Maximum text length',
      written: { required: true, minLength: 0, maxLength: 1 },
    },
    {
      what: 'a minimum number of selections below a maximum above the number of options',
      variableType: 'categorical',
      variable: {
        name: 'Pets',
        type: 'categorical',
        component: 'CheckboxGroup',
        options: [
          { label: 'Cat', value: 'cat' },
          { label: 'Dog', value: 'dog' },
          { label: 'Fish', value: 'fish' },
        ],
      },
      others: {},
      value: { maxSelected: 5 },
      rule: 'Minimum number selected',
      written: { maxSelected: 5, minSelected: 3 },
    },
    {
      what: 'a maximum value of a number greater than one at least 10',
      variableType: 'number',
      variable: { name: 'Age', type: 'number', component: 'Number' },
      others: {
        height: {
          name: 'Height',
          type: 'number',
          component: 'Number',
          validation: { minValue: 10 },
        },
      },
      value: { greaterThanVariable: 'height' },
      rule: 'Maximum value',
      written: { greaterThanVariable: 'height', maxValue: 11 },
    },
    // One away from a decimal, at the decimal's own places: 3.14 + 1 is
    // 4.140000000000001 in binary floating point, which the interview would
    // show to the participant and step by 1e-15.
    {
      what: 'a maximum value of a number greater than one at least 3.14',
      variableType: 'number',
      variable: { name: 'Age', type: 'number', component: 'Number' },
      others: {
        height: {
          name: 'Height',
          type: 'number',
          component: 'Number',
          validation: { minValue: 3.14 },
        },
      },
      value: { greaterThanVariable: 'height' },
      rule: 'Maximum value',
      written: { greaterThanVariable: 'height', maxValue: 4.14 },
    },
    {
      what: 'a minimum value of a number less than one at most -3.03',
      variableType: 'number',
      variable: { name: 'Age', type: 'number', component: 'Number' },
      others: {
        height: {
          name: 'Height',
          type: 'number',
          component: 'Number',
          validation: { maxValue: -3.03 },
        },
      },
      value: { lessThanVariable: 'height' },
      rule: 'Minimum value',
      written: { lessThanVariable: 'height', minValue: -4.03 },
    },
  ])(
    'starts $what at a value that the other rules accept',
    async ({ variableType, variable, others, value, rule, written }) => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      render(
        <VariableValidationEditor
          entity="node"
          variableType={variableType}
          currentVariableId="contact"
          allVariables={{ contact: variable, ...others }}
          value={value}
          onChange={onChange}
        />,
      );

      await user.click(screen.getByRole('checkbox', { name: rule }));

      expect(onChange).toHaveBeenLastCalledWith(written);
    },
  );

  it('starts a rule switched on at its default where the other rules accept it', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <VariableValidationEditor
        entity="node"
        variableType="text"
        currentVariableId="nickname"
        allVariables={variables}
        value={{}}
        onChange={onChange}
      />,
    );

    await user.click(
      screen.getByRole('checkbox', { name: 'Maximum text length' }),
    );

    expect(onChange).toHaveBeenLastCalledWith({ maxLength: 1 });
  });

  it('reports a deleted comparison target once, through the attribute picker', () => {
    render(
      <VariableValidationEditor
        entity="node"
        variableType="number"
        currentVariableId="age"
        allVariables={variables}
        value={{ lessThanVariable: 'deleted-height' }}
        onChange={() => undefined}
      />,
    );

    const target = screen.getByRole('combobox', {
      name: /^Less than another attribute/,
    });
    expect(target).toHaveAccessibleDescription(
      expect.stringContaining(
        'This attribute is not available here. Choose another one.',
      ),
    );
    // Said by the picker alone: no second sentence on the row, and no entry
    // standing in for the attribute.
    expect(
      screen.getAllByText(
        'This attribute is not available here. Choose another one.',
      ),
    ).toHaveLength(1);
    expect(
      screen.queryByText('The selected comparison attribute no longer exists.'),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Deleted attribute/)).not.toBeInTheDocument();
  });

  it('chooses a comparison target from the attribute picker, among attributes of the same type', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(
      <VariableValidationEditor
        entity="node"
        variableType="number"
        currentVariableId="age"
        allVariables={variables}
        value={{ lessThanVariable: null }}
        onChange={onChange}
      />,
    );

    await user.click(
      screen.getByRole('combobox', { name: /^Less than another attribute/ }),
    );
    const listbox = await screen.findByRole('listbox');
    expect(
      within(listbox).getByRole('option', { name: /Height/ }),
    ).toBeVisible();
    // Another type, and the attribute itself, are not offered.
    expect(
      within(listbox).queryByRole('option', { name: /Nickname/ }),
    ).not.toBeInTheDocument();
    expect(
      within(listbox).queryByRole('option', { name: /^Age/ }),
    ).not.toBeInTheDocument();
    await user.click(within(listbox).getByRole('option', { name: /Height/ }));
    expect(onChange).toHaveBeenLastCalledWith({ lessThanVariable: 'height' });

    rerender(
      <VariableValidationEditor
        entity="ego"
        variableType="number"
        currentVariableId="age"
        allVariables={variables}
        value={{}}
        onChange={() => undefined}
      />,
    );
    expect(
      screen.queryByRole('checkbox', { name: 'Must be unique' }),
    ).not.toBeInTheDocument();
  });

  /**
   * A target that would make the rules impossible to satisfy is still listed,
   * with the reason, rather than hidden: the researcher looking for it learns
   * why they cannot have it. Choosing it changes nothing.
   */
  it('lists a contradicting target as unavailable, with the reason', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <VariableValidationEditor
        entity="node"
        variableType="number"
        currentVariableId="age"
        allVariables={{
          ...variables,
          // Pinned at most 1, so Age (at least 100) can never be less than it.
          ceiling: {
            name: 'Ceiling',
            type: 'number',
            component: 'Number',
            validation: { maxValue: 1 },
          },
        }}
        value={{ minValue: 100, lessThanVariable: null }}
        onChange={onChange}
      />,
    );

    await user.click(
      screen.getByRole('combobox', { name: /^Less than another attribute/ }),
    );
    const listbox = await screen.findByRole('listbox');
    const ceiling = within(listbox).getByRole('option', { name: /Ceiling/ });
    expect(ceiling).toHaveAttribute('aria-disabled', 'true');
    expect(
      within(listbox).getByRole('option', { name: /Height/ }),
    ).not.toHaveAttribute('aria-disabled', 'true');
    await user.click(ceiling);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('draws every rule as a checkbox, with its value box disabled until it is checked', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <VariableValidationEditor
        entity="node"
        variableType="number"
        currentVariableId="age"
        allVariables={variables}
        value={{}}
        onChange={onChange}
      />,
    );

    expect(screen.queryAllByRole('switch')).toHaveLength(0);
    const box = screen.getByRole('spinbutton', { name: 'Minimum value' });
    expect(box).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'Minimum value' }));
    expect(onChange).toHaveBeenLastCalledWith({ minValue: 0 });
  });

  it.each([
    ['node', 'text'],
    ['node', 'number'],
    ['node', 'datetime'],
    ['node', 'boolean'],
    ['node', 'ordinal'],
    ['node', 'categorical'],
    ['node', 'scalar'],
    ['ego', 'number'],
  ] as const)(
    'lists the %s %s rules in the order the schema gives them',
    (entity, variableType) => {
      // Every comparison is on, so a comparison row is drawn even where there
      // is no other attribute to choose.
      const comparisons = Object.fromEntries(
        Object.keys(VARIABLE_TYPE_VALIDATIONS[variableType])
          .filter(
            (rule) =>
              rule.endsWith('Variable') ||
              rule === 'sameAs' ||
              rule === 'differentFrom',
          )
          .map((rule) => [rule, null]),
      );
      render(
        <VariableValidationEditor
          entity={entity}
          variableType={variableType}
          currentVariableId="subject"
          allVariables={{}}
          value={comparisons}
          onChange={() => undefined}
        />,
      );

      const expected = Object.keys(VARIABLE_TYPE_VALIDATIONS[variableType])
        .filter((rule) => entity !== 'ego' || rule !== 'unique')
        .map((rule) => getValidationLabel(rule, enIntl));
      expect(
        screen.getAllByRole('checkbox').map((box) => accessibleName(box)),
      ).toEqual(expected);
    },
  );

  it('offers the email and regular expression rules for a text attribute, and writes a whole pattern', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(
      <VariableValidationEditor
        entity="node"
        variableType="text"
        currentVariableId="nickname"
        allVariables={variables}
        value={{}}
        onChange={onChange}
      />,
    );

    await user.click(
      screen.getByRole('checkbox', { name: 'Must be a valid email address' }),
    );
    expect(onChange).toHaveBeenLastCalledWith({ email: true });

    await user.click(
      screen.getByRole('checkbox', { name: 'Must match a regular expression' }),
    );
    expect(onChange).toHaveBeenLastCalledWith({ pattern: null });
    rerender(
      <VariableValidationEditor
        entity="node"
        variableType="text"
        currentVariableId="nickname"
        allVariables={variables}
        value={{ pattern: null }}
        onChange={onChange}
      />,
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Regular expression' }),
      // `[[` is how user-event types one `[`.
      '[[',
    );
    expect(onChange).toHaveBeenLastCalledWith({ pattern: { regex: '[' } });
    rerender(
      <VariableValidationEditor
        entity="node"
        variableType="text"
        currentVariableId="nickname"
        allVariables={variables}
        value={{ pattern: { regex: '[' } }}
        onChange={onChange}
      />,
    );
    expect(
      screen.getByRole('textbox', { name: 'Regular expression' }),
    ).toHaveAccessibleDescription(
      `${REGEX_GUIDANCE} This is not a valid regular expression.`,
    );
  });

  // Every reader compiles the expression in Unicode mode, which refuses some
  // expressions that a browser's console and most online testers accept. The
  // refusal quotes the first part that Unicode mode refuses
  // (`unicodeModeRefusedPart`) where that part is found, and points to the
  // documentation.
  it.each([
    {
      regex: String.raw`^\d{3}\-\d{4}$`,
      refusal: refusedPart(String.raw`\-`),
    },
    {
      regex: String.raw`^[\w-\.]+@([\w-]+\.)+[\w-]{2,4}$`,
      refusal: refusedPart(String.raw`\w-\.`),
    },
    {
      regex: String.raw`^[\w\-\.]+@([\w-]+\.)+[\w-]{2,4}$`,
      refusal: undefined,
    },
    { regex: String.raw`^{[0-9]+}$`, refusal: refusedPart('{') },
    { regex: String.raw`^[^]]+$`, refusal: refusedPart(']') },
    { regex: String.raw`\A[a-z]+\z`, refusal: refusedPart(String.raw`\A`) },
    { regex: String.raw`^\p{Foo}$`, refusal: refusedPart(String.raw`\p{Foo}`) },
    {
      regex: '[\u{1F600}-\\uFFFF]',
      refusal: refusedPart('\u{1F600}-\\uFFFF'),
    },
    {
      regex: PART_NOT_FOUND,
      refusal: `${NOT_VALID_IN_UNICODE_MODE} ${SEE_FIELD_VALIDATION}`,
    },
    { regex: '[', refusal: 'This is not a valid regular expression.' },
    { regex: String.raw`^\d{3}-\d{4}$`, refusal: undefined },
  ])('refuses $regex with the reason', ({ regex, refusal }) => {
    render(
      <VariableValidationEditor
        entity="node"
        variableType="text"
        currentVariableId="phone"
        allVariables={{ phone: { name: 'Phone', type: 'text' } }}
        value={{
          pattern: {
            regex,
            hint: { 'en-US': 'A phone number' },
            errorMessage: { 'en-US': 'Not a phone number' },
          },
        }}
        onChange={() => undefined}
      />,
    );

    // Said under the box that the expression is typed in, which it marks as
    // invalid: under the rule, it would come after the hint and the error
    // message, out of view in a field's settings popover.
    const box = screen.getByRole('textbox', { name: 'Regular expression' });
    expect(
      screen.getByRole('checkbox', { name: 'Must match a regular expression' }),
    ).not.toHaveAccessibleDescription();
    if (refusal === undefined) {
      expect(box).not.toHaveAttribute('aria-invalid');
      expect(box).toHaveAccessibleDescription(REGEX_GUIDANCE);
      return;
    }
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(box).toHaveAccessibleDescription(`${REGEX_GUIDANCE} ${refusal}`);
    const shown = screen.getByText(refusal);
    expect(
      shown.compareDocumentPosition(
        screen.getByRole('textbox', { name: 'Hint' }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  // What is wrong with the rule as a whole is said under its row, which it
  // describes, before the boxes that the rule asks for: after them, it would
  // be out of view in a field's settings popover.
  it('says what is wrong with a text pattern rule above its boxes', () => {
    render(
      <VariableValidationEditor
        entity="node"
        variableType="text"
        currentVariableId="phone"
        allVariables={{ phone: { name: 'Phone', type: 'text' } }}
        value={{ pattern: { regex: '^a' } }}
        onChange={() => undefined}
        aria-invalid
      />,
    );

    const refusal =
      'Enter the regular expression, the hint and the error message for "Must match a regular expression", or uncheck the rule.';
    expect(
      screen.getByRole('checkbox', { name: 'Must match a regular expression' }),
    ).toHaveAccessibleDescription(refusal);
    expect(
      screen
        .getByText(refusal)
        .compareDocumentPosition(
          screen.getByRole('textbox', { name: 'Regular expression' }),
        ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('says, for a date collected by year, which dates the participant can choose without an earliest or a latest date', () => {
    render(
      <VariableValidationEditor
        entity="node"
        variableType="datetime"
        currentVariableId="met"
        allVariables={{
          met: { name: 'Met', type: 'datetime', component: 'DatePicker' },
        }}
        value={{}}
        onChange={() => undefined}
        dateBounds={{
          resolution: 'year',
          min: undefined,
          max: undefined,
          issues: {},
          onChange: () => undefined,
        }}
      />,
    );

    // Named as the participant's list, not "the list": the rules beside them
    // are a list too.
    expect(
      screen.getByText(
        'Without an earliest date, the list of years that the participant chooses from starts in 1920.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Without a latest date, the participant cannot choose a date after the date of the interview.',
      ),
    ).toBeInTheDocument();
  });

  // shared-consts `datePickerWindows` moves an end that is not set past the
  // date set for the other end, where that date already lies past the
  // default: the default is then not where the participant's list ends. A
  // row says what removing its own date would do, so a row whose date is set
  // says nothing either where the other date would move its end.
  it.each([
    {
      bounds: { min: '2999', max: '3000' },
      shown:
        'Without an earliest date, the list of years that the participant chooses from starts in 1920.',
      hidden:
        'Without a latest date, the participant cannot choose a date after the date of the interview.',
    },
    {
      bounds: { min: '1850', max: '1900' },
      shown:
        'Without a latest date, the participant cannot choose a date after the date of the interview.',
      hidden:
        'Without an earliest date, the list of years that the participant chooses from starts in 1920.',
    },
    {
      bounds: { min: '2999', max: undefined },
      shown:
        'Without an earliest date, the list of years that the participant chooses from starts in 1920.',
      hidden:
        'Without a latest date, the participant cannot choose a date after the date of the interview.',
    },
    {
      bounds: { min: undefined, max: '1900' },
      shown:
        'Without a latest date, the participant cannot choose a date after the date of the interview.',
      hidden:
        'Without an earliest date, the list of years that the participant chooses from starts in 1920.',
    },
  ])(
    'says nothing of a default that the other date moves ($bounds.min to $bounds.max)',
    ({ bounds, shown, hidden }) => {
      render(
        <VariableValidationEditor
          entity="node"
          variableType="datetime"
          currentVariableId="met"
          allVariables={{
            met: { name: 'Met', type: 'datetime', component: 'DatePicker' },
          }}
          value={{}}
          onChange={() => undefined}
          dateBounds={{
            resolution: 'year',
            ...bounds,
            issues: {},
            onChange: () => undefined,
          }}
        />,
      );

      expect(screen.getByText(shown)).toBeInTheDocument();
      expect(screen.queryByText(hidden)).not.toBeInTheDocument();
    },
  );

  it('draws the earliest and latest dates after Required, and hands each change to the host', async () => {
    const user = userEvent.setup();
    const onBound = vi.fn();
    const dateVariables = {
      met: { name: 'Met', type: 'datetime', component: 'DatePicker' },
    };
    const { rerender } = render(
      <VariableValidationEditor
        entity="node"
        variableType="datetime"
        currentVariableId="met"
        allVariables={dateVariables}
        value={{}}
        onChange={() => undefined}
        dateBounds={{
          resolution: 'full',
          min: undefined,
          max: undefined,
          issues: {},
          onChange: onBound,
        }}
      />,
    );

    const names = screen
      .getAllByRole('checkbox')
      .map((box) => accessibleName(box));
    expect(names.slice(0, 3)).toEqual([
      'Required',
      'Earliest date',
      'Latest date',
    ]);

    await user.click(screen.getByRole('checkbox', { name: 'Earliest date' }));
    const earliest = document.querySelector<HTMLInputElement>(
      'input[name="validation-value-earliestDate"]',
    );
    if (earliest === null) throw new Error('no earliest date box');
    expect(earliest).toBeEnabled();
    await user.type(earliest, '2020-01-01');
    expect(onBound).toHaveBeenLastCalledWith('min', '2020-01-01');

    rerender(
      <VariableValidationEditor
        entity="node"
        variableType="datetime"
        currentVariableId="met"
        allVariables={dateVariables}
        value={{}}
        onChange={() => undefined}
        dateBounds={{
          resolution: 'full',
          min: '2020-01-01',
          max: undefined,
          issues: {},
          onChange: onBound,
        }}
      />,
    );
    await user.click(screen.getByRole('checkbox', { name: 'Earliest date' }));
    expect(onBound).toHaveBeenLastCalledWith('min', undefined);

    rerender(
      <VariableValidationEditor
        entity="node"
        variableType="datetime"
        currentVariableId="met"
        allVariables={dateVariables}
        value={{}}
        onChange={() => undefined}
      />,
    );
    expect(
      screen.queryByRole('checkbox', { name: 'Earliest date' }),
    ).not.toBeInTheDocument();
  });

  /**
   * `aria-invalid` says the field refuses this rule map; it does not say the
   * field is stating a sentence about it. A host may mark the control invalid
   * for the outline and for `focusFirstError` and state nothing, and standing
   * the editor down for that would leave a researcher with no sentence at all.
   */
  it('names every unanswered rule as soon as the host refuses the map', () => {
    render(
      <VariableValidationEditor
        entity="node"
        variableType="number"
        currentVariableId="age"
        allVariables={variables}
        value={{ minValue: null }}
        onChange={() => undefined}
        aria-invalid
      />,
    );

    expect(
      screen.getByRole('spinbutton', { name: 'Minimum value' }),
    ).toHaveAccessibleDescription(
      'Enter a value for "Minimum value", or uncheck the rule.',
    );
  });

  /**
   * And until then it says nothing: naming a rule as unanswered the instant it
   * is switched on scolds the researcher before they have been near its value
   * control.
   */
  it('says nothing about a rule switched on and not yet answered', async () => {
    const user = userEvent.setup();
    render(
      <VariableValidationEditor
        entity="node"
        variableType="number"
        currentVariableId="age"
        allVariables={variables}
        value={{ minValue: null }}
        onChange={() => undefined}
      />,
    );

    const box = screen.getByRole('spinbutton', { name: 'Minimum value' });
    expect(box).not.toHaveAccessibleDescription(
      'Enter a value for "Minimum value", or uncheck the rule.',
    );

    // Leaving the box empty is the act that reveals it.
    await user.click(box);
    await user.tab();
    expect(box).toHaveAccessibleDescription(
      'Enter a value for "Minimum value", or uncheck the rule.',
    );
  });

  /**
   * The editor states no verdict of its own over the whole map: each row says
   * what is wrong with itself, and the sentence about the map as a whole is
   * the mounting field's, in its own error region. The editor's root carries
   * both the refusal mark and the reference to that region, so everything that
   * finds a refused control by `aria-invalid` finds the sentence with it.
   */
  it('passes the field’s own error region through on the refused root', () => {
    const { container } = render(
      <>
        <p id="host-error">The rules contradict each other.</p>
        <VariableValidationEditor
          entity="node"
          variableType="number"
          currentVariableId="age"
          allVariables={variables}
          value={{ required: true }}
          onChange={() => undefined}
          aria-invalid
          aria-describedby="host-error"
        />
      </>,
    );

    expect(
      container.querySelector('[aria-invalid="true"]'),
    ).toHaveAccessibleDescription('The rules contradict each other.');
  });

  /**
   * A comparison rule that has no other attribute to name is listed, but its
   * checkbox and its attribute picker are disabled, with no explanation.
   */
  it('lists the comparison rules as disabled when there is no other attribute of the type', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <VariableValidationEditor
        entity="node"
        variableType="text"
        currentVariableId="nickname"
        allVariables={variables}
        value={{}}
        onChange={onChange}
      />,
    );

    for (const name of [
      'Must have a different value than another attribute',
      'Must have the same value as another attribute',
    ]) {
      const checkbox = screen.getByRole('checkbox', { name });
      expect(checkbox).toHaveAttribute('aria-disabled', 'true');
      expect(checkbox).not.toHaveAccessibleDescription();
      await user.click(checkbox);
      expect(checkbox).not.toBeChecked();
      expect(
        screen.getByRole('combobox', { name: new RegExp(`^${name}`) }),
      ).toHaveAttribute('aria-disabled', 'true');
    }
    expect(onChange).not.toHaveBeenCalled();
  });

  /**
   * There IS something of the same kind to compare against, and none of it
   * could satisfy the rule as the rest of the map stands: the rule says so.
   */
  it('says why a comparison cannot be switched on when every attribute would contradict it', () => {
    render(
      <VariableValidationEditor
        entity="node"
        variableType="number"
        currentVariableId="age"
        allVariables={{
          age: { name: 'Age', type: 'number', component: 'Number' },
          // The same kind, so there is a candidate — and pinned below the
          // floor this attribute already carries, so nothing can equal it.
          height: {
            name: 'Height',
            type: 'number',
            component: 'Number',
            validation: { maxValue: 1 },
          },
        }}
        value={{ minValue: 100 }}
        onChange={() => undefined}
      />,
    );

    expect(
      screen.getByRole('checkbox', {
        name: 'Must have the same value as another attribute',
      }),
    ).toHaveAccessibleDescription(
      'Every comparable attribute would make this rule impossible to satisfy.',
    );
  });

  /**
   * Architect warns under "must be unique" when the attribute offers too few
   * answers for every network member to hold a different one
   * (`Validations/Validations.tsx`'s `uniqueValueCount`), because the preview
   * then refuses to generate data for the stage.
   */
  it('warns when too few answers exist for a unique rule, while the rule is on', () => {
    const { rerender } = render(
      <VariableValidationEditor
        entity="node"
        variableType="ordinal"
        currentVariableId="rank"
        allVariables={{
          rank: {
            name: 'Rank',
            type: 'ordinal',
            options: [
              { label: 'First', value: 1 },
              { label: 'Second', value: 2 },
            ],
          },
        }}
        value={{}}
        onChange={() => undefined}
      />,
    );

    expect(
      screen.getByRole('checkbox', { name: 'Must be unique' }),
    ).not.toHaveAccessibleDescription();

    rerender(
      <VariableValidationEditor
        entity="node"
        variableType="ordinal"
        currentVariableId="rank"
        allVariables={{
          rank: {
            name: 'Rank',
            type: 'ordinal',
            options: [
              { label: 'First', value: 1 },
              { label: 'Second', value: 2 },
            ],
          },
        }}
        value={{ unique: true }}
        onChange={() => undefined}
      />,
    );

    expect(
      screen.getByRole('checkbox', { name: 'Must be unique' }),
    ).toHaveAccessibleDescription(
      'This attribute has only 2 possible values. While ‘Must be unique’ is checked, the preview cannot generate example data if more than 2 nodes or edges could have an answer.',
    );
  });

  /**
   * Guidance a host supplies for a rule is read on that rule's row, and not on
   * its neighbours, whether the rule is switched on or off: what applies while
   * a rule is off is what a host usually has to say.
   */
  it('says a host’s guidance beneath the rule it names, switched on or off', () => {
    const ruleHints = { minLength: 'Defaults to 8 if no minimum is set.' };
    const { rerender } = render(
      <VariableValidationEditor
        entity="node"
        variableType="text"
        currentVariableId="nickname"
        allVariables={variables}
        value={{}}
        onChange={() => undefined}
        ruleHints={ruleHints}
      />,
    );

    expect(
      screen.getByRole('checkbox', { name: 'Minimum text length' }),
    ).toHaveAccessibleDescription('Defaults to 8 if no minimum is set.');
    expect(
      screen.getByRole('checkbox', { name: 'Maximum text length' }),
    ).toHaveAccessibleDescription('');

    rerender(
      <VariableValidationEditor
        entity="node"
        variableType="text"
        currentVariableId="nickname"
        allVariables={variables}
        value={{ minLength: 4 }}
        onChange={() => undefined}
        ruleHints={ruleHints}
      />,
    );

    expect(
      screen.getByRole('spinbutton', { name: 'Minimum text length' }),
    ).toHaveAccessibleDescription('Defaults to 8 if no minimum is set.');
  });

  /**
   * A rule the host's stage makes meaningless cannot be switched on, and says
   * why; one already on (set where the attribute is used elsewhere) can still
   * be switched off.
   */
  it('refuses to switch on a rule the host rules out, and lets it be switched off', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const unavailableRules = { required: 'The stage always records one.' };
    const { rerender } = render(
      <VariableValidationEditor
        entity="node"
        variableType="text"
        currentVariableId="nickname"
        allVariables={variables}
        value={{}}
        onChange={onChange}
        unavailableRules={unavailableRules}
      />,
    );

    const required = screen.getByRole('checkbox', { name: 'Required' });
    expect(required).toHaveAttribute('aria-disabled', 'true');
    expect(required).toHaveAccessibleDescription(
      'The stage always records one.',
    );
    await user.click(required);
    expect(onChange).not.toHaveBeenCalled();
    expect(
      screen.getByRole('checkbox', { name: 'Minimum text length' }),
    ).not.toHaveAttribute('aria-disabled');

    rerender(
      <VariableValidationEditor
        entity="node"
        variableType="text"
        currentVariableId="nickname"
        allVariables={variables}
        value={{ required: true }}
        onChange={onChange}
        unavailableRules={unavailableRules}
      />,
    );
    const standing = screen.getByRole('checkbox', { name: 'Required' });
    expect(standing).not.toHaveAttribute('aria-disabled');
    expect(standing).toHaveAccessibleDescription(
      'The stage always records one.',
    );
    await user.click(standing);
    expect(onChange).toHaveBeenLastCalledWith({});
  });

  /** The editor knows something a host cannot: that the rule cannot be met. */
  it('keeps its own explanation of a rule over a host’s guidance for it', () => {
    render(
      <VariableValidationEditor
        entity="node"
        variableType="number"
        currentVariableId="age"
        allVariables={{
          age: { name: 'Age', type: 'number', component: 'Number' },
          height: {
            name: 'Height',
            type: 'number',
            component: 'Number',
            validation: { maxValue: 1 },
          },
        }}
        value={{ minValue: 100 }}
        onChange={() => undefined}
        ruleHints={{ sameAs: 'Guidance the host wrote.' }}
      />,
    );

    expect(
      screen.getByRole('checkbox', {
        name: 'Must have the same value as another attribute',
      }),
    ).toHaveAccessibleDescription(
      'Every comparable attribute would make this rule impossible to satisfy.',
    );
  });

  /** A pair of bounds nothing can satisfy is stated on the row that made it. */
  it('states a contradiction on the rule that carries it', () => {
    render(
      <VariableValidationEditor
        entity="node"
        variableType="number"
        currentVariableId="age"
        allVariables={variables}
        value={{ minValue: 10, maxValue: 2 }}
        onChange={() => undefined}
      />,
    );

    expect(
      screen.getByRole('spinbutton', { name: 'Maximum value' }),
    ).toHaveAccessibleDescription(
      'The minimum and maximum rules for Age leave no permitted answer. Adjust the bounds or the required-answer rule.',
    );
  });

  it('is fully read-only when the host cannot edit the section', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <VariableValidationEditor
        entity="node"
        variableType="number"
        currentVariableId="age"
        allVariables={variables}
        value={{ required: true }}
        onChange={onChange}
        readOnly
      />,
    );

    const required = screen.getByRole('checkbox', { name: 'Required' });
    expect(required).toHaveAttribute('aria-readonly', 'true');
    await user.click(required);
    expect(onChange).not.toHaveBeenCalled();
  });

  /**
   * Architect gives every rule value a stepper pair named for the rule it
   * moves (`components/Validations/ValidationRule.tsx:104-146`), so a screen
   * on which several rules each hold a number does not offer three buttons all
   * called "Increase value".
   */
  it('steps a rule value by one from buttons named for that rule', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <VariableValidationEditor
        entity="node"
        variableType="number"
        currentVariableId="age"
        allVariables={variables}
        value={{ minValue: 4 }}
        onChange={onChange}
      />,
    );

    await user.click(
      screen.getByRole('button', { name: 'Increase Minimum value' }),
    );
    expect(onChange).toHaveBeenLastCalledWith({ minValue: 5 });

    await user.click(
      screen.getByRole('button', { name: 'Decrease Minimum value' }),
    );
    expect(onChange).toHaveBeenLastCalledWith({ minValue: 3 });
  });

  /**
   * Typing is held until the researcher has finished with the box. Written on
   * every keystroke, raising a maximum from 5 to 40 passes through 4 — below
   * the minimum — and every intermediate reaches whatever the map is written
   * into.
   */
  it('holds typing as a draft and commits it when the box is left', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <VariableValidationEditor
        entity="node"
        variableType="number"
        currentVariableId="age"
        allVariables={variables}
        value={{ maxValue: 5 }}
        onChange={onChange}
      />,
    );

    const box = screen.getByRole('spinbutton', { name: 'Maximum value' });
    await user.clear(box);
    await user.type(box, '40');
    expect(box).toHaveValue(40);
    expect(onChange).not.toHaveBeenCalled();

    await user.tab();
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ maxValue: 40 });
  });

  it('commits the box on Enter without submitting anything around it', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onSubmit = vi.fn((event: React.FormEvent) => {
      event.preventDefault();
    });
    render(
      <form onSubmit={onSubmit}>
        <VariableValidationEditor
          entity="node"
          variableType="number"
          currentVariableId="age"
          allVariables={variables}
          value={{ maxValue: 5 }}
          onChange={onChange}
        />
      </form>,
    );

    const box = screen.getByRole('spinbutton', { name: 'Maximum value' });
    await user.clear(box);
    await user.type(box, '9{Enter}');

    expect(onChange).toHaveBeenCalledExactlyOnceWith({ maxValue: 9 });
    expect(onSubmit).not.toHaveBeenCalled();
  });
  /**
   * Typing is held in the editor rather than in the map, so a value replaced
   * from outside — a collaborator's change to the same attribute — left the
   * box showing text about a number that is no longer there, and the next
   * commit wrote that text over their change.
   */
  it('drops typing the value moved out from under', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(
      <VariableValidationEditor
        entity="node"
        variableType="number"
        currentVariableId="age"
        allVariables={variables}
        value={{ maxValue: 5 }}
        onChange={onChange}
      />,
    );

    const box = screen.getByRole('spinbutton', { name: 'Maximum value' });
    await user.clear(box);
    await user.type(box, '40');
    expect(onChange).not.toHaveBeenCalled();

    rerender(
      <VariableValidationEditor
        entity="node"
        variableType="number"
        currentVariableId="age"
        allVariables={variables}
        value={{ maxValue: 12 }}
        onChange={onChange}
      />,
    );

    expect(
      screen.getByRole('spinbutton', { name: 'Maximum value' }),
    ).toHaveValue(12);
    // Leaving the box commits it, and then the rule is switched on: neither
    // carries the forty that was typed over the five.
    await user.click(screen.getByRole('checkbox', { name: 'Required' }));
    expect(onChange.mock.calls.map(([map]) => map)).toEqual([
      { maxValue: 12 },
      { maxValue: 12, required: true },
    ]);
  });
});
