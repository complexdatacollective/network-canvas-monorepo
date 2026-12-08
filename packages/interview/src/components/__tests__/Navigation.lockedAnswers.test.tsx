import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { getLocaleMetadata } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import { testId } from '../../__tests__/testIds';
import type { InterviewPayload } from '../../contract/types';
import Shell from '../../Shell';

vi.mock('../../hooks/useMediaQuery', () => ({ default: () => false }));

vi.mock('../../interfaces', async () => {
  const { default: PassphraseNotice } =
    await import('../../interfaces/Anonymisation/PassphraseNotice');
  const LockedInterface = () => <PassphraseNotice status="locked" />;

  return { default: () => LockedInterface };
});

globalThis.BASE_UI_ANIMATIONS_DISABLED = true;

class StubResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', StubResizeObserver);
});

const lockedPayload = () =>
  ({
    session: {
      id: 'session-1',
      startTime: '2026-01-01T00:00:00.000Z',
      finishTime: null,
      exportTime: null,
      lastUpdated: '2026-01-01T00:00:00.000Z',
      localeOptions: [getLocaleMetadata('en')],
      network: {
        ego: {
          [entityPrimaryKeyProperty]: 'ego-1',
          [entityAttributesProperty]: {},
        },
        nodes: [],
        edges: [],
      },
    },
    protocol: {
      id: 'protocol-1',
      hash: 'protocol-hash',
      importedAt: '2026-01-01T00:00:00.000Z',
      name: 'Locked answers protocol',
      schemaVersion: 9,
      localization: { defaultLocale: 'en', locales: ['en'] },
      codebook: { ego: { variables: {} }, node: {}, edge: {} },
      assets: [],
      stages: [
        {
          id: testId('locked-stage'),
          type: 'Information',
          label: { en: 'Locked stage' },
          content: { en: '# Locked stage' },
        },
      ],
    },
  }) satisfies InterviewPayload;

function renderInterview(payload: InterviewPayload) {
  render(
    <Shell
      payload={payload}
      onSync={() => Promise.resolve()}
      requestedLocales={[]}
      onFinish={() => Promise.resolve()}
      onRequestAsset={() => Promise.resolve('')}
      analytics={{ installationId: 'test', hostApp: 'test' }}
      disableAnalytics
    />,
  );
}

const LOCKED =
  'Some answers here are protected by your passphrase. Enter your passphrase to see and change them.';

describe('the navigation beside answers that are locked', () => {
  it('offers the passphrase when one can open them, and keeps a way to it once the offer is dismissed', async () => {
    renderInterview(lockedPayload());

    const banner = await screen.findByTestId('passphrase-banner');
    expect(banner).toHaveAccessibleName(LOCKED);
    expect(
      screen.queryByRole('button', { name: 'Passphrase' }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      within(banner.parentElement!).getByRole('button', { name: 'Close' }),
    );

    const key = await screen.findByRole('button', { name: 'Passphrase' });
    expect(key).toHaveAccessibleDescription(LOCKED);
  });
});
