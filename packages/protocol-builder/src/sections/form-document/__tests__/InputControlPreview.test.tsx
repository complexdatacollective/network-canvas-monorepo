import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { testId } from '@codaco/protocol-builder-core/testing/testId';
import type { Variable } from '@codaco/protocol-validation';

import {
  InputControlPreview,
  previewDefinitionFor,
} from '../InputControlPreview.tsx';

const LOCALIZATION = { defaultLocale: 'en-US', locales: ['en-US'] };

const english = (value: number) => String(value);

const FREQUENCY = {
  name: 'frequency',
  type: 'ordinal',
  component: 'RadioGroup',
  options: [
    { id: testId('option/1'), label: { 'en-US': 'Weekly' }, value: 1 },
    { id: testId('option/2'), label: { 'en-US': 'Monthly' }, value: 2 },
    { id: testId('option/3'), label: { 'en-US': 'Rarely' }, value: 3 },
  ],
  validation: { required: true },
} satisfies Readonly<Variable>;

describe('what the preview of an input control draws', () => {
  it('leaves out a date picker’s earliest and latest dates on a relative date picker, which takes settings of another kind', () => {
    const definition = previewDefinitionFor({
      control: 'RelativeDatePicker',
      type: 'datetime',
      variable: {
        name: 'met',
        type: 'datetime',
        component: 'DatePicker',
        parameters: { type: 'month', min: '1990-01', max: '2020-12' },
      },
      locale: 'en-US',
      formatNumber: english,
    });

    expect(definition?.component).toBe('RelativeDatePicker');
    expect(definition?.parameters).toBeUndefined();
  });

  it('keeps settings of the same kind, and draws each control without the attribute’s validation', () => {
    const scale = previewDefinitionFor({
      control: 'VisualAnalogScale',
      type: 'scalar',
      variable: {
        name: 'closeness',
        type: 'scalar',
        parameters: { minLabel: { 'en-US': 'Far' } },
        validation: { required: true },
      },
      locale: 'en-US',
      formatNumber: english,
    });
    expect(scale?.parameters).toEqual({ minLabel: { 'en-US': 'Far' } });
    expect(scale?.validation).toBeUndefined();

    const likert = previewDefinitionFor({
      control: 'LikertScale',
      type: 'ordinal',
      variable: FREQUENCY,
      locale: 'en-US',
      formatNumber: english,
    });
    expect(likert?.component).toBe('LikertScale');
    expect(likert?.options?.map(({ label }) => label['en-US'])).toEqual([
      'Weekly',
      'Monthly',
      'Rarely',
    ]);
    expect(likert?.validation).toBeUndefined();
  });

  it('gives a control of a list without an attribute the options 1, 2 and 3, written as the language writes numbers', () => {
    // Formatted by the interface's own number format (`intl.formatNumber`),
    // which writes the digits of the interface's language.
    const definition = previewDefinitionFor({
      control: 'RadioGroup',
      type: 'ordinal',
      variable: undefined,
      locale: 'ar',
      formatNumber: (value) => `‹${value}›`,
    });

    expect(definition?.options).toEqual([
      { label: { ar: '‹1›' }, value: 1 },
      { label: { ar: '‹2›' }, value: 2 },
      { label: { ar: '‹3›' }, value: 3 },
    ]);
  });

  it('gives a Boolean Choice without an attribute no options of its own, and a control of another type nothing', () => {
    expect(
      previewDefinitionFor({
        control: 'Boolean',
        type: 'boolean',
        variable: undefined,
        locale: 'en-US',
        formatNumber: english,
      }),
    ).toEqual({
      variable: expect.any(String),
      label: { 'en-US': '' },
      type: 'boolean',
      component: 'Boolean',
    });
    expect(
      previewDefinitionFor({
        control: 'Toggle',
        type: 'ordinal',
        variable: undefined,
        locale: 'en-US',
        formatNumber: english,
      }),
    ).toBeUndefined();
  });
});

describe('the preview of an input control', () => {
  it.each(['RadioGroup', 'LikertScale'])(
    'draws an ordinal attribute’s options on a %s, as a picture that nothing can reach',
    (control) => {
      const { container } = render(
        <InputControlPreview
          control={control}
          type="ordinal"
          variable={FREQUENCY}
          localization={LOCALIZATION}
          locale="en-US"
          interfaceText={undefined}
        />,
      );

      const preview = container.querySelector<HTMLElement>(
        '[data-input-control-preview]',
      );
      expect(preview).toHaveAttribute('aria-hidden', 'true');
      expect(preview).toHaveAttribute('inert');
      for (const label of ['Weekly', 'Monthly', 'Rarely']) {
        expect(preview).toHaveTextContent(label);
      }
      // The control drawn has parts of its own that take focus: the box
      // around them, inert and hidden, keeps them out of the Tab order and
      // away from assistive technology.
      expect(
        preview?.querySelectorAll(
          'input:not([tabindex="-1"]), button:not([tabindex="-1"]), [tabindex="0"]',
        ).length,
      ).toBeGreaterThan(0);
      expect(preview?.closest('[inert]')).toBe(preview);
      expect(screen.queryAllByRole('radio')).toEqual([]);
      expect(screen.queryAllByRole('slider')).toEqual([]);
    },
  );

  it('draws the numerals 1, 2 and 3 for a list without an attribute', () => {
    const { container } = render(
      <InputControlPreview
        control="CheckboxGroup"
        type="categorical"
        variable={undefined}
        localization={LOCALIZATION}
        locale="en-US"
        interfaceText={undefined}
      />,
    );

    expect(
      container.querySelector('[data-input-control-preview]'),
    ).toHaveTextContent(/1.*2.*3/);
  });
});
