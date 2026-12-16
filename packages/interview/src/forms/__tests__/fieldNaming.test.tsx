import { configureStore } from '@reduxjs/toolkit';
import { render, renderHook, screen } from '@testing-library/react';
import { type ComponentProps, createElement, type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { afterEach, describe, expect, it, vi } from 'vitest';

import Form from '@codaco/fresco-ui/form/Form';
import {
  asEntityAttributeReference,
  type FormField,
  type LocaleTag,
  type LocalizationDeclaration,
  type LocalizedString,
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
import { useVariableLabels } from '../buildVariableLabels';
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

afterEach(() => {
  renderedFieldProps.length = 0;
});

const NODE_TYPE = testTypeId('person');
const AGE = testVariableId('age');
const SIBLINGS = testVariableId('siblings');
const ENGLISH_ONLY: LocalizationDeclaration = {
  defaultLocale: 'en',
  locales: ['en'],
};
const ENGLISH_AND_FRENCH: LocalizationDeclaration = {
  defaultLocale: 'en',
  locales: ['en', 'fr'],
};

function makeWrapper(
  localization: LocalizationDeclaration = ENGLISH_ONLY,
  locale: LocaleTag | null = null,
) {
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
        localization,
        codebook: {
          node: {
            [NODE_TYPE]: withDefaultNodeLabel({
              name: 'person',
              variables: {
                [AGE]: {
                  name: 'age_years',
                  type: 'number',
                  component: 'Number',
                },
                [SIBLINGS]: {
                  name: 'sibling_count',
                  type: 'number',
                  component: 'Number',
                },
              },
            }),
          },
        },
        stages: [{ id: 'stage1', type: 'FamilyPedigree' }],
      } as never,
    },
    middleware: (g) => g({ serializableCheck: false }),
  });

  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <Provider store={store}>
        <TestProtocolLocalization localization={localization} locale={locale}>
          <CurrentStepProvider currentStep={0} onStepChange={() => undefined}>
            {children}
          </CurrentStepProvider>
        </TestProtocolLocalization>
      </Provider>
    );
  };
}

const field = (variable: string, prompt: LocalizedString): FormField => ({
  id: testId(`field ${variable}`),
  variable: asEntityAttributeReference(variable),
  prompt,
});

function Fields({ fields }: { fields: FormField[] }) {
  // A document in each language the tests read the form in.
  const { content } = formOf(fields);
  const { content: french } = formOf(fields, { locale: 'fr' });
  const { formContent } = useProtocolForm({
    form: { content: { ...content, ...french }, fields },
    subject: { entity: 'node', type: NODE_TYPE },
  });
  return <Form onSubmit={() => ({ success: true })}>{formContent}</Form>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * The variable names the comparison validators receive with the form, as the
 * last render of its first field was given them. They are resolved where the
 * fields render (inside the form's live values), so they are read there.
 */
function variableLabelsOf(fields: FormField[]) {
  const props = renderedFieldProps.findLast(
    (candidate) =>
      isRecord(candidate.field) &&
      candidate.field.variable === fields[0]?.variable,
  );
  const validationContext = props?.validationContext;
  return isRecord(validationContext)
    ? validationContext.variableLabels
    : undefined;
}

/**
 * A field is captioned with the prompt the researcher authored, and a
 * comparison validator names the same variable by that caption in an error
 * message, so a participant can never be sent to fix "your answer to X" when
 * nothing on the screen is called X. The codebook variable's own label is
 * never a caption: it is plain text that is not translated.
 */
describe('the caption and the validator name come from one rule', () => {
  it('captions a field with the prompt the researcher authored', () => {
    render(<Fields fields={[field(AGE, { en: 'How old are you?' })]} />, {
      wrapper: makeWrapper(),
    });

    expect(screen.getByLabelText('How old are you?')).toBeInTheDocument();
  });

  it('names a variable in an error exactly as the field captions it', () => {
    const fields = [
      field(AGE, { en: 'How old are you?' }),
      field(SIBLINGS, { en: 'How many siblings?' }),
    ];
    render(<Fields fields={fields} />, { wrapper: makeWrapper() });

    expect(variableLabelsOf(fields)).toEqual({
      [AGE]: 'How old are you?',
      [SIBLINGS]: 'How many siblings?',
    });
    expect(screen.getByLabelText('How old are you?')).toBeInTheDocument();
    expect(screen.getByLabelText('How many siblings?')).toBeInTheDocument();
  });

  it('captions and names a field in the interview language', () => {
    const fields = [
      field(AGE, { en: 'How old are you?', fr: 'Quel âge avez-vous ?' }),
      field(SIBLINGS, { en: 'How many siblings?' }),
    ];
    const wrapper = makeWrapper(ENGLISH_AND_FRENCH, 'fr');
    render(<Fields fields={fields} />, { wrapper });

    expect(screen.getByLabelText('Quel âge avez-vous ?')).toBeInTheDocument();
    // No French translation: the field is captioned in the protocol's
    // default language, never with the attribute's untranslated label.
    expect(screen.getByLabelText('How many siblings?')).toBeInTheDocument();
    expect(screen.queryByLabelText('Siblings')).not.toBeInTheDocument();
    expect(variableLabelsOf(fields)).toEqual({
      [AGE]: 'Quel âge avez-vous ?',
      [SIBLINGS]: 'How many siblings?',
    });
  });

  it('prefers a composer field label over a prompt when a field carries both', () => {
    const { result } = renderHook(
      () =>
        useVariableLabels([
          {
            variable: AGE,
            label: { en: 'Age' },
            prompt: { en: 'How old are they?' },
          },
        ]),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <TestProtocolLocalization>{children}</TestProtocolLocalization>
        ),
      },
    );

    expect(result.current).toEqual({ [AGE]: 'Age' });
  });
});
