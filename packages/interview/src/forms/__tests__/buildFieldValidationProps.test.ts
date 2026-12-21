import { describe, expect, it } from 'vitest';

import { makeValidationFunction } from '@codaco/fresco-ui/form/validation/helpers';
import {
  type LocalizedString,
  VARIABLE_REFERENCE_VALIDATIONS,
  validations,
} from '@codaco/protocol-validation';

import { testVariableId } from '../../__tests__/testIds';
import {
  buildFieldValidationProps,
  type ResolveFieldText,
} from '../buildFieldValidationProps';

const V1 = testVariableId('v1');
const V2 = testVariableId('v2');

/** Reads a translatable string in one language, as a field of a form does. */
const readIn =
  (locale: string): ResolveFieldText =>
  (text: LocalizedString) =>
    text[locale] ?? '';

const build = (field: Parameters<typeof buildFieldValidationProps>[0]) =>
  buildFieldValidationProps(field, readIn('en'));

const ZIP_CODE = {
  regex: '^[0-9]{5}$',
  hint: { en: 'A five-digit ZIP code.', fr: 'Un code postal à cinq chiffres.' },
  errorMessage: {
    en: 'Enter a five-digit ZIP code.',
    fr: 'Saisissez un code postal à cinq chiffres.',
  },
};

/** The messages a value gets from the validators the props build. */
async function refusalsOf(
  props: Record<string, unknown>,
  value: string,
): Promise<string[]> {
  const result = await makeValidationFunction(props)({
    [V1]: value,
  }).safeParseAsync(value);
  return result.success ? [] : result.error.issues.map((i) => i.message);
}

describe('buildFieldValidationProps', () => {
  it('returns an empty object when the field has no validation', () => {
    expect(build({ type: 'text', variable: V1 })).toEqual({});
  });

  it('maps the scalar rules straight through', () => {
    expect(
      build({
        type: 'text',
        variable: V1,
        validation: { required: true, minLength: 2, maxLength: 8 },
      }),
    ).toEqual({ required: true, minLength: 2, maxLength: 8 });
  });

  it('maps unique to the field name, because the validator needs the attribute', () => {
    expect(
      build({
        type: 'text',
        variable: V1,
        validation: { unique: true },
      }),
    ).toEqual({ unique: V1 });
  });

  it('wraps comparator rules with the field type', () => {
    expect(
      build({
        type: 'number',
        variable: V2,
        validation: { greaterThanVariable: V1 },
      }),
    ).toEqual({ greaterThanVariable: { attribute: V1, type: 'number' } });
  });

  it('maps every variable-reference rule the schema declares', () => {
    const validation = Object.fromEntries(
      VARIABLE_REFERENCE_VALIDATIONS.map((rule) => [rule, V1]),
    );

    const props = build({
      type: 'number',
      variable: V2,
      validation,
    });

    expect(Object.keys(props).toSorted()).toEqual(
      [...VARIABLE_REFERENCE_VALIDATIONS].toSorted(),
    );
  });

  it('throws, naming the variable and rule, on a non-numeric bound', () => {
    expect(() =>
      build({
        type: 'text',
        variable: V1,
        validation: { minLength: '24' },
      }),
    ).toThrow(new RegExp(`"${V1}".*"minLength".*string.*a number is required`));
  });

  it('throws on a NaN bound', () => {
    expect(() =>
      build({
        type: 'number',
        variable: V1,
        validation: { maxValue: Number.NaN },
      }),
    ).toThrow(/"maxValue"/);
  });

  it('throws on a non-boolean required', () => {
    expect(() =>
      build({
        type: 'text',
        variable: V1,
        validation: { required: 'yes' },
      }),
    ).toThrow(/"required"/);
  });

  it('throws on a non-string variable reference', () => {
    expect(() =>
      build({
        type: 'text',
        variable: V2,
        validation: { sameAs: 42 },
      }),
    ).toThrow(/"sameAs"/);
  });

  it('maps decimal bounds of a number unchanged', () => {
    expect(
      build({
        type: 'number',
        variable: V1,
        validation: { minValue: 0.5, maxValue: 2.25 },
      }),
    ).toEqual({ minValue: 0.5, maxValue: 2.25 });
  });

  it('maps email to the email validator, which refuses what is not an address', async () => {
    const props = build({
      type: 'text',
      variable: V1,
      validation: { email: true },
    });
    expect(props).toEqual({ email: true });
    expect(await refusalsOf(props, 'not an address')).toEqual([
      'Enter a valid email address.',
    ]);
    expect(await refusalsOf(props, 'someone@example.org')).toEqual([]);
  });

  it('leaves out an email rule that is switched off', () => {
    expect(
      build({ type: 'text', variable: V1, validation: { email: false } }),
    ).toEqual({});
  });

  it('maps a pattern with its sentences in the language the form is read in', async () => {
    const props = buildFieldValidationProps(
      { type: 'text', variable: V1, validation: { pattern: ZIP_CODE } },
      readIn('fr'),
    );
    expect(props).toEqual({
      pattern: {
        regex: '^[0-9]{5}$',
        hint: 'Un code postal à cinq chiffres.',
        errorMessage: 'Saisissez un code postal à cinq chiffres.',
      },
    });
    expect(await refusalsOf(props, '1234')).toEqual([
      'Saisissez un code postal à cinq chiffres.',
    ]);
    expect(await refusalsOf(props, '60611')).toEqual([]);
  });

  it('throws, naming the variable, on a pattern without its sentences', () => {
    expect(() =>
      build({
        type: 'text',
        variable: V1,
        validation: { pattern: { regex: '^[0-9]{5}$' } },
      }),
    ).toThrow(new RegExp(`"${V1}".*"pattern"`));
  });

  it('maps every rule that the schema declares', () => {
    // One valid value per kind of rule, so a rule added to the schema without
    // a mapping here fails this test instead of being ignored at run time.
    const sample = (rule: string): unknown => {
      if ((VARIABLE_REFERENCE_VALIDATIONS as readonly string[]).includes(rule))
        return V1;
      if (rule === 'pattern') return ZIP_CODE;
      if (['required', 'unique', 'email'].includes(rule)) return true;
      return 3;
    };
    const rules = Object.keys(validations);
    const props = build({
      type: 'number',
      variable: V2,
      validation: Object.fromEntries(rules.map((rule) => [rule, sample(rule)])),
    });
    expect(Object.keys(props).toSorted()).toEqual(rules.toSorted());
  });
});
