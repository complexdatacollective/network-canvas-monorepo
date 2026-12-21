import { describe, expect, it } from 'vitest';

import { testId } from '../../../__tests__/testIds.ts';
import { localized } from '../../../utils/test-utils.ts';
import { FormFieldSchema } from '../common/forms.ts';
import { ComposerFormFieldSchema } from '../stages/network-composer.ts';

const field = {
  id: testId('a-field'),
  variable: 'personName',
  prompt: localized('What is their name?'),
};

/**
 * `inline` puts a form field's question beside its answer, in two columns,
 * where the form is wide enough. Left out, the question is above the answer.
 */
describe('form field inline', () => {
  it('is optional', () => {
    expect(FormFieldSchema.safeParse(field).success).toBe(true);
  });

  it.each([true, false])('accepts %s', (inline) => {
    const result = FormFieldSchema.safeParse({ ...field, inline });

    expect(result.success).toBe(true);
    expect(result.data?.inline).toBe(inline);
  });

  it.each(['true', 1, null, {}])('refuses %j', (inline) => {
    expect(FormFieldSchema.safeParse({ ...field, inline }).success).toBe(false);
  });

  it('is not a setting of a Network Composer field', () => {
    const result = ComposerFormFieldSchema.safeParse({
      id: testId('a-field'),
      variable: 'personName',
      label: localized('Name?'),
      component: 'Text',
      inline: true,
    });

    expect(result.success).toBe(false);
  });
});
