import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { testId } from '@codaco/protocol-builder-core/testing/testId';

import type { ProtocolLocalization } from '../../../localization/localizedText.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import {
  mountedAs,
  stageNameInput,
} from '../../__tests__/formEditorHarness.tsx';
import { languageChooserStageEditor } from '../LanguageChooserStageEditor.ts';

/** See `editors/__tests__/formEditorHarness.tsx` for why the stand-in. */
vi.mock('../../../fields/RichTextField.tsx', () => ({
  default: ({
    id,
    name,
    value,
    onChange,
  }: Readonly<{
    id?: string;
    name?: string;
    value?: unknown;
    onChange?: (next: string) => void;
  }>) => (
    <input
      id={id}
      name={name}
      value={typeof value === 'string' ? value : ''}
      onChange={(event) => onChange?.(event.target.value)}
    />
  ),
}));

/** The all-interfaces fixture is written in this one language. */
const FIXTURE_LANGUAGE = 'en-US';

// Declared out of alphabetical order, which the list does not follow.
const THREE_LANGUAGES: ProtocolLocalization = {
  defaultLocale: FIXTURE_LANGUAGE,
  locales: ['ar', FIXTURE_LANGUAGE, 'fr'],
};

const ENGLISH_AND_FRENCH: ProtocolLocalization = {
  defaultLocale: FIXTURE_LANGUAGE,
  locales: [FIXTURE_LANGUAGE, 'fr'],
};

const openStage = (fields: SectionDoc = {}) => ({
  stage: {
    id: testId('language-chooser-stage'),
    type: 'LanguageChooser' as const,
    fields: {
      label: 'Language',
      title: { [FIXTURE_LANGUAGE]: 'Choose a language' },
      ...fields,
    },
  },
  editor: mountedAs(languageChooserStageEditor.LanguageChooser),
});

describe('the editor for the stage where a participant chooses a language', () => {
  it('lists the protocol languages with controls that change them', async () => {
    const harness = renderStageEditor({
      ...openStage(),
      localization: THREE_LANGUAGES,
    });
    await harness.opened();

    expect(
      screen
        .getAllByRole('button', { name: /^Remove / })
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Remove American English', 'Remove Arabic', 'Remove French']);
    const arabic = screen.getByText('العربية');
    expect(arabic).toHaveAttribute('lang', 'ar');
    expect(arabic).toHaveAttribute('dir', 'rtl');
    expect(
      screen.getByRole('combobox', { name: 'Default language' }),
    ).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Add languages' })).toBeEnabled();
  });

  it('does not let a person who can only read the protocol change its languages', async () => {
    const harness = renderStageEditor({
      ...openStage(),
      localization: THREE_LANGUAGES,
      readOnly: true,
    });
    await harness.opened();

    expect(
      screen.getByRole('combobox', { name: 'Default language' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Add languages' }),
    ).toBeDisabled();
  });

  it('says a protocol in one language offers participants a single choice', () => {
    renderStageEditor(openStage());

    expect(screen.getAllByRole('button', { name: /^Remove / })).toHaveLength(1);
    expect(
      screen.getByText(/^This protocol is written in one language/),
    ).toBeInTheDocument();
  });

  it('saves a stage it opened unchanged', async () => {
    const harness = renderStageEditor({
      ...openStage({ interviewScript: 'Help the participant choose.' }),
      localization: ENGLISH_AND_FRENCH,
    });

    await harness.roundTrip();
  });

  it('saves a new stage in each language without the heading Network Canvas supplies', async () => {
    const harness = renderStageEditor({
      create: { type: 'LanguageChooser', position: 0 },
      editor: mountedAs(languageChooserStageEditor.LanguageChooser),
      localization: ENGLISH_AND_FRENCH,
    });
    await waitFor(() => expect(stageNameInput()).not.toHaveValue(''));
    // The interview shows the heading for a stage that holds none.
    const saved = await harness.submit();
    expect(saved?.stageDocument).not.toHaveProperty('title');
  });

  it('saves the heading the researcher writes', async () => {
    const harness = renderStageEditor(openStage());
    const user = userEvent.setup();
    // Off over the supplied wording of a single language.
    await user.click(
      await screen.findByRole('switch', { name: 'Customize built-in wording' }),
    );
    // Editable once the editing language is known.
    await waitFor(() =>
      expect(
        screen.getByRole('textbox', { name: 'Heading' }),
      ).not.toHaveAttribute('readonly'),
    );
    const heading = screen.getByRole('textbox', { name: 'Heading' });
    expect(heading).toHaveTextContent('Choose a language');
    await user.clear(heading);
    await user.type(heading, 'Pick the language you prefer');

    const saved = await harness.submit();
    expect(saved?.stageDocument).toMatchObject({
      title: { [FIXTURE_LANGUAGE]: 'Pick the language you prefer' },
    });
  });

  it('saves a new stage with nothing but the name it proposes', async () => {
    const harness = renderStageEditor({
      create: { type: 'LanguageChooser', position: 0 },
      editor: mountedAs(languageChooserStageEditor.LanguageChooser),
    });
    await waitFor(() => expect(stageNameInput()).not.toHaveValue(''));
    const proposed = stageNameInput().value;
    expect(proposed).toMatch(/^Language Chooser/);

    const saved = await harness.submit();
    expect(saved?.stageDocument).toEqual({
      id: expect.any(String),
      type: 'LanguageChooser',
      label: proposed,
    });
  });

  it('needs a heading for a new stage in a language Network Canvas has no wording in', async () => {
    const user = userEvent.setup();
    const harness = renderStageEditor({
      create: { type: 'LanguageChooser', position: 0 },
      editor: mountedAs(languageChooserStageEditor.LanguageChooser),
      localization: { defaultLocale: 'en-GB', locales: ['en-GB'] },
    });
    // The stage's name is not in the protocol's language: it is proposed in
    // the language of the interface, which is English here.
    await waitFor(() => expect(stageNameInput()).not.toHaveValue(''));
    const proposed = stageNameInput().value;
    expect(proposed).toMatch(/^Language Chooser/);

    // en-GB is not a language Network Canvas supplies wording in, so there is
    // no heading to show in the protocol's default language. That is said
    // only once the researcher tries to save.
    const heading = await screen.findByRole('textbox', { name: 'Heading' });
    expect(heading).toHaveTextContent('');
    expect(screen.queryByText('This field is required.')).toBeNull();
    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText('This field is required.'),
    ).toBeInTheDocument();

    await user.type(heading, 'Choose a language');
    const saved = await harness.submit();
    expect(saved?.stageDocument).toEqual({
      id: expect.any(String),
      type: 'LanguageChooser',
      label: proposed,
      title: { 'en-GB': 'Choose a language' },
    });
  });
});
