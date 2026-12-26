import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { IllustrationSettings } from '@codaco/interface-images/illustrationSettings';

const store = vi.hoisted(() => ({
  version: 0,
  listeners: new Set<() => void>(),
  getAssetById: vi.fn(),
}));

vi.mock('~/utils/activeProtocolScope', () => ({
  getActiveProtocolScope: () => 'protocol-1',
}));

vi.mock('~/utils/assetUtils', () => ({
  getAssetById: store.getAssetById,
  getAssetStoreVersion: () => store.version,
  subscribeToAssetStore: (listener: () => void) => {
    store.listeners.add(listener);
    return () => store.listeners.delete(listener);
  },
}));

import StagePicture from '../StagePicture';

const settings = (
  background: IllustrationSettings['background'],
): IllustrationSettings => ({
  colors: { node: ['node-color-seq-4'] },
  background,
});

const storedImage = (contents: string) => ({
  id: 'map',
  name: 'map.png',
  data: new Blob([contents], { type: 'image/png' }),
});

const dataUrl = (contents: string) => `data:image/png;base64,${btoa(contents)}`;

const drawnImages = () =>
  [...document.querySelectorAll('image')].map((image) =>
    image.getAttribute('href'),
  );

const renderWithQueries = (ui: ReactNode) =>
  render(ui, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });

let client: QueryClient;

beforeEach(() => {
  client = new QueryClient();
  store.version = 0;
  store.listeners.clear();
  store.getAssetById.mockReset();
});

describe('StagePicture', () => {
  it('draws the stage’s colors, hidden from assistive technology', () => {
    // No query client: a stage without an image background reads nothing.
    const { container } = render(
      <StagePicture type="Sociogram" settings={settings('circles')} />,
    );

    expect(
      container
        .querySelector<SVGElement>('svg [style]')
        ?.style.getPropertyValue('--illustration-node-0'),
    ).toBe('var(--node-4)');
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('draws the image background, which every picture shares', async () => {
    store.getAssetById.mockResolvedValue(storedImage('map'));
    renderWithQueries(
      <>
        <StagePicture
          type="Sociogram"
          settings={settings({ assetId: 'map' })}
        />
        <StagePicture
          type="Narrative"
          settings={settings({ assetId: 'map' })}
        />
      </>,
    );

    await waitFor(() =>
      expect(drawnImages()).toEqual([dataUrl('map'), dataUrl('map')]),
    );
    expect(store.getAssetById).toHaveBeenCalledTimes(1);
    expect(store.getAssetById).toHaveBeenCalledWith('map', 'protocol-1');
  });

  it('has a blank background when the image is not stored', async () => {
    store.getAssetById.mockResolvedValue(undefined);
    const { container } = renderWithQueries(
      <StagePicture type="Sociogram" settings={settings({ assetId: 'map' })} />,
    );
    const blank = render(
      <StagePicture type="Sociogram" settings={settings('blank')} />,
    );
    const drawnBlank = blank.container.innerHTML;

    expect(container.innerHTML).toBe(drawnBlank);
    await waitFor(() =>
      expect(client.getQueryCache().getAll()[0]?.state.status).toBe('error'),
    );
    expect(container.innerHTML).toBe(drawnBlank);
  });

  it('keeps the earlier picture while a newer version of the file is read', async () => {
    store.getAssetById.mockResolvedValue(storedImage('first'));
    renderWithQueries(
      <StagePicture type="Sociogram" settings={settings({ assetId: 'map' })} />,
    );
    await waitFor(() => expect(drawnImages()).toEqual([dataUrl('first')]));

    let finishReading = (_stored: ReturnType<typeof storedImage>) => {};
    store.getAssetById.mockReturnValue(
      new Promise((resolve) => {
        finishReading = resolve;
      }),
    );
    act(() => {
      store.version += 1;
      for (const listener of store.listeners) listener();
    });
    await waitFor(() => expect(store.getAssetById).toHaveBeenCalledTimes(2));
    expect(drawnImages()).toEqual([dataUrl('first')]);

    finishReading(storedImage('second'));
    await waitFor(() => expect(drawnImages()).toEqual([dataUrl('second')]));
  });

  it('does not show one image while another is read', async () => {
    store.getAssetById.mockResolvedValueOnce(storedImage('first'));
    const { rerender } = renderWithQueries(
      <StagePicture type="Sociogram" settings={settings({ assetId: 'map' })} />,
    );
    await waitFor(() => expect(drawnImages()).toEqual([dataUrl('first')]));

    store.getAssetById.mockReturnValue(new Promise(() => {}));
    rerender(
      <StagePicture
        type="Sociogram"
        settings={settings({ assetId: 'other' })}
      />,
    );

    expect(drawnImages()).toEqual([]);
  });
});
