import { act, fireEvent, screen } from '@testing-library/react';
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
import LocalizationAlert from '../LocalizationAlert.tsx';
import { createReplaceableHost } from './replaceableHost.ts';

// Each stage is missing its content in French, so n stages are n missing
// translations.
const stage = (index: number) => ({
  id: createProtocolObjectId(),
  type: 'Information' as const,
  label: `Label ${index}`,
  content: { en: `# Title ${index}` },
});

const protocolWithStages = (count: number): CurrentProtocol => ({
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en', 'fr'] },
  assetManifest: {},
  codebook: { node: {}, edge: {}, ego: {} },
  stages: Array.from({ length: count }, (_, index) => stage(index)),
});

const renderAlert = (host: MemoryEditorHost) =>
  renderWithEditorHost(
    <>
      <h1 {...routeFocusTargetProps}>Stages</h1>
      <LocalizationAlert />
    </>,
    { host },
  );

const MISSING_NOTE =
  'Some wording isn’t translated into French yet. Participants see it in another language instead.';

const DISMISS_BUTTON = { name: 'Dismiss the note about missing translations' };

const dismissedAt = (host: MemoryEditorHost) =>
  host.preferences.dismissedMissingTranslations.getSnapshot();

describe('LocalizationAlert', () => {
  it('names the languages that have gaps, alphabetically, as a calm note', () => {
    const host = createMemoryEditorHost({
      protocol: {
        ...protocolWithStages(0),
        localization: {
          defaultLocale: 'en',
          locales: ['en', 'fr', 'de', 'bo'],
        },
        stages: [
          {
            id: createProtocolObjectId(),
            type: 'Information',
            label: 'Welcome',
            content: { en: '# Hello', de: '# Hallo' },
          },
        ],
      },
    });
    renderAlert(host);

    expect(
      screen.getByText('Not everything is translated yet'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Some wording isn’t translated into French and Tibetan yet. Participants see it in another language instead.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      /Information: Not everything is translated yet/,
    );
    fireEvent.click(
      screen.getByRole('link', { name: 'Show missing translations' }),
    );
    expect(host.places).toEqual([
      { page: 'translations', missing: { kind: 'any' } },
    ]);
  });

  it('dismisses the note, hands focus to the page heading, and remembers it', async () => {
    const host = createMemoryEditorHost({ protocol: protocolWithStages(2) });
    const user = userEvent.setup();
    renderAlert(host);

    expect(screen.getByText(MISSING_NOTE)).toBeInTheDocument();
    await user.click(screen.getByRole('button', DISMISS_BUTTON));

    expect(screen.queryByText(MISSING_NOTE)).not.toBeInTheDocument();
    expect(dismissedAt(host)).toBe(2);
    expect(screen.getByRole('heading', { name: 'Stages' })).toHaveFocus();
  });

  it.each([2, 1])(
    'stays hidden while the missing count is the same or lower: %i',
    (count) => {
      const host = createMemoryEditorHost({
        protocol: protocolWithStages(count),
      });
      host.preferences.dismissMissingTranslations(2);
      renderAlert(host);

      expect(screen.queryByText(MISSING_NOTE)).not.toBeInTheDocument();
    },
  );

  it('returns when more translations are missing than when it was dismissed', () => {
    const { host, replaceProtocol } = createReplaceableHost(
      protocolWithStages(1),
    );
    host.preferences.dismissMissingTranslations(1);
    renderAlert(host);
    expect(screen.queryByText(MISSING_NOTE)).not.toBeInTheDocument();

    act(() => replaceProtocol(protocolWithStages(2)));

    expect(screen.getByText(MISSING_NOTE)).toBeInTheDocument();
    expect(screen.getByRole('button', DISMISS_BUTTON)).toBeInTheDocument();
  });

  describe('when fewer translations are missing than when it was dismissed', () => {
    it('brings the note back for gaps that appear after a partial fix', () => {
      const { host, replaceProtocol } = createReplaceableHost(
        protocolWithStages(5),
      );
      host.preferences.dismissMissingTranslations(5);
      renderAlert(host);

      act(() => replaceProtocol(protocolWithStages(1)));
      expect(dismissedAt(host)).toBe(1);
      expect(screen.queryByText(MISSING_NOTE)).not.toBeInTheDocument();

      act(() => replaceProtocol(protocolWithStages(2)));
      expect(screen.getByText(MISSING_NOTE)).toBeInTheDocument();
    });

    it('lowers the stored count to zero while the note is not shown', () => {
      const { host, replaceProtocol } = createReplaceableHost(
        protocolWithStages(0),
      );
      host.preferences.dismissMissingTranslations(3);
      renderAlert(host);
      expect(dismissedAt(host)).toBe(0);

      act(() => replaceProtocol(protocolWithStages(1)));
      expect(screen.getByText(MISSING_NOTE)).toBeInTheDocument();
    });

    it('leaves the stored count alone when the count is equal or higher', () => {
      const { host, replaceProtocol } = createReplaceableHost(
        protocolWithStages(2),
      );
      host.preferences.dismissMissingTranslations(2);
      renderAlert(host);
      expect(dismissedAt(host)).toBe(2);

      act(() => replaceProtocol(protocolWithStages(4)));
      expect(dismissedAt(host)).toBe(2);
    });

    it('writes nothing when no dismissal is stored', () => {
      const host = createMemoryEditorHost({ protocol: protocolWithStages(0) });
      renderAlert(host);

      expect(dismissedAt(host)).toBeNull();
    });
  });
});
