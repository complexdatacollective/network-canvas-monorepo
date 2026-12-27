import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { protocolSections } from '@codaco/protocol-builder-core/sections/protocol-sections';
import { fixtureProtocol } from '@codaco/protocol-builder/testing/protocolFixture';
import { LeaveGuardProvider } from '~/components/navigation/LeaveGuard';
import { isFrescoPreviewPayload } from '~/components/preview/frescoPreviewPayload';
import Providers from '~/components/Providers';
import { FrescoI18nProvider } from '~/i18n/FrescoI18nProvider';

import ConnectedWorkspace from '../ConnectedWorkspace';
import { studySummary } from './summaries';

const { push, editProtocolFromVersion } = vi.hoisted(() => ({
  push: vi.fn(),
  editProtocolFromVersion: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/protocols/study/v3/stages',
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({
    push,
    replace: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  }),
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('~/actions/upgradeProtocol', () => ({}));
vi.mock('~/actions/importProtocol', () => ({}));
vi.mock('~/actions/protocols', () => ({}));
vi.mock('~/actions/draftSummary', () => ({ readDraftSummary: vi.fn() }));
vi.mock('~/actions/protocolVersions', () => ({}));
vi.mock('~/actions/createProtocol', () => ({}));
vi.mock('~/actions/protocolDrafts', () => ({ editProtocolFromVersion }));
vi.mock('~/actions/protocolEditing', () => ({
  isProtocolDeleted: vi.fn(),
  readApiKeyOrigins: vi.fn(),
  readVersionForEditor: () =>
    Promise.resolve({
      sections: Object.fromEntries(protocolSections(fixtureProtocol())),
      apiKeyOrigins: [],
    }),
}));

afterEach(() => vi.unstubAllGlobals());

const openVersion = () =>
  act(async () => {
    render(
      <FrescoI18nProvider
        initial={{
          locale: 'en',
          preference: null,
          requested: ['en'],
          userId: 'user',
        }}
        messages={{}}
      >
        <Providers disableAnimations nuqsAdapter={NuqsTestingAdapter}>
          <LeaveGuardProvider>
            <ConnectedWorkspace userId="ada" summary={studySummary} source="v3">
              {null}
            </ConnectedWorkspace>
          </LeaveGuardProvider>
        </Providers>
      </FrescoI18nProvider>,
    );
  });

describe('the page that is connected to the server', () => {
  it('shows that the draft is being made from a version', async () => {
    let answer = (_: unknown) => {};
    editProtocolFromVersion.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    await openVersion();
    const button = await screen.findByRole('button', {
      name: 'Edit from this version',
    });
    fireEvent.click(button);
    await waitFor(() =>
      expect(button).toHaveAttribute('aria-disabled', 'true'),
    );
    expect(button).toHaveAccessibleDescription('Please wait a moment.');
    fireEvent.click(button);
    await waitFor(() => expect(editProtocolFromVersion).toHaveBeenCalledOnce());
    expect(push).not.toHaveBeenCalled();
    await act(async () => answer({ status: 'open' }));
    await waitFor(() => expect(push).toHaveBeenCalledOnce());
    expect(button).not.toHaveAttribute('aria-disabled');
  });

  it('opens the preview window with its Preview button', async () => {
    const popup = { postMessage: vi.fn(), close: vi.fn(), closed: false };
    const openWindow = vi.fn(() => popup);
    vi.stubGlobal('open', openWindow);
    await openVersion();
    fireEvent.click(await screen.findByRole('button', { name: 'Preview' }));
    expect(openWindow).toHaveBeenCalledExactlyOnceWith(
      '/preview',
      '_blank',
      expect.any(String),
    );
    const event = new MessageEvent('message', {
      data: { type: 'preview:ready' },
      origin: window.location.origin,
    });
    Object.defineProperty(event, 'source', { value: popup });
    act(() => {
      window.dispatchEvent(event);
    });
    const payload: unknown = popup.postMessage.mock.calls[0]?.[0];
    if (!isFrescoPreviewPayload(payload)) throw new Error('No payload');
    expect(payload).toMatchObject({
      lineageId: 'study',
      source: 'v3',
      version: 3,
      startStage: 0,
    });
    expect(payload.protocol.stages).toHaveLength(
      fixtureProtocol().stages.length,
    );
  });
});
