import { act, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { createMemoryEditorHost } from '../../testing/memoryEditorHost.tsx';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import { useResourceUrl } from '../useResourceUrl.ts';
import { protocolWith, withResources } from './resourcesFixture.tsx';

type Opened = Readonly<{ url: string; release: () => void }>;

const Shown = ({ id }: Readonly<{ id: string }>) => (
  <span>{useResourceUrl(id) ?? 'no-url'}</span>
);

/** Keeps each file closed until the test opens it. */
const setup = () => {
  const reads: ((opened: Opened | null) => void)[] = [];
  const openUrl = vi.fn(
    () =>
      new Promise<Opened | null>((resolve) => {
        reads.push(resolve);
      }),
  );
  const image = { type: 'image', name: 'a.png', source: 'a.png' } as const;
  const host = withResources(
    createMemoryEditorHost({
      protocol: protocolWith({ a1: image, a2: image }),
    }),
    { openUrl },
  );
  const view = renderWithEditorHost(<Shown id="a1" />, { host });
  const arrive = async (index: number, url: string) => {
    const release = vi.fn();
    await act(async () => reads[index]?.({ url, release }));
    return release;
  };
  return { ...view, arrive, openUrl };
};

it('releases a URL that arrives after the component unmounted', async () => {
  const { unmount, arrive } = setup();
  unmount();
  expect(await arrive(0, 'blob:late')).toHaveBeenCalledOnce();
});

it('releases a URL that arrives after the id changed, and keeps the new one', async () => {
  const { rerender, arrive } = setup();
  rerender(<Shown id="a2" />);

  expect(await arrive(0, 'blob:stale')).toHaveBeenCalledOnce();
  expect(screen.getByText('no-url')).toBeInTheDocument();

  const release = await arrive(1, 'blob:current');
  expect(screen.getByText('blob:current')).toBeInTheDocument();
  expect(release).not.toHaveBeenCalled();
});

it('releases the URL that it shows when the id changes', async () => {
  const { rerender, arrive } = setup();
  const release = await arrive(0, 'blob:shown');
  expect(screen.getByText('blob:shown')).toBeInTheDocument();
  expect(release).not.toHaveBeenCalled();

  rerender(<Shown id="a2" />);
  expect(release).toHaveBeenCalledOnce();
  expect(screen.getByText('no-url')).toBeInTheDocument();
});

it('releases the URL that it shows when it unmounts', async () => {
  const { unmount, arrive } = setup();
  const release = await arrive(0, 'blob:shown');
  expect(release).not.toHaveBeenCalled();

  unmount();
  expect(release).toHaveBeenCalledOnce();
});

it('opens the file again once a missing file has been supplied', async () => {
  const { host, openUrl } = setup();
  expect(openUrl).toHaveBeenCalledTimes(1);

  await act(async () => {
    await host.resources.replaceFile({
      resourceId: 'a1',
      file: new File(['pixels'], 'a.png', { type: 'image/png' }),
      mode: 'repairMissing',
    });
  });

  await waitFor(() => expect(openUrl.mock.calls.length).toBeGreaterThan(1));
});
