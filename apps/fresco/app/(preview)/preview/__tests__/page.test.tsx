import { render, screen } from '@testing-library/react';
import { act, type ReactElement } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

import PreviewPage from '../page';

const { requirePageAuth, requireAppNotExpired } = vi.hoisted(() => ({
  requirePageAuth: vi.fn(),
  requireAppNotExpired: vi.fn(),
}));
vi.mock('~/lib/auth/guards', () => ({ requirePageAuth }));
vi.mock('~/queries/appSettings', () => ({ requireAppNotExpired }));
vi.mock('~/i18n/server', () => ({ getServerIntl: vi.fn() }));
vi.mock('~/components/preview/PreviewLoader', () => ({
  default: () => <p>The preview</p>,
  PreviewLoading: () => null,
}));

/** The part of the page that a server renders for this request. */
const renderPage = async () => {
  const { props } = PreviewPage() as ReactElement<{
    children: ReactElement<object, () => Promise<ReactElement>>;
  }>;
  const shown = await props.children.type();
  await act(async () => render(shown));
};

beforeEach(() => {
  requirePageAuth.mockReset().mockResolvedValue({});
  requireAppNotExpired.mockReset().mockResolvedValue(undefined);
});

it('shows the preview to a person who is signed in', async () => {
  await renderPage();
  expect(screen.getByText('The preview')).toBeInTheDocument();
});

it.each([
  ['is not signed in', requirePageAuth],
  ['uses an installation that has expired', requireAppNotExpired],
])('sends away a visitor who %s', async (_, guard) => {
  guard.mockRejectedValue(new Error('NEXT_REDIRECT'));
  await expect(renderPage()).rejects.toThrow('NEXT_REDIRECT');
  expect(screen.queryByText('The preview')).not.toBeInTheDocument();
});
