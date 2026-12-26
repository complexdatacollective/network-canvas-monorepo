import { describe, expect, it } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import {
  testId,
  testOptionId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  DEFAULT_NODE_LABEL,
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';
import {
  nodeTypeFixture,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation/testing';

import type { ProtocolLocalization } from '../../localization/localizedText.ts';
import type {
  AttributeSubject,
  ProtocolBuilderProtocolContext,
} from '../../protocol-context.ts';
import { readMessage } from '../../testing/i18n.ts';
import { newEntityDraft } from '../components/CodebookEntityEditorDialog.tsx';
import {
  DuplicateVariableNameError,
  documentForNewEntity,
  documentWithCreatedVariable,
  documentWithEntityProperties,
  documentWithRebasedVariable,
  documentWithUpdatedVariable,
  ExportColumnConflictError,
  InvalidCodebookDraftError,
} from '../editing.ts';

/**
 * The codebook write is the last word on what two attributes may be called
 * together: every create, rename, option edit and change of type ends here, so
 * a control that offered a name the export cannot carry is still refused.
 */
const NODE: AttributeSubject = { entity: 'node', type: testTypeId('person') };
const EGO: AttributeSubject = { entity: 'ego' };

const LOCALIZATION: ProtocolLocalization = {
  defaultLocale: 'en',
  locales: ['en'],
};

const EMPTY_CONTEXT: ProtocolBuilderProtocolContext = {
  codebook: {},
  assets: {},
  orderedStages: [],
  issues: [],
  localization: LOCALIZATION,
};

const categorical = (name: string, values: readonly string[]) => ({
  name,
  type: 'categorical',
  component: 'CheckboxGroup',
  options: values.map((value) => ({
    id: testOptionId(name, value),
    label: { en: value },
    value,
  })),
});

const text = (name: string) => ({ name, type: 'text', component: 'Text' });

/**
 * A section as the codebook stores it. Its variables are written here by a
 * readable label and stored under that label's test id.
 */
const sectionOf = (
  variables: Record<string, Record<string, unknown>>,
): SectionDoc =>
  withDefaultNodeLabel({
    name: 'Person',
    color: 'node-color-seq-1',
    shape: { default: 'circle' },
    variables: Object.fromEntries(
      Object.entries(variables).map(([label, variable]) => [
        testVariableId(label),
        variable,
      ]),
    ),
  });

/** What a write refused with, as the researcher would read it. */
const conflictOf = (write: () => unknown) => {
  try {
    write();
  } catch (error: unknown) {
    if (error instanceof ExportColumnConflictError) {
      return {
        path: error.issues[0]?.path,
        text: readMessage(error.refusal),
      };
    }
    throw error;
  }
  return undefined;
};

const create = (
  authoritativeDocument: SectionDoc,
  draft: Record<string, unknown>,
  subject: AttributeSubject = NODE,
) =>
  documentWithCreatedVariable({
    subject,
    authoritativeDocument,
    variableId: testVariableId('new-variable'),
    protocolContext: EMPTY_CONTEXT,
    codebook: {},
    draft,
  });

const update = (
  authoritativeDocument: SectionDoc,
  variableLabel: string,
  draft: Record<string, unknown>,
  replaceProperties?: readonly string[],
) =>
  documentWithUpdatedVariable({
    subject: NODE,
    authoritativeDocument,
    variableId: testVariableId(variableLabel),
    codebook: {},
    draft,
    ...(replaceProperties === undefined ? {} : { replaceProperties }),
  });

const storedVariable = (
  document: SectionDoc,
  variableLabel: string,
): unknown => {
  const variables: unknown = document.variables;
  return typeof variables === 'object' && variables !== null
    ? Reflect.get(variables, testVariableId(variableLabel))
    : undefined;
};

describe('creating an attribute', () => {
  it('refuses a name that is where an option of another attribute is written', () => {
    const section = sectionOf({ foo: categorical('foo', ['bar', 'baz']) });
    expect(conflictOf(() => create(section, text('foo_bar')))).toEqual({
      path: ['name'],
      text: 'The export already has a column called “foo_bar” for option “bar” of the attribute “foo”. Choose a different name.',
    });
  });

  it('refuses a name that is the column of an option written in another script', () => {
    const section = sectionOf({ ami: categorical('友人', ['近い', '遠い']) });
    expect(conflictOf(() => create(section, text('友人_近い')))?.path).toEqual([
      'name',
    ]);
  });

  it('refuses an option written where another attribute already is', () => {
    const section = sectionOf({ foo_bar: text('foo_bar') });
    expect(
      conflictOf(() => create(section, categorical('foo', ['bar', 'qux']))),
    ).toEqual({
      path: ['options'],
      text: 'Option “bar” of “foo” would be exported to a column called “foo_bar”, but the attribute “foo_bar” already has a column called “foo_bar”. Change the option value or the attribute name.',
    });
  });

  it('judges a built-in column against the kind of thing it belongs to', () => {
    // `COMMIT_HASH` is a column of the participant's own row only.
    const draft = categorical('COMMIT', ['HASH', 'other']);
    expect(
      conflictOf(() => create({ variables: {} }, draft, EGO))?.path,
    ).toEqual(['options']);
    expect(() => create(sectionOf({}), draft)).not.toThrow();
  });

  it('leaves two attributes of one name to the duplicate-name refusal', () => {
    const section = sectionOf({ foo_bar: text('foo_bar') });
    expect(() => create(section, text('FOO_BAR'))).toThrow(
      DuplicateVariableNameError,
    );
  });

  it('accepts an attribute whose columns are its own', () => {
    const section = sectionOf({ foo: categorical('foo', ['bar', 'baz']) });
    expect(() => create(section, text('foo_qux'))).not.toThrow();
  });
});

describe('changing an attribute that is already in the codebook', () => {
  it('refuses a rename onto a column of another attribute', () => {
    const section = sectionOf({
      a: text('first'),
      foo: categorical('foo', ['bar', 'baz']),
    });
    expect(
      conflictOf(() => update(section, 'a', { name: 'foo_baz' }))?.text,
    ).toMatch(/column called “foo_baz” for option “baz”/);
  });

  it('refuses renaming a categorical attribute so that an option lands on a column', () => {
    const section = sectionOf({
      foo: categorical('foo', ['bar', 'baz']),
      other: text('other_bar'),
    });
    expect(conflictOf(() => update(section, 'foo', { name: 'other' }))).toEqual(
      {
        path: ['options'],
        text: 'Option “bar” of “other” would be exported to a column called “other_bar”, but the attribute “other_bar” already has a column called “other_bar”. Change the option value or the attribute name.',
      },
    );
  });

  it('refuses an option added where another attribute already is', () => {
    const section = sectionOf({
      foo: categorical('foo', ['bar', 'baz']),
      other: text('foo_qux'),
    });
    expect(
      conflictOf(() =>
        update(
          section,
          'foo',
          {
            options: [
              {
                id: testId('option/other/bar'),
                label: { en: 'Bar' },
                value: 'bar',
              },
              {
                id: testId('option/other/qux'),
                label: { en: 'Qux' },
                value: 'qux',
              },
            ],
          },
          ['options'],
        ),
      ),
    ).toEqual({
      path: ['options'],
      text: 'Option “qux” of “foo” would be exported to a column called “foo_qux”, but the attribute “foo_qux” already has a column called “foo_qux”. Change the option value or the attribute name.',
    });
  });

  it('refuses an option that is renamed onto another attribute’s column', () => {
    const section = sectionOf({
      foo: categorical('foo', ['bar', 'baz']),
      other: text('foo_qux'),
    });
    expect(
      conflictOf(() =>
        update(
          section,
          'foo',
          {
            options: [
              {
                id: testId('option/other/bar'),
                label: { en: 'Bar' },
                value: 'bar',
              },
              {
                id: testId('option/other/qux'),
                label: { en: 'Baz' },
                value: 'qux',
              },
            ],
          },
          ['options'],
        ),
      )?.path,
    ).toEqual(['options']);
  });

  it('refuses a change of type that makes a name expand into taken columns', () => {
    const section = sectionOf({
      foo: text('foo'),
      other: text('foo_bar'),
    });
    expect(
      conflictOf(() =>
        update(
          section,
          'foo',
          {
            type: 'categorical',
            component: 'CheckboxGroup',
            options: [
              {
                id: testId('option/options/bar'),
                label: { en: 'Bar' },
                value: 'bar',
              },
              {
                id: testId('option/options/baz'),
                label: { en: 'Baz' },
                value: 'baz',
              },
            ],
          },
          ['type', 'component', 'options'],
        ),
      )?.path,
    ).toEqual(['options']);
  });

  it('accepts a change of type that makes a name expand into free columns', () => {
    const section = sectionOf({ foo: text('foo'), other: text('foo_baz') });
    expect(() =>
      update(
        section,
        'foo',
        {
          type: 'categorical',
          component: 'CheckboxGroup',
          options: [
            {
              id: testId('option/options/bar'),
              label: { en: 'Bar' },
              value: 'bar',
            },
            {
              id: testId('option/options/qux'),
              label: { en: 'Qux' },
              value: 'qux',
            },
          ],
        },
        ['type', 'component', 'options'],
      ),
    ).not.toThrow();
  });

  it('does not count the attribute against itself', () => {
    const section = sectionOf({ foo: categorical('foo', ['bar', 'baz']) });
    expect(() => update(section, 'foo', { name: 'Foo' })).not.toThrow();
    expect(() =>
      update(
        section,
        'foo',
        {
          options: [
            {
              id: testId('option/Foo/bar'),
              label: { en: 'Bar' },
              value: 'bar',
            },
            { id: testId('option/Foo/z'), label: { en: 'Z' }, value: 'z' },
          ],
        },
        ['options'],
      ),
    ).not.toThrow();
  });

  describe('where the codebook already holds a clash', () => {
    // Written when names were narrower, or by a collaborator's older editor.
    // Refusing every later save of the attributes involved would stop the
    // researcher changing anything but the thing they are asked to fix.
    const section = sectionOf({
      foo: categorical('foo', ['bar', 'baz']),
      clash: text('foo_bar'),
    });

    it('still saves an unrelated change to either attribute', () => {
      expect(
        storedVariable(update(section, 'clash', { encrypted: true }), 'clash'),
      ).toMatchObject({ name: 'foo_bar', encrypted: true });
      expect(
        storedVariable(
          update(
            section,
            'foo',
            {
              options: [
                {
                  id: testId('option/foo_bar/bar'),
                  label: { en: 'Bar' },
                  value: 'bar',
                },
                {
                  id: testId('option/foo_bar/baz'),
                  label: { en: 'Baz' },
                  value: 'baz',
                },
                {
                  id: testId('option/foo_bar/qux'),
                  label: { en: 'Qux' },
                  value: 'qux',
                },
              ],
            },
            ['options'],
          ),
          'foo',
        ),
      ).toMatchObject({
        options: [
          { id: testId('option/foo_bar/bar'), value: 'bar' },
          { id: testId('option/foo_bar/baz'), value: 'baz' },
          { id: testId('option/foo_bar/qux'), value: 'qux' },
        ],
      });
    });

    it('still saves moving one of them off the clash', () => {
      expect(
        storedVariable(
          update(section, 'clash', { name: 'foo_other' }),
          'clash',
        ),
      ).toMatchObject({ name: 'foo_other' });
    });

    it('still refuses a second clash', () => {
      expect(
        conflictOf(() => update(section, 'clash', { name: 'foo_baz' }))?.path,
      ).toEqual(['name']);
    });
  });
});

describe('beside the dynamic attributes', () => {
  const MOOD = testId('dynamic attribute/mood');
  const SIZE = testId('dynamic attribute/size');
  const categoricalNamed = (name: string) => {
    const { options } = categorical(name, ['calm', 'tense']);
    return {
      name,
      type: 'categorical',
      options,
      value: {
        cases: [
          {
            conditionId: testId('condition'),
            when: 'met',
            value: { option: testOptionId(name, 'calm') },
          },
        ],
      },
    };
  };
  const ownedBy = (subject: AttributeSubject): SectionDoc => ({
    ...(subject.entity === 'ego'
      ? { variables: {} }
      : sectionOf({ kept: text('Mood') })),
    dynamicAttributes: { [MOOD]: categoricalNamed('mood') },
  });
  const interview = {
    dynamicAttributes: { [SIZE]: categoricalNamed('size') },
  };
  const createBeside = (
    name: string,
    subject: AttributeSubject,
    variableId = testVariableId('new-variable'),
  ) =>
    documentWithCreatedVariable({
      subject,
      authoritativeDocument: ownedBy(subject),
      variableId,
      protocolContext: {
        ...EMPTY_CONTEXT,
        codebook: {
          node: {
            [testTypeId('place')]: {
              ...nodeTypeFixture({ name: 'Place' }),
              dynamicAttributes: {
                [MOOD]: { name: 'mood', type: 'number', value: { number: 1 } },
              },
            },
          },
          interview: {
            dynamicAttributes: {
              [SIZE]: { name: 'size', type: 'number', value: { number: 1 } },
            },
          },
        },
      },
      codebook: { interview },
      draft: text(name),
    });
  const refusalOf = (write: () => unknown) => {
    try {
      write();
    } catch (error: unknown) {
      if (error instanceof DuplicateVariableNameError) {
        return readMessage(error.message);
      }
      throw error;
    }
    return undefined;
  };

  it.each([
    ['a node', ' MOOD ', NODE],
    ['the participant', 'Mood', EGO],
    // The interview's are exported with the participant's.
    ['the participant', 'Size', EGO],
  ] satisfies [string, string, AttributeSubject][])(
    'refuses an attribute of %s named "%s", like one of them',
    (_, name, subject) => {
      expect(refusalOf(() => createBeside(name, subject))).toBe(
        `A dynamic attribute with the name "${name.trim()}" already exists`,
      );
    },
  );

  it('lets an attribute of a node have the name of a dynamic attribute of the interview', () => {
    expect(() => createBeside('size', NODE)).not.toThrow();
  });

  it.each([
    ['a node', 'mood_calm', NODE],
    ['the participant', 'size_calm', EGO],
  ] satisfies [string, string, AttributeSubject][])(
    'refuses an attribute of %s exported to the column of an option of one of them',
    (_, name, subject) => {
      expect(conflictOf(() => createBeside(name, subject))?.path).toEqual([
        'name',
      ]);
    },
  );

  it('lets an attribute that already shares the name of one have its other properties changed', () => {
    const change = (draft: Record<string, unknown>) =>
      documentWithUpdatedVariable({
        subject: NODE,
        authoritativeDocument: ownedBy(NODE),
        variableId: testVariableId('kept'),
        codebook: {},
        draft,
      });
    expect(() => change({ encrypted: true })).not.toThrow();
  });

  it.each([
    ['a type', MOOD],
    ['the interview', SIZE],
  ])('refuses an attribute under the id of one of %s', (_, id) => {
    expect(() => createBeside('age', NODE, id)).toThrow(
      `Attribute record id "${id}" already exists`,
    );
  });
});

describe('beside the codebook layouts', () => {
  const LAYOUTS = { [testVariableId('seating layout')]: { name: 'seating' } };

  const createBeside = (
    draft: Record<string, unknown>,
    subject: AttributeSubject = NODE,
  ) =>
    documentWithCreatedVariable({
      subject,
      authoritativeDocument:
        subject.entity === 'node'
          ? sectionOf({})
          : subject.entity === 'edge'
            ? { name: 'Knows', color: 'edge-color-seq-1', variables: {} }
            : { variables: {} },
      variableId: testVariableId('new-variable'),
      protocolContext: { ...EMPTY_CONTEXT, codebook: { layouts: LAYOUTS } },
      codebook: { layouts: LAYOUTS },
      draft,
    });

  const nameRefusalOf = (write: () => unknown) => {
    try {
      write();
    } catch (error: unknown) {
      if (error instanceof DuplicateVariableNameError) {
        return readMessage(error.message);
      }
      throw error;
    }
    return undefined;
  };

  it('refuses a node attribute named like a layout', () => {
    expect(nameRefusalOf(() => createBeside(text(' Seating ')))).toBe(
      'The codebook already has a layout called "Seating"',
    );
  });

  it('refuses a node attribute exported to a column of a layout', () => {
    expect(conflictOf(() => createBeside(text('seating_X')))).toEqual({
      path: ['name'],
      text: expect.stringContaining('“seating”'),
    });
  });

  it('refuses a rename onto a layout, and leaves an unrelated change alone', () => {
    const section = sectionOf({ age: text('age') });
    const rename = (name: string) =>
      documentWithUpdatedVariable({
        subject: NODE,
        authoritativeDocument: section,
        variableId: testVariableId('age'),
        codebook: { layouts: LAYOUTS },
        draft: { name },
      });
    expect(() => rename('seating')).toThrow(DuplicateVariableNameError);
    expect(() => rename('years')).not.toThrow();
  });

  it('refuses an attribute under the id of a layout', () => {
    expect(() =>
      documentWithCreatedVariable({
        subject: NODE,
        authoritativeDocument: sectionOf({}),
        variableId: testVariableId('seating layout'),
        protocolContext: { ...EMPTY_CONTEXT, codebook: { layouts: LAYOUTS } },
        codebook: { layouts: LAYOUTS },
        draft: text('age'),
      }),
    ).toThrow(
      `Attribute record id "${testVariableId('seating layout')}" already exists`,
    );
  });

  it.each([
    ['an edge', 'seating', { entity: 'edge', type: testTypeId('knows') }],
    ['an edge', 'seating_x', { entity: 'edge', type: testTypeId('knows') }],
    ['the participant', 'seating', EGO],
    ['the participant', 'seating_x', EGO],
  ] satisfies [string, string, AttributeSubject][])(
    'lets an attribute of %s be named %s beside a layout',
    (_, name, subject) => {
      expect(() => createBeside(text(name), subject)).not.toThrow();
    },
  );

  it('lets an attribute that already shares a layout’s name have its other properties changed', () => {
    const section = sectionOf({ seats: text('seating') });
    expect(() =>
      documentWithUpdatedVariable({
        subject: NODE,
        authoritativeDocument: section,
        variableId: testVariableId('seats'),
        codebook: { layouts: LAYOUTS },
        draft: { encrypted: true },
      }),
    ).not.toThrow();
  });

  describe('renaming an attribute that already shares a layout’s name', () => {
    const section = sectionOf({ seats: text('seating') });
    const rename = (name: string) =>
      documentWithUpdatedVariable({
        subject: NODE,
        authoritativeDocument: section,
        variableId: testVariableId('seats'),
        codebook: {
          layouts: {
            ...LAYOUTS,
            [testVariableId('tables layout')]: { name: 'tables' },
          },
        },
        draft: { name },
      });

    it('keeps the name it holds when only its case changes', () => {
      expect(() => rename('Seating')).not.toThrow();
    });

    it('refuses a new name that another layout has', () => {
      expect(() => rename('tables')).toThrow(DuplicateVariableNameError);
    });
  });

  describe('when a nested editor’s document is rebased', () => {
    const section = sectionOf({ age: text('age') });
    const rebase = (
      submitted: Record<string, unknown>,
      ownedProperties?: readonly string[],
      authoritativeDocument: SectionDoc = section,
    ) =>
      documentWithRebasedVariable({
        subject: NODE,
        authoritativeDocument,
        submittedDocument: sectionOf({ age: submitted }),
        variableId: testVariableId('age'),
        codebook: { layouts: LAYOUTS },
        ...(ownedProperties === undefined ? {} : { ownedProperties }),
      });

    it.each([undefined, ['name']])(
      'refuses a rename onto a layout (owned properties %j)',
      (ownedProperties) => {
        expect(
          nameRefusalOf(() => rebase(text('seating'), ownedProperties)),
        ).toBe('The codebook already has a layout called "seating"');
      },
    );

    it.each([undefined, ['name']])(
      'refuses a rename onto a layout’s column (owned properties %j)',
      (ownedProperties) => {
        expect(
          conflictOf(() => rebase(text('seating_X'), ownedProperties)),
        ).toEqual({
          path: ['name'],
          text: expect.stringContaining('“seating”'),
        });
      },
    );

    it('accepts an owned property that does not touch the name, beside a layout', () => {
      expect(() =>
        rebase({ ...text('age'), validation: { required: true } }, [
          'validation',
        ]),
      ).not.toThrow();
    });

    it('accepts an owned property of an attribute that already shares a layout’s name', () => {
      expect(() =>
        rebase(
          { ...text('seating'), validation: { required: true } },
          ['validation'],
          sectionOf({ age: text('seating') }),
        ),
      ).not.toThrow();
    });
  });
});

describe('saving a nested editor’s finished document', () => {
  it('refuses a clash a collaborator’s attribute introduced while the editor was open', () => {
    // The editor's copy was built before `foo_bar` existed in the codebook.
    const hostsCopy = sectionOf({ foo_bar: text('foo_bar') });
    expect(
      conflictOf(() =>
        documentWithRebasedVariable({
          subject: NODE,
          authoritativeDocument: hostsCopy,
          submittedDocument: sectionOf({
            foo: categorical('foo', ['bar', 'qux']),
          }),
          variableId: testVariableId('foo'),
          codebook: {},
        }),
      )?.path,
    ).toEqual(['options']);
  });
});

describe('the names the write stores', () => {
  it('stores an attribute name trimmed', () => {
    const written = create(sectionOf({}), text('  first_name  '));
    expect(storedVariable(written, 'new-variable')).toMatchObject({
      name: 'first_name',
    });
  });

  it('stores an attribute named in another script, with a space', () => {
    const written = create(sectionOf({}), text('友人 cercano'));
    expect(storedVariable(written, 'new-variable')).toMatchObject({
      name: '友人 cercano',
    });
  });

  it('compares a trimmed name with the others when it checks for a duplicate', () => {
    const section = sectionOf({ foo: text('foo') });
    expect(() => create(section, text('  FOO  '))).toThrow(
      DuplicateVariableNameError,
    );
  });

  it.each(['友人', 'amigo cercano', 'Collègue', 'a.b [1]'])(
    'accepts the option value %j',
    (value) => {
      const written = update(
        sectionOf({ foo: categorical('foo', ['bar', 'baz']) }),
        'foo',
        {
          options: [
            { id: testOptionId('foo', 'first'), label: { en: 'First' }, value },
            {
              id: testOptionId('foo', 'baz'),
              label: { en: 'Second' },
              value: 'baz',
            },
          ],
        },
        ['options'],
      );
      expect(storedVariable(written, 'foo')).toMatchObject({
        options: [{ value }, { id: testOptionId('foo', 'baz'), value: 'baz' }],
      });
    },
  );

  it('stores an option value trimmed and in canonical form', () => {
    const written = update(
      sectionOf({ foo: categorical('foo', ['bar', 'baz']) }),
      'foo',
      {
        options: [
          {
            id: testOptionId('foo', 'first'),
            label: { en: 'First' },
            value: `  ${'Collègue'.normalize('NFD')}  `,
          },
          {
            id: testOptionId('foo', 'baz'),
            label: { en: 'Second' },
            value: 'baz',
          },
        ],
      },
      ['options'],
    );
    expect(storedVariable(written, 'foo')).toMatchObject({
      options: [
        { id: testOptionId('foo', 'first'), value: 'Collègue' },
        { id: testOptionId('foo', 'baz'), value: 'baz' },
      ],
    });
  });

  it.each([
    ['a tab', 'yes\tplease'],
    ['a line break', 'yes\nplease'],
    ['a nul', `yes${String.fromCharCode(0)}`],
  ])('refuses an option value holding %s', (_, value) => {
    expect(() =>
      update(
        sectionOf({ foo: categorical('foo', ['bar', 'baz']) }),
        'foo',
        {
          options: [
            { label: { en: 'First' }, value },
            {
              id: testId('option/options/baz'),
              label: { en: 'Second' },
              value: 'baz',
            },
          ],
        },
        ['options'],
      ),
    ).toThrow(InvalidCodebookDraftError);
  });

  it('says a control character in an option value in the researcher’s words', () => {
    try {
      update(
        sectionOf({ foo: categorical('foo', ['bar', 'baz']) }),
        'foo',
        {
          options: [
            {
              id: testId('option/options/yes\tplease'),
              label: { en: 'First' },
              value: 'yes\tplease',
            },
            {
              id: testId('option/options/baz'),
              label: { en: 'Second' },
              value: 'baz',
            },
          ],
        },
        ['options'],
      );
    } catch (error: unknown) {
      if (!(error instanceof InvalidCodebookDraftError)) throw error;
      expect(readMessage(error.issues[0]?.message ?? '')).toBe(
        'An option value cannot contain line breaks, tabs or other control characters.',
      );
      return;
    }
    expect.unreachable('the write accepted a tab in an option value');
  });
});

describe('the name of an entity type', () => {
  const draft = withDefaultNodeLabel({
    name: 'Person',
    color: 'node-color-seq-1',
    shape: { default: 'circle' },
  });

  it.each(['友人', 'amigo cercano', 'Collègue', 'Works With'])(
    'stores the name %j as typed',
    (name) => {
      expect(
        documentForNewEntity({
          subject: NODE,
          draft: { ...draft, name },
        }).name,
      ).toBe(name);
    },
  );

  it('stores a name trimmed and in canonical form', () => {
    expect(
      documentForNewEntity({
        subject: NODE,
        draft: { ...draft, name: `  ${'Collègue'.normalize('NFD')} ` },
      }).name,
    ).toBe('Collègue');
    expect(
      documentWithEntityProperties({
        subject: NODE,
        authoritativeDocument: sectionOf({}),
        draft: { name: '  amigo cercano  ' },
      }).name,
    ).toBe('amigo cercano');
  });
});

describe('the label of a new node type', () => {
  const draft = withDefaultNodeLabel({
    name: 'Person',
    color: 'node-color-seq-1',
    shape: { default: 'circle' },
  });

  it('keeps the starting label that the draft brings, and the definitions that it reads', () => {
    const document = documentForNewEntity({ subject: NODE, draft });

    expect(document.label).toEqual(draft.label);
    expect(document.conditions).toEqual(draft.conditions);
    expect(document.functions).toEqual(draft.functions);
  });

  it('keeps the conditions and functions the draft already has', () => {
    const own = testId('own condition');
    const [condition] = Object.values(DEFAULT_NODE_LABEL.conditions);
    const [use] = Object.values(DEFAULT_NODE_LABEL.functions);
    const document = documentForNewEntity({
      subject: NODE,
      draft: {
        ...draft,
        conditions: { ...draft.conditions, [own]: condition },
        functions: { ...draft.functions, [own]: use },
      },
    });

    expect(document.label).toEqual(draft.label);
    expect(document.conditions).toEqual({
      ...draft.conditions,
      [own]: condition,
    });
    expect(document.functions).toEqual({ ...draft.functions, [own]: use });
  });

  it('keeps another label the draft brings, and adds no definitions to it', () => {
    const label = { en: '**Someone**' };
    const document = documentForNewEntity({
      subject: NODE,
      draft: {
        name: draft.name,
        color: draft.color,
        shape: draft.shape,
        label,
      },
    });

    expect(document.label).toEqual(label);
    expect(document).not.toHaveProperty('conditions');
    expect(document).not.toHaveProperty('functions');
  });

  it('gives the participant no label', () => {
    expect(
      documentForNewEntity({ subject: EGO, draft: {} }),
    ).not.toHaveProperty('label');
  });

  it('opens the editor for a new node type with the starting label', () => {
    const wording = englishNodeLabelWording();
    expect(newEntityDraft('node', 0, wording)).toMatchObject(
      defaultNodeLabel(wording),
    );
    expect(newEntityDraft('edge', 0, wording)).not.toHaveProperty('label');
  });
});

describe('a node type save', () => {
  it('keeps the label, dynamic attributes, conditions and functions exactly as they are', () => {
    const own = testId('own');
    const [condition] = Object.values(DEFAULT_NODE_LABEL.conditions);
    const [use] = Object.values(DEFAULT_NODE_LABEL.functions);
    const kept = {
      label: { en: '*Someone*' },
      dynamicAttributes: {
        [testId('nickname')]: {
          name: 'Nickname',
          type: 'number',
          value: { number: 1 },
        },
      },
      conditions: { [own]: condition },
      functions: { [own]: use },
    };
    const authoritativeDocument = { ...sectionOf({}), ...kept };

    for (const draft of [{ name: 'Contact' }, { ...kept, name: 'Contact' }]) {
      const document = documentWithEntityProperties({
        subject: NODE,
        authoritativeDocument,
        draft,
      });

      expect(document.name).toBe('Contact');
      expect(document.label).toEqual(kept.label);
      expect(document.dynamicAttributes).toEqual(kept.dynamicAttributes);
      expect(document.conditions).toEqual(kept.conditions);
      expect(document.functions).toEqual(kept.functions);
    }
  });
});
