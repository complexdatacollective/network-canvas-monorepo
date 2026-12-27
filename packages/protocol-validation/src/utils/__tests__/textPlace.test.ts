import { describe, expect, it } from 'vitest';

import { formOf } from '../../testing/fixtures.ts';
import { collectLocalizedStrings } from '../collectLocalizedStrings.ts';
import { textPlaceOf } from '../textPlace.ts';

const STAGE = ['stages', 2] as const;
const FORM = [...STAGE, 'form'] as const;

describe('textPlaceOf', () => {
  it('reads the text of a form', () => {
    expect(textPlaceOf([...FORM, 'content'])).toEqual({
      kind: 'formContent',
      owner: STAGE,
      form: FORM,
    });
  });

  it('reads the question and the hint of a form field', () => {
    expect(textPlaceOf([...FORM, 'fields', 1, 'hint'])).toEqual({
      kind: 'formFieldText',
      owner: STAGE,
      form: FORM,
      index: 1,
      text: 'hint',
    });
    expect(textPlaceOf([...FORM, 'fields', 0, 'prompt'])).toMatchObject({
      kind: 'formFieldText',
      text: 'prompt',
    });
  });

  it('reads a node type’s label as text of the type, and the label of a dynamic attribute’s option as text without an owner', () => {
    const PERSON_TYPE = ['codebook', 'node', 'person'] as const;
    const KNOWS_TYPE = ['codebook', 'edge', 'knows'] as const;
    const EGO = ['codebook', 'ego'] as const;
    const INTERVIEW = ['codebook', 'interview'] as const;
    expect(textPlaceOf([...PERSON_TYPE, 'label'])).toEqual({
      kind: 'text',
      owner: PERSON_TYPE,
    });
    for (const owner of [PERSON_TYPE, KNOWS_TYPE, EGO, INTERVIEW]) {
      expect(
        textPlaceOf([
          ...owner,
          'dynamicAttributes',
          'id-1',
          'options',
          0,
          'label',
        ]),
      ).toEqual({ kind: 'text', owner: undefined });
    }
    expect(textPlaceOf([...PERSON_TYPE, 'variables', 'v', 'name']).kind).toBe(
      'text',
    );
  });

  it('reads any other text as text, with its owner where it has one', () => {
    expect(textPlaceOf([...STAGE, 'content'])).toEqual({
      kind: 'text',
      owner: STAGE,
    });
    // A field's other settings, text named like a field's outside a form,
    // and a form field's question outside any stage.
    for (const path of [
      [...FORM, 'fields', 1, 'variable'],
      [...STAGE, 'fields', 1, 'prompt'],
      [...STAGE, 'panelTitle'],
    ]) {
      expect(textPlaceOf(path).kind).toBe('text');
    }
    expect(
      textPlaceOf(['codebook', 'node', 'person', 'variables', 'v', 'name']),
    ).toEqual({ kind: 'text', owner: undefined });
    expect(textPlaceOf(['form', 'fields', 0, 'prompt'])).toEqual({
      kind: 'text',
      owner: undefined,
    });
  });

  it('reads a path that starts at the owner', () => {
    expect(textPlaceOf(['form', 'fields', 0, 'prompt'], 'owner')).toEqual({
      kind: 'formFieldText',
      owner: [],
      form: ['form'],
      index: 0,
      text: 'prompt',
    });
  });
});

describe('the place of a localized string', () => {
  it('is carried on each string that a protocol walk finds', () => {
    const hits = collectLocalizedStrings({
      stages: [
        {
          type: 'EgoForm',
          label: 'About you',
          form: formOf([{ id: 'f1', variable: 'v1', prompt: { en: 'Name?' } }]),
        },
        {
          type: 'Information',
          label: 'Welcome',
          content: { en: 'Hello' },
        },
      ],
    });
    expect(hits.map(({ path, place }) => [path.join('.'), place.kind])).toEqual(
      expect.arrayContaining([
        ['stages.0.form.content', 'formContent'],
        ['stages.0.form.fields.0.prompt', 'formFieldText'],
        ['stages.1.content', 'text'],
      ]),
    );
  });
});
