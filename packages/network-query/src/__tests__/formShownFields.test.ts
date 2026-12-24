import { describe, expect, it } from 'vitest';

import {
  type ContentNodes,
  type DynamicValueRole,
  dynamicValueNameFor,
  type ParsedDynamicValuePath,
  printContentDocument,
} from '@codaco/protocol-validation';

import { formDocumentReading, formShownFields } from '../formShownFields.ts';
import { testId, testTypeId, testVariableId } from './textFixtures.ts';

// While a form is on screen the interview always knows the label of the node
// that the form describes and the labels of the two nodes that an edge form's
// edge joins. Every reader of a form's logic reads them as present, so the
// interview and synthetic data show the same fields; a label of a node that the
// form does not describe stays missing.

const KNOWN = 'field-known';
const MISSING = 'field-missing';
const YEARS = testId('years since');

/** A form that shows one field when `value` is known and another when it is missing. */
const formReading = (value: ParsedDynamicValuePath) => {
  const content: ContentNodes = [
    {
      kind: 'logic',
      logic: {
        kind: 'answers',
        value: dynamicValueNameFor(value),
        missing: [{ kind: 'field', fieldId: MISSING }],
        versions: [],
        other: [{ kind: 'field', fieldId: KNOWN }],
      },
    },
  ];
  return formDocumentReading(
    {
      fields: [
        { id: KNOWN, variable: 'known' },
        { id: MISSING, variable: 'missing' },
      ],
    },
    { text: printContentDocument(content), locale: 'en' },
  );
};

/** The fields shown on a form that answers `answers`, with nothing else known. */
const shownOn = (answers: DynamicValueRole, value: ParsedDynamicValuePath) =>
  formShownFields(formReading(value), { attributes: {} }, answers).shown;

describe('formShownFields reads what the interview always knows while a form is on screen', () => {
  it('reads today’s date only as the caller gives it, never as a date that stands in for it', () => {
    const age = { kind: 'function', id: YEARS } as const;
    const shownWith = (today: string | undefined) =>
      formShownFields(
        formReading(age),
        {
          attributes: {},
          functions: {
            // A placeholder from before this date would give no years.
            [YEARS]: { function: 'yearsSince', date: { date: '2000-01-01' } },
          },
          today,
        },
        'ego',
      ).shown;
    expect(shownWith('2026-12-24')).toEqual([KNOWN]);
    expect(shownWith('1999-12-31')).toEqual([MISSING]);
    expect(shownWith(undefined)).toEqual([MISSING]);
  });

  it('reads the label of the node that a node form describes as known', () => {
    expect(shownOn('node', { kind: 'label', role: 'node' })).toEqual([KNOWN]);
  });

  it('reads the labels of the two nodes that an edge form’s edge joins as known', () => {
    expect(shownOn('edge', { kind: 'label', role: 'edgeFrom' })).toEqual([
      KNOWN,
    ]);
    expect(shownOn('edge', { kind: 'label', role: 'edgeTo' })).toEqual([KNOWN]);
  });

  it('reads the label of a node that the form does not describe as missing', () => {
    expect(shownOn('ego', { kind: 'label', role: 'node' })).toEqual([MISSING]);
    expect(shownOn('node', { kind: 'label', role: 'edgeFrom' })).toEqual([
      MISSING,
    ]);
    expect(shownOn('edge', { kind: 'label', role: 'node' })).toEqual([MISSING]);
  });

  it('keeps a label that the caller gives', () => {
    const reading = formReading({ kind: 'label', role: 'node' });
    expect(
      formShownFields(
        reading,
        {
          attributes: {},
          labelOverrides: { node: 'Ada' },
        },
        'node',
      ).shown,
    ).toEqual([KNOWN]);
  });
});

describe('formShownFields reads dynamic attributes from the form’s own answers', () => {
  const PERSON = testTypeId('person');
  const NAME = testVariableId('name');
  const CALLED = testId('dynamic called');

  it('works a value out again without the answer of a field that is hidden', () => {
    const called = {
      kind: 'dynamicAttribute',
      role: 'node',
      id: CALLED,
    } as const;
    // The field of the name is shown only when "Years since" has a value. Where
    // it is hidden, the name that is stored no longer counts, so the dynamic
    // attribute that reads it has no value.
    const content: ContentNodes = [
      {
        kind: 'logic',
        logic: {
          kind: 'answers',
          value: dynamicValueNameFor({ kind: 'function', id: YEARS }),
          missing: [],
          versions: [],
          other: [{ kind: 'field', fieldId: 'field-name' }],
        },
      },
      {
        kind: 'logic',
        logic: {
          kind: 'answers',
          value: dynamicValueNameFor(called),
          missing: [{ kind: 'field', fieldId: MISSING }],
          versions: [],
          other: [{ kind: 'field', fieldId: KNOWN }],
        },
      },
    ];
    const reading = formDocumentReading(
      {
        fields: [
          { id: 'field-name', variable: NAME },
          { id: KNOWN, variable: 'known' },
          { id: MISSING, variable: 'missing' },
        ],
      },
      { text: printContentDocument(content), locale: 'en' },
    );
    const shown = (today: string) =>
      formShownFields(
        reading,
        {
          attributes: { node: { [NAME]: 'Ada' } },
          types: { node: PERSON },
          functions: {
            [YEARS]: { function: 'yearsSince', date: { date: '2000-01-01' } },
          },
          codebook: {
            node: {
              [PERSON]: {
                variables: { [NAME]: { name: 'name', type: 'text' } },
                dynamicAttributes: {
                  [CALLED]: {
                    name: 'called',
                    type: 'text',
                    value: {
                      value: dynamicValueNameFor({
                        kind: 'attribute',
                        role: 'node',
                        variableId: NAME,
                      }),
                    },
                  },
                },
              },
            },
          },
          today,
        },
        'node',
      ).shown;
    expect(shown('2026-12-24')).toEqual(['field-name', KNOWN]);
    expect(shown('1999-12-31')).toEqual([MISSING]);
  });
});
