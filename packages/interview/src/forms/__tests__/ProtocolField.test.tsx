import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import Form from '@codaco/fresco-ui/form/Form';

import { testVariableId } from '../../__tests__/testIds';
import { TestProtocolLocalization } from '../../interfaces/__tests__/TestProtocolLocalization';
import ProtocolField, { ProtocolFieldControl } from '../ProtocolField';

describe('ProtocolField', () => {
  it('runs protocol validation when mounted as an isolated interactive field', async () => {
    const onSubmit = vi.fn(() => ({ success: true as const }));

    render(
      <TestProtocolLocalization>
        <Form onSubmit={onSubmit}>
          <ProtocolField
            name="preview-value"
            field={{
              variable: testVariableId('nickname'),
              label: { en: 'What should we call you?' },
              type: 'text',
              component: 'Text',
              validation: { required: true, minLength: 4 },
            }}
          />
          <button type="submit">Check response</button>
        </Form>
      </TestProtocolLocalization>,
    );

    const input = screen.getByRole('textbox', {
      name: /What should we call you\?/,
    });
    fireEvent.change(input, { target: { value: 'Sam' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check response' }));

    expect(
      await screen.findByText('Enter at least 4 characters.'),
    ).toBeVisible();
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: 'Sami' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check response' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  it('takes an answer that has to be an email address in an email field, which leaves out the spaces around it', async () => {
    const onSubmit = vi.fn(() => ({ success: true as const }));

    render(
      <TestProtocolLocalization>
        <Form onSubmit={onSubmit}>
          <ProtocolField
            name="contact"
            field={{
              variable: testVariableId('contact'),
              label: { en: 'Your email address' },
              type: 'text',
              component: 'Text',
              validation: { email: true },
            }}
          />
          <button type="submit">Check response</button>
        </Form>
      </TestProtocolLocalization>,
    );

    const input = screen.getByRole('textbox', { name: /Your email address/ });
    // The email keyboard on a tablet.
    expect(input).toHaveAttribute('type', 'email');
    fireEvent.change(input, { target: { value: 'jane@example.org ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check response' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('Enter a valid email address.')).toBeNull();
    // Stored without the space, so that it is an email address wherever it
    // is read.
    expect(JSON.stringify(onSubmit.mock.calls[0])).toContain(
      '"jane@example.org"',
    );
  });
});

describe('a number field with decimal bounds', () => {
  const renderNumber = (validation: Record<string, unknown>) =>
    render(
      <TestProtocolLocalization>
        <Form onSubmit={vi.fn(() => ({ success: true as const }))}>
          <ProtocolField
            name="dose"
            field={{
              variable: testVariableId('dose'),
              label: { en: 'How much?' },
              type: 'number',
              component: 'Number',
              validation,
            }}
          />
        </Form>
      </TestProtocolLocalization>,
    );

  // The steppers move by a tenth, so every answer between 0.1 and 0.9 can
  // be stepped to: whole steps would only reach 0 and 1, which are refused.
  it('steps by the decimals that its bounds are written in', () => {
    renderNumber({ minValue: 0.1, maxValue: 0.9 });
    const input = screen.getByRole('spinbutton', { name: /How much\?/ });
    expect(input).toHaveAttribute('step', '0.1');

    fireEvent.click(screen.getByRole('button', { name: 'Increase value' }));
    expect(input).toHaveValue(0.1);
    fireEvent.click(screen.getByRole('button', { name: 'Increase value' }));
    expect(input).toHaveValue(0.2);
  });

  it('steps by the finest decimal of either bound', () => {
    renderNumber({ minValue: 1, maxValue: 2.25 });
    expect(
      screen.getByRole('spinbutton', { name: /How much\?/ }),
    ).toHaveAttribute('step', '0.01');
  });

  it('steps by one where its bounds are whole numbers', () => {
    renderNumber({ minValue: 1, maxValue: 10 });
    expect(
      screen.getByRole('spinbutton', { name: /How much\?/ }),
    ).not.toHaveAttribute('step');
  });
});

describe('ProtocolFieldControl', () => {
  const options = [
    { label: { en: 'Employed' }, value: 'employed' },
    { label: { en: 'Student' }, value: 'student' },
  ];

  it('shows the control, named by the question its caller draws, without a question or hint of its own', () => {
    render(
      <TestProtocolLocalization>
        <p id="question">What is your employment status?</p>
        <ProtocolFieldControl
          labelledBy="question"
          field={{
            variable: testVariableId('status'),
            label: { en: 'Not shown' },
            hint: { en: 'Not shown either' },
            type: 'categorical',
            component: 'CheckboxGroup',
            options,
          }}
        />
      </TestProtocolLocalization>,
    );

    expect(
      screen.getByRole('group', { name: 'What is your employment status?' }),
    ).toBeVisible();
    expect(screen.getByRole('checkbox', { name: 'Employed' })).toBeVisible();
    expect(screen.queryByText('Not shown')).toBeNull();
    expect(screen.queryByText('Not shown either')).toBeNull();
  });

  it('shows the validation hints only when the field shows them, and takes an answer without a form', () => {
    const field = {
      variable: testVariableId('nickname'),
      label: { en: 'Nickname' },
      type: 'text' as const,
      component: 'Text' as const,
      validation: { minLength: 4 },
    };
    const { rerender } = render(
      <TestProtocolLocalization>
        <ProtocolFieldControl field={field} />
      </TestProtocolLocalization>,
    );
    expect(screen.queryByText(/at least 4 characters/)).toBeNull();

    rerender(
      <TestProtocolLocalization>
        <ProtocolFieldControl field={{ ...field, showValidationHints: true }} />
      </TestProtocolLocalization>,
    );
    expect(screen.getByText(/at least 4 characters/)).toBeVisible();

    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Sam' } });
    expect(input).toHaveValue('Sam');
  });

  // An inline field's validation hints are under its question, beside the
  // control, so a caller that draws the question draws them apart.
  it('draws the control and the validation hints apart when asked', () => {
    const field = {
      variable: testVariableId('nickname'),
      label: { en: 'Nickname' },
      type: 'text' as const,
      component: 'Text' as const,
      validation: { minLength: 4 },
      showValidationHints: true,
    };
    const { rerender } = render(
      <TestProtocolLocalization>
        <ProtocolFieldControl field={field} parts="control" />
      </TestProtocolLocalization>,
    );
    expect(screen.getByRole('textbox')).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByText(/at least 4 characters/)).toBeNull();

    rerender(
      <TestProtocolLocalization>
        <ProtocolFieldControl field={field} parts="validationHints" />
      </TestProtocolLocalization>,
    );
    expect(screen.getByText(/at least 4 characters/)).toBeVisible();
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});

describe('an inline protocol field', () => {
  const field = {
    variable: testVariableId('nickname'),
    label: { en: 'What should we call you?' },
    type: 'text' as const,
    component: 'Text' as const,
  };
  // jsdom lays nothing out, so the layout is read from the classes that
  // place the question beside the answer where the field is wide enough.
  const besideAnswer = () =>
    screen
      .getByRole('textbox', { name: /What should we call you\?/ })
      .closest('[class*="@min-2xs:flex-row"]');

  it('shows its question beside the answer', () => {
    render(
      <TestProtocolLocalization>
        <Form onSubmit={() => ({ success: true as const })}>
          <ProtocolField field={{ ...field, inline: true }} />
        </Form>
      </TestProtocolLocalization>,
    );
    expect(besideAnswer()).not.toBeNull();
  });

  it.each([false, undefined])(
    'shows its question above the answer when inline is %s',
    (inline) => {
      render(
        <TestProtocolLocalization>
          <Form onSubmit={() => ({ success: true as const })}>
            <ProtocolField
              field={{ ...field, ...(inline !== undefined && { inline }) }}
            />
          </Form>
        </TestProtocolLocalization>,
      );
      expect(besideAnswer()).toBeNull();
    },
  );
});
