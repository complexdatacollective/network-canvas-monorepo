import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import VariableValidationEditor from '../VariableValidationEditor.tsx';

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

    await user.click(screen.getByRole('switch', { name: 'Minimum value' }));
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
      'Enter a value for "Minimum value", or switch the rule off.',
    );
  });

  it('reports a deleted comparison target without throwing or hiding it', () => {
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
      name: 'Less than another attribute',
    });
    expect(target).toHaveValue('deleted-height');
    expect(
      screen.getByRole('option', {
        name: 'Deleted attribute (deleted-height)',
      }),
    ).toBeInTheDocument();
    expect(target).toHaveAttribute('aria-invalid', 'true');
    expect(target).toHaveAccessibleDescription(
      'The selected comparison attribute no longer exists.',
    );
  });

  it('offers only same-type comparison targets and omits unique for ego', () => {
    const { rerender } = render(
      <VariableValidationEditor
        entity="node"
        variableType="number"
        currentVariableId="age"
        allVariables={variables}
        value={{ lessThanVariable: null }}
        onChange={() => undefined}
      />,
    );

    expect(screen.getByRole('option', { name: 'Height' })).toBeInTheDocument();
    expect(
      screen.queryByRole('option', { name: 'Nickname' }),
    ).not.toBeInTheDocument();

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
      screen.queryByRole('switch', { name: 'Unique value' }),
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
      'Enter a value for "Minimum value", or switch the rule off.',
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
      'Enter a value for "Minimum value", or switch the rule off.',
    );

    // Leaving the box empty is the act that reveals it.
    await user.click(box);
    await user.tab();
    expect(box).toHaveAccessibleDescription(
      'Enter a value for "Minimum value", or switch the rule off.',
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
   * Architect names a comparison rule the researcher cannot switch on, and
   * says which of the two reasons it is: nothing of the same kind to compare
   * against, or nothing that could satisfy it.
   */
  it('says why a comparison rule cannot be switched on', () => {
    render(
      <VariableValidationEditor
        entity="node"
        variableType="text"
        currentVariableId="nickname"
        allVariables={variables}
        value={{}}
        onChange={() => undefined}
      />,
    );

    expect(
      screen.getByRole('switch', { name: 'Different from another attribute' }),
    ).toHaveAccessibleDescription(
      'No other attribute of this type exists to compare against.',
    );
    // Said once for the group, not under each of its rules.
    expect(
      screen.getAllByText(
        'No other attribute of this type exists to compare against.',
      ),
    ).toHaveLength(1);
  });

  /**
   * The other of Architect's two reasons: there IS something of the same kind
   * to compare against, and none of it could satisfy the rule as the rest of
   * the map stands.
   */
  it('tells the two reasons a comparison cannot be switched on apart', () => {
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
      screen.getByRole('switch', { name: 'Same as another attribute' }),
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
      screen.getByRole('switch', { name: 'Unique value' }),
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
      screen.getByRole('switch', { name: 'Unique value' }),
    ).toHaveAccessibleDescription(
      'This attribute has only 2 possible values. Interview preview will refuse to generate synthetic data if more than 2 entities can hold a value while ‘Must be unique’ is enabled.',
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
      screen.getByRole('switch', { name: 'Minimum text length' }),
    ).toHaveAccessibleDescription('Defaults to 8 if no minimum is set.');
    expect(
      screen.getByRole('switch', { name: 'Maximum text length' }),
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

    const required = screen.getByRole('switch', { name: 'Required answer' });
    expect(required).toHaveAttribute('aria-disabled', 'true');
    expect(required).toHaveAccessibleDescription(
      'The stage always records one.',
    );
    await user.click(required);
    expect(onChange).not.toHaveBeenCalled();
    expect(
      screen.getByRole('switch', { name: 'Minimum text length' }),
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
    const standing = screen.getByRole('switch', { name: 'Required answer' });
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
        variableType="text"
        currentVariableId="nickname"
        allVariables={variables}
        value={{}}
        onChange={() => undefined}
        ruleHints={{ differentFrom: 'Guidance the host wrote.' }}
      />,
    );

    expect(
      screen.getByRole('switch', { name: 'Different from another attribute' }),
    ).toHaveAccessibleDescription(
      'No other attribute of this type exists to compare against.',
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

    const required = screen.getByRole('switch', { name: 'Required answer' });
    expect(required).toBeDisabled();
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
    await user.click(screen.getByRole('switch', { name: 'Required answer' }));
    expect(onChange.mock.calls.map(([map]) => map)).toEqual([
      { maxValue: 12 },
      { maxValue: 12, required: true },
    ]);
  });
});
