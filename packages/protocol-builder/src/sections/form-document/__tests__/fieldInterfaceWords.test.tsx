import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { defineAppLocales } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import {
  dynamicValueNameFor,
  fieldBlockMarkdown,
  optionCaseKey,
} from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';

import { OTHERWISE_VERSION } from '../../../localization/messageDocument.ts';
import {
  fixtureOptionId,
  fixtureProtocolSections,
  fixtureTypeId,
  fixtureVariableId,
  loadFixtureStage,
} from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { FieldTextInTable } from '../FieldTextInTable.tsx';
import FormDocumentSection from '../FormDocumentSection.tsx';
import { blockFor, formEditor, selectField } from './formDocumentTesting.ts';

const FIXTURE = loadFixtureStage('alter-form-1');
const DRAFT_FIELD = testId('field/draft');
const DELETED_FIELD = testId('field/deleted');

/** The language and direction that `element` is drawn in. */
const languageOf = (element: Element) => ({
  lang: element.closest('[lang]')?.getAttribute('lang'),
  dir: element.closest('[dir]')?.getAttribute('dir'),
});

const ENGLISH = { lang: 'en', dir: 'ltr' };

const LOCALES = defineAppLocales([
  { locale: 'en', label: 'English', direction: 'ltr' },
  { locale: 'ar', label: 'العربية', direction: 'rtl' },
]);

/*
 * The interface's words in a field of a form written in Arabic, right to
 * left, are drawn in the interface's language and direction, English and
 * left to right, so that their punctuation stays at the end of the English
 * words, and a screen reader reads them as English.
 */
describe('the interface’s words in a form written in another language', () => {
  it('are in the interface’s language in a field block', async () => {
    const harness = renderStageEditor({
      stage: {
        ...FIXTURE,
        fields: {
          ...FIXTURE.fields,
          form: {
            content: {
              ar: [
                'مرحبا بكم.',
                fieldBlockMarkdown(DRAFT_FIELD),
                fieldBlockMarkdown(DELETED_FIELD),
              ].join('\n\n'),
            },
            fields: [
              { id: DRAFT_FIELD, variable: '', prompt: { ar: 'ما اسمك؟' } },
              {
                id: DELETED_FIELD,
                variable: testId('variable/deleted'),
                prompt: { ar: 'أين تسكن؟' },
              },
            ],
          },
        },
      },
      sections: <FormDocumentSection subject="node" />,
      localization: { defaultLocale: 'ar', locales: ['ar'] },
    });
    await harness.opened();
    const editor = await formEditor();
    expect(languageOf(editor)).toEqual({ lang: 'ar', dir: 'rtl' });

    // Selected in turn, as a field shows its tab while it is selected.
    await selectField(harness, editor, DRAFT_FIELD);
    const draft = blockFor(editor, DRAFT_FIELD);
    for (const words of ['Choose an attribute', 'Choose an input control']) {
      expect(languageOf(await within(draft, words))).toEqual(ENGLISH);
    }
    await selectField(harness, editor, DELETED_FIELD);
    const deleted = blockFor(editor, DELETED_FIELD);
    expect(languageOf(await within(deleted, 'Deleted attribute'))).toEqual(
      ENGLISH,
    );
  });

  it('are in the interface’s language in a cell of the translation table', () => {
    render(
      <AppI18nProvider locale="en" locales={LOCALES}>
        <div lang="ar" dir="rtl">
          <FieldTextInTable
            question={undefined}
            hint={undefined}
            locale="ar"
            localization={{ defaultLocale: 'ar', locales: ['ar'] }}
            site={{
              context: { roles: new Set(), variablesFor: () => undefined },
            }}
          />
        </div>
      </AppI18nProvider>,
    );
    const placeholder = document.querySelector('[data-field-question] > span');
    if (placeholder === null) throw new Error('No question placeholder');
    expect(languageOf(placeholder)).toEqual(ENGLISH);
  });
});

const PERSON = fixtureTypeId('node', 'person');
const PERSON_OWNER = { entity: 'node', typeName: 'person' } as const;
const CONTACT_TYPE = fixtureVariableId(PERSON_OWNER, 'contactType');
const IN_PERSON = fixtureOptionId(PERSON_OWNER, 'contactType', 'in_person');
/** The label of the “In person” answer, as an Arabic protocol words it. */
const IN_PERSON_LABEL = 'شخصيا، كل يوم.';

/*
 * The caption of a case of a conditional section is a sentence in the interface's
 * words. An answer in it is called by its label, which is the protocol's words:
 * those keep their own direction.
 */
describe('an answer’s label in a form written in another language', () => {
  it('is isolated in the caption of its case, which is in the interface’s language', async () => {
    const harness = renderStageEditor({
      stage: {
        ...FIXTURE,
        fields: {
          ...FIXTURE.fields,
          form: {
            content: {
              ar: `{${dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId: CONTACT_TYPE })}, select, missing {} ${optionCaseKey(IN_PERSON)} {مرحبا} other {أهلا}}`,
            },
            fields: [],
          },
        },
      },
      sections: <FormDocumentSection subject="node" />,
      localization: { defaultLocale: 'ar', locales: ['ar'] },
    });
    const section =
      fixtureProtocolSections()[
        sectionId({ kind: 'codebookNode', typeId: PERSON })
      ];
    const variables = isRecord(section?.variables) ? section.variables : {};
    const contactType = variables[CONTACT_TYPE];
    const options =
      isRecord(contactType) && Array.isArray(contactType.options)
        ? contactType.options
        : [];
    harness.receiveCodebookUpdate({
      node: {
        [PERSON]: {
          ...section,
          variables: {
            ...variables,
            [CONTACT_TYPE]: {
              ...(isRecord(contactType) ? contactType : {}),
              options: options.map((option: unknown) =>
                isRecord(option) && option.id === IN_PERSON
                  ? { ...option, label: { ar: IN_PERSON_LABEL } }
                  : option,
              ),
            },
          },
        },
      },
    });
    await harness.opened();
    const editor = await formEditor();
    const caseLabel = (key: string) => {
      const sectionCase = editor.querySelector(
        `[data-section-case-view][data-key="${key}"]`,
      );
      const label = sectionCase?.querySelector('[data-logic-caption] > [lang]');
      if (label === null || label === undefined) {
        throw new Error(`The section has no case "${key}".`);
      }
      return label;
    };

    const answer = await waitFor(() => {
      const label = caseLabel(optionCaseKey(IN_PERSON));
      expect(label).toHaveTextContent(IN_PERSON_LABEL);
      return label;
    });
    expect(languageOf(answer)).toEqual(ENGLISH);
    // In the direction of its own words, inside the English ones.
    const label = answer.querySelector('[data-rule-part="value"]');
    expect(label).toHaveTextContent(IN_PERSON_LABEL);
    expect(label?.closest('bdi')).toHaveAttribute('dir', 'rtl');
    // The interface's words beside it stay in the interface's language.
    const other = caseLabel(OTHERWISE_VERSION);
    expect(other).toHaveTextContent('Any other answer');
    expect(languageOf(other)).toEqual(ENGLISH);
  });
});

/** The innermost element in `block` whose own text is `words`. */
const within = async (block: HTMLElement, words: string) => {
  const found = await screen.findAllByText(words);
  const inBlock = found.find((element) => block.contains(element));
  if (inBlock === undefined) throw new Error(`No "${words}" in the field`);
  return inBlock;
};
