import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { routeFocusTargetProps } from '@codaco/fresco-ui/navigation/RouteFocus';
import { createProtocolObjectId } from '@codaco/protocol-validation';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import {
  createMemoryEditorHost,
  type MemoryEditorHost,
} from '../../testing/memoryEditorHost.tsx';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import LanguageChooserAlert from '../LanguageChooserAlert.tsx';
import { replaceProtocol } from './replaceProtocol.ts';

const information = {
  id: createProtocolObjectId(),
  type: 'Information' as const,
  label: 'Welcome',
  content: { en: '# Hello', fr: '# Bonjour' },
};

const chooser = {
  id: createProtocolObjectId(),
  type: 'LanguageChooser' as const,
  label: 'Language',
  title: { en: 'Choose a language', fr: 'Choisissez une langue' },
};

const protocol = (
  locales: string[],
  stages: CurrentProtocol['stages'] = [information],
): CurrentProtocol => ({
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales },
  assetManifest: {},
  codebook: { node: {}, edge: {}, ego: {} },
  stages,
});

const renderAlert = (host: MemoryEditorHost) =>
  renderWithEditorHost(
    <>
      <h1 {...routeFocusTargetProps}>Stages</h1>
      <LanguageChooserAlert />
    </>,
    { host },
  );

const TITLE = 'Participants can’t choose a language';
const DISMISS_BUTTON = {
  name: 'Dismiss the note that participants can’t choose a language',
};

describe('LanguageChooserAlert', () => {
  it('explains that browser detection picks the language when there is no chooser', () => {
    renderAlert(createMemoryEditorHost({ protocol: protocol(['en', 'fr']) }));

    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(
      screen.getByText(
        /opens in the language that best matches the participant’s browser settings/,
      ),
    ).toBeInTheDocument();
  });

  it('says nothing for a protocol with one language', () => {
    renderAlert(createMemoryEditorHost({ protocol: protocol(['en']) }));

    expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
  });

  it('goes away once a Language Chooser stage is added', async () => {
    const host = createMemoryEditorHost({ protocol: protocol(['en', 'fr']) });
    renderAlert(host);
    expect(screen.getByText(TITLE)).toBeInTheDocument();

    await act(() =>
      replaceProtocol(host, protocol(['en', 'fr'], [chooser, information])),
    );

    expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
  });

  it('dismisses the note, hands focus to the heading, and remembers it', async () => {
    const host = createMemoryEditorHost({ protocol: protocol(['en', 'fr']) });
    const user = userEvent.setup();
    renderAlert(host);

    await user.click(screen.getByRole('button', DISMISS_BUTTON));

    expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Stages' })).toHaveFocus();
    expect(host.preferences.languageChooserNoteDismissed.getSnapshot()).toBe(
      true,
    );
  });
});
