import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import { informationStageEditor } from '../../editors/information/InformationStageEditor.ts';
import { loadFixtureStage } from '../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../testing/renderStageEditor.tsx';

const NOT_A_VALUE = 'This wording cannot use "ghost"';

const openWithUnknownValueIn = (
  content: Readonly<Record<string, string>>,
  locales: readonly string[],
  extra: Readonly<Record<string, unknown>> = {},
) => {
  const { type, fields } = loadFixtureStage('information-1');
  return renderStageEditor({
    stage: { type, fields: { ...fields, content, ...extra } },
    registry: informationStageEditor,
    localization: { defaultLocale: 'en', locales: [...locales] },
  });
};

const editingLanguage = () =>
  screen.getAllByRole('button', { name: /Editing language/ })[0];

const contentState = (harness: ReturnType<typeof openWithUnknownValueIn>) =>
  harness.outline().find((section) => section.title === 'Configure content')
    ?.state;

/**
 * Each language has wording of its own, so a problem with the wording in one
 * language is named with that language: the editor shows the wording of one
 * language at a time, and the researcher has to know which one to open.
 */
describe('a problem with the wording in one language', () => {
  it('names the language whose wording has it', async () => {
    const harness = openWithUnknownValueIn(
      { en: 'Hello', es: 'Hola {ghost}' },
      ['en', 'es'],
    );
    await harness.opened();

    expect(await harness.submit()).toBeNull();

    // Named as the harness names languages: by their own names.
    await waitFor(() =>
      expect(contentState(harness)).toMatch(
        /The problem is in the español wording\.$/,
      ),
    );
    expect(contentState(harness)).toContain(NOT_A_VALUE);
  });

  it('names no language while the protocol has only one', async () => {
    const harness = openWithUnknownValueIn({ en: 'Hello {ghost}' }, ['en']);
    await harness.opened();

    expect(await harness.submit()).toBeNull();

    await waitFor(() => expect(contentState(harness)).toContain(NOT_A_VALUE));
    expect(contentState(harness)).not.toMatch(/The problem is in/);
  });

  it('names the language of logic that only the wording in that language contains', async () => {
    const conditionId = testId('condition/no-rules');
    const condition = dynamicValueNameFor({ kind: 'condition', conditionId });
    const harness = openWithUnknownValueIn(
      {
        en: 'Welcome.',
        es: `{${condition}, select, true {Hola otra vez.} other {Hola.}}`,
      },
      ['en', 'es'],
      { conditions: { [conditionId]: { rules: [] } } },
    );
    await harness.opened();

    expect(await harness.submit()).toBeNull();

    await waitFor(() =>
      expect(contentState(harness)).toBe(
        'Has a problem. Create or edit content contains conditional text or a conditional section with a case that has no rules. Add a rule to the case, or delete the case. The problem is in the español wording.',
      ),
    );
  });

  it('shows the language whose wording has the problem when a save is refused', async () => {
    const harness = openWithUnknownValueIn(
      { en: 'Hello', es: 'Hola {ghost}' },
      ['en', 'es'],
    );
    await harness.opened();
    expect(editingLanguage()).not.toHaveTextContent(/español/);

    expect(await harness.submit()).toBeNull();

    await waitFor(() => expect(editingLanguage()).toHaveTextContent(/español/));
  });

  it('stays in the language being edited when the problem is in that language', async () => {
    const harness = openWithUnknownValueIn(
      { en: 'Hello {ghost}', es: 'Hola' },
      ['en', 'es'],
    );
    await harness.opened();

    expect(await harness.submit()).toBeNull();

    await waitFor(() => expect(contentState(harness)).toContain(NOT_A_VALUE));
    expect(editingLanguage()).not.toHaveTextContent(/español/);
  });
});
