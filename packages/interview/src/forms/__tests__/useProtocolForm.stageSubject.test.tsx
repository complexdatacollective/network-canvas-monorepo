import { configureStore } from '@reduxjs/toolkit';
import {
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { type ComponentProps, createElement, type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import Form from '@codaco/fresco-ui/form/Form';
import SubmitButton from '@codaco/fresco-ui/form/SubmitButton';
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

// Each field's props as it rendered, so a test can read what the field was
// given where it renders.
const renderedFieldProps = vi.hoisted((): Record<string, unknown>[] => []);
vi.mock('../ProtocolFormField', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../ProtocolFormField')>();
  return {
    default: (props: ComponentProps<typeof actual.default>) => {
      renderedFieldProps.push(props);
      return createElement(actual.default, props);
    },
  };
});

const NODE_TYPE = testTypeId('person');
const NAME_VAR = testVariableId('name');
const DISPLAY_NAME_VAR = testVariableId('displayName');
const ALIAS_VAR = testVariableId('alias');
const DOTTED_VAR = 'favorite.color';
const DANGEROUS_VARS = ['__proto__', 'constructor', 'prototype'];

// An Information stage has no top-level subject, so getStageSubject — and
// therefore the base validation context's stageSubject — is null.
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
                [NAME_VAR]: {
                  name: 'name',
                  type: 'text',
                  component: 'Text',
                  validation: { unique: true },
                },
                [DISPLAY_NAME_VAR]: {
                  name: 'displayName',
                  type: 'text',
                  component: 'Text',
                },
                [ALIAS_VAR]: {
                  name: 'alias',
                  type: 'text',
                  component: 'Text',
                  validation: { sameAs: DISPLAY_NAME_VAR },
                },
                [DOTTED_VAR]: {
                  name: DOTTED_VAR,
                  type: 'text',
                  component: 'Text',
                },
                ['__proto__']: {
                  name: '__proto__',
                  type: 'text',
                  component: 'Text',
                },
                constructor: {
                  name: 'constructor',
                  type: 'text',
                  component: 'Text',
                },
                prototype: {
                  name: 'prototype',
                  type: 'text',
                  component: 'Text',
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

const fields: FormField[] = [
  {
    id: testId('field-L135'),
    variable: asEntityAttributeReference(NAME_VAR),
    prompt: { en: 'Name' },
  },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * The props the form's first field renders with. The fields are rendered,
 * because the validators' captions are resolved where they render (inside
 * the form's live values), not by the hook itself.
 */
function firstFieldProps(node: ReactNode): Record<string, unknown> {
  renderedFieldProps.length = 0;
  render(<Form onSubmit={() => ({ success: true })}>{node}</Form>, {
    wrapper: makeWrapper(),
  });
  const props = renderedFieldProps[0];
  if (props === undefined) throw new Error('No field was rendered');
  return props;
}

function firstFieldProp(node: ReactNode, prop: string): unknown {
  return firstFieldProps(node)[prop];
}

function firstFieldValidationContext(node: ReactNode): unknown {
  return firstFieldProp(node, 'validationContext');
}

function firstFieldStageSubject(node: ReactNode): unknown {
  const validationContext = firstFieldValidationContext(node);
  return isRecord(validationContext)
    ? validationContext.stageSubject
    : undefined;
}

describe('useProtocolForm stageSubject', () => {
  it('uses the provided subject as the validation stageSubject on a subjectless stage', () => {
    const { result } = renderHook(
      () =>
        useProtocolForm({
          form: formOf(fields),
          subject: { entity: 'node', type: NODE_TYPE },
        }),
      { wrapper: makeWrapper() },
    );

    const stageSubject = firstFieldStageSubject(result.current.formContent);

    // Without the fix the stageSubject would be null (from the subjectless
    // stage), which the unique/sameAs/differentFrom validators dereference.
    expect(stageSubject).toEqual({
      entity: 'node',
      type: NODE_TYPE,
    });
  });

  // With neither a subject prop nor a stage subject, no codebook describes
  // the fields, so none renders and no validator needs a context.
  it('renders no field on a subjectless stage given no subject', () => {
    const { result } = renderHook(
      () => useProtocolForm({ form: formOf(fields) }),
      { wrapper: makeWrapper() },
    );

    renderedFieldProps.length = 0;
    render(
      <Form onSubmit={() => ({ success: true })}>
        {result.current.formContent}
      </Form>,
      { wrapper: makeWrapper() },
    );
    expect(renderedFieldProps).toEqual([]);
  });

  it('aliases live form values without changing validation references', () => {
    const comparisonFields: FormField[] = [
      {
        id: testId('field-L195'),
        variable: asEntityAttributeReference(ALIAS_VAR),
        prompt: { en: 'Alias' },
      },
    ];
    const { result } = renderHook(
      () =>
        useProtocolForm({
          form: formOf(comparisonFields),
          subject: { entity: 'node', type: NODE_TYPE },
          formValueAliases: { [DISPLAY_NAME_VAR]: NAME_VAR },
        }),
      { wrapper: makeWrapper() },
    );

    expect(firstFieldProp(result.current.formContent, 'field')).toEqual(
      expect.objectContaining({
        validation: expect.objectContaining({ sameAs: DISPLAY_NAME_VAR }),
      }),
    );
    expect(firstFieldValidationContext(result.current.formContent)).toEqual(
      expect.objectContaining({
        formValueAliases: { [DISPLAY_NAME_VAR]: NAME_VAR },
      }),
    );
  });

  it('submits a dotted protocol variable identifier as one output key', async () => {
    const onSubmit = vi.fn();
    const dottedFields: FormField[] = [
      {
        id: testId('field-L225'),
        variable: asEntityAttributeReference(DOTTED_VAR),
        prompt: { en: 'Favorite color' },
      },
    ];

    function Harness() {
      const { formContent } = useProtocolForm({
        form: formOf(dottedFields),
        subject: { entity: 'node', type: NODE_TYPE },
      });

      return (
        <Form
          onSubmit={(values) => {
            onSubmit(values);
            return { success: true };
          }}
        >
          {formContent}
          <SubmitButton>Submit</SubmitButton>
        </Form>
      );
    }

    const { container } = render(<Harness />, { wrapper: makeWrapper() });
    const input = container.querySelector(`input[name="${DOTTED_VAR}"]`);
    if (!(input instanceof HTMLInputElement)) {
      throw new Error('Dotted protocol field was not rendered');
    }

    fireEvent.change(input, { target: { value: 'blue' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({ 'favorite.color': 'blue' });
    });
  });

  it.each(DANGEROUS_VARS)(
    'submits the protocol variable identifier %s as an inert own key',
    async (variable) => {
      const onSubmit = vi.fn();
      const prototypeDescriptor = Object.getOwnPropertyDescriptor(
        Object.prototype,
        variable,
      );
      const dangerousFields: FormField[] = [
        {
          id: testId('field-L273'),
          variable: asEntityAttributeReference(variable),
          prompt: { en: 'Legacy variable' },
        },
      ];

      function Harness() {
        const { formContent } = useProtocolForm({
          form: formOf(dangerousFields),
          subject: { entity: 'node', type: NODE_TYPE },
        });

        return (
          <Form
            onSubmit={(values) => {
              onSubmit(values);
              return { success: true };
            }}
          >
            {formContent}
            <SubmitButton>Submit</SubmitButton>
          </Form>
        );
      }

      const { container } = render(<Harness />, { wrapper: makeWrapper() });
      const input = container.querySelector(`input[name="${variable}"]`);
      if (!(input instanceof HTMLInputElement)) {
        throw new Error('Legacy protocol field was not rendered');
      }

      fireEvent.change(input, { target: { value: 'preserved' } });
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

      await waitFor(() => {
        expect(onSubmit).toHaveBeenCalledWith({ [variable]: 'preserved' });
      });
      expect(
        Object.getOwnPropertyDescriptor(Object.prototype, variable),
      ).toEqual(prototypeDescriptor);
    },
  );
});

/**
 * Issue #1385: comparison errors named the codebook variable to the
 * participant. The validation context now carries only authored,
 * participant-facing text, so there is nothing else for a validator to reach
 * for.
 */
describe('useProtocolForm variableLabels', () => {
  it('carries only authored participant-facing text', () => {
    // A NetworkComposer field whose caption is blank: the codebook variable's
    // name must NOT stand in for one.
    const blankCaptionField: ComposerFormField = {
      id: testId('field-L334'),
      variable: asEntityAttributeReference(DISPLAY_NAME_VAR),
      label: { en: '   ' },
      component: 'Text',
    };
    const { result } = renderHook(
      () =>
        useProtocolForm({
          fields: [
            {
              id: testId('field-1'),
              variable: asEntityAttributeReference(NAME_VAR),
              label: { en: 'What is your name?' },
              component: 'Text',
            },
            blankCaptionField,
          ],
          subject: { entity: 'node', type: NODE_TYPE },
        }),
      { wrapper: makeWrapper() },
    );

    const context = firstFieldValidationContext(result.current.formContent);
    expect(isRecord(context) ? context.variableLabels : undefined).toEqual({
      [NAME_VAR]: 'What is your name?',
    });
  });
});
