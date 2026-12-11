import { configureStore } from '@reduxjs/toolkit';
import { render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';

import Form from '@codaco/fresco-ui/form/Form';
import {
  asEntityAttributeReference,
  type ComposerFormField,
  type FormField,
} from '@codaco/protocol-validation';
import {
  formOf,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation/testing';
import { entityAttributesProperty } from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import { CurrentStepProvider } from '../../contexts/CurrentStepContext';
import { TestProtocolLocalization } from '../../interfaces/__tests__/TestProtocolLocalization';
import protocol from '../../store/modules/protocol';
import session from '../../store/modules/session';
import ui from '../../store/modules/ui';
import useProtocolForm from '../useProtocolForm';

const NODE_TYPE = testTypeId('person');
const REQUIRED_TOGGLE = testVariableId('requiredToggle');
const OPTIONAL_TOGGLE = testVariableId('optionalToggle');
const SINGLETON_OPTIONS = testVariableId('singletonOptions');

/**
 * Issue #1385: a required boolean authored as a `Toggle` rendered a switch
 * that showed a definite "No" for a value the store did not hold, so
 * `required` blocked the participant on a question that looked answered.
 */
function makeWrapper() {
  const store = configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: {
        id: 's',
        promptIndex: 0,
        network: {
          nodes: [],
          edges: [],
          ego: { [entityAttributesProperty]: {} },
        },
      } as never,
      protocol: {
        id: 'p',
        hash: 'h',
        schemaVersion: 9,
        localization: { defaultLocale: 'en', locales: ['en'] },
        codebook: {
          node: {
            [NODE_TYPE]: withDefaultNodeLabel({
              name: 'person',
              variables: {
                [REQUIRED_TOGGLE]: {
                  name: 'requiredToggle',
                  type: 'boolean',
                  component: 'Toggle',
                  validation: { required: true },
                },
                [OPTIONAL_TOGGLE]: {
                  name: 'optionalToggle',
                  type: 'boolean',
                  component: 'Toggle',
                },
                // Componentless, so a NetworkComposer field decides the
                // control — the only way a boolean carries `options` while
                // being rendered by a `Toggle`.
                [SINGLETON_OPTIONS]: {
                  name: 'singletonOptions',
                  type: 'boolean',
                  options: [{ label: { en: 'Yes' }, value: true }],
                  validation: { required: true },
                },
              },
            }),
          },
        },
        stages: [{ id: 'stage1', type: 'Information' }],
      } as never,
    },
    middleware: (g) => g({ serializableCheck: false }),
  });

  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <TestProtocolLocalization>
        <Provider store={store}>
          <CurrentStepProvider currentStep={0} onStepChange={() => undefined}>
            {children}
          </CurrentStepProvider>
        </Provider>
      </TestProtocolLocalization>
    );
  };
}

function FormHarness({ fields }: { fields: FormField[] }) {
  const { formContent } = useProtocolForm({
    form: formOf(fields),
    subject: { entity: 'node', type: NODE_TYPE },
  });

  return <Form onSubmit={() => ({ success: true })}>{formContent}</Form>;
}

/** A Network Composer's fields, asked in turn. */
function ComposerFormHarness({ fields }: { fields: ComposerFormField[] }) {
  const { formContent } = useProtocolForm({
    fields,
    subject: { entity: 'node', type: NODE_TYPE },
  });

  return <Form onSubmit={() => ({ success: true })}>{formContent}</Form>;
}

describe('useProtocolForm required boolean rendering', () => {
  it('renders a required boolean as an unselected Yes/No choice, not a switch', () => {
    render(
      <FormHarness
        fields={[
          {
            id: testId('field-L113'),
            variable: asEntityAttributeReference(REQUIRED_TOGGLE),
            prompt: { en: 'Do you live alone?' },
          },
        ]}
      />,
      { wrapper: makeWrapper() },
    );

    expect(screen.queryByRole('switch')).toBeNull();
    const group = screen.getByRole('radiogroup');
    const options = screen.getAllByRole('radio');
    expect(group).toBeVisible();
    expect(options.map((option) => option.textContent)).toEqual(['Yes', 'No']);
    // Nothing is chosen, and nothing claims to be — which is what `required`
    // is about to enforce.
    for (const option of options) {
      expect(option).toHaveAttribute('aria-checked', 'false');
    }
  });

  it('leaves an optional boolean as a switch', () => {
    render(
      <FormHarness
        fields={[
          {
            id: testId('field-L138'),
            variable: asEntityAttributeReference(OPTIONAL_TOGGLE),
            prompt: { en: 'Do you live alone?' },
          },
        ]}
      />,
      { wrapper: makeWrapper() },
    );

    expect(screen.getByRole('switch')).toBeVisible();
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });

  it('does not carry codebook options into the swapped control', () => {
    render(
      <ComposerFormHarness
        fields={[
          {
            id: testId('field-L157'),
            variable: asEntityAttributeReference(SINGLETON_OPTIONS),
            component: 'Toggle',
            label: { en: 'Are you employed?' },
          } as ComposerFormField,
        ]}
      />,
      { wrapper: makeWrapper() },
    );

    // A toggle is unconditionally two-valued. Rendering the codebook's single
    // option instead would turn a required question into one the participant
    // can only answer one way.
    expect(
      screen.getAllByRole('radio').map((option) => option.textContent),
    ).toEqual(['Yes', 'No']);
  });

  it('reports the control that actually renders to analytics', () => {
    const { result } = renderHook(
      () =>
        useProtocolForm({
          form: formOf([
            {
              id: testId('field-1'),
              variable: asEntityAttributeReference(REQUIRED_TOGGLE),
              prompt: { en: 'Do you live alone?' },
            },
            {
              id: testId('field-2'),
              variable: asEntityAttributeReference(OPTIONAL_TOGGLE),
              prompt: { en: 'Do you have a car?' },
            },
          ]),
          subject: { entity: 'node', type: NODE_TYPE },
        }),
      { wrapper: makeWrapper() },
    );

    expect(result.current.componentByVariable).toEqual({
      [REQUIRED_TOGGLE]: 'Boolean',
      [OPTIONAL_TOGGLE]: 'Toggle',
    });
  });
});
