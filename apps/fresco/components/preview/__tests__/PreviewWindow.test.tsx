import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppI18nProvider } from '@codaco/app-i18n/react';
import { createProtocolObjectId } from '@codaco/protocol-validation';
import { frescoLocales } from '~/i18n/locales';

import type { FrescoPreviewPayload } from '../frescoPreviewPayload';
import PreviewWindow from '../PreviewWindow';
import { launchPayload } from './launchPayload';

type ShellProps = ComponentProps<typeof import('@codaco/interview').Shell>;

const { shell } = vi.hoisted(() => ({
  shell: vi.fn<(props: ShellProps) => void>(),
}));
vi.mock('@codaco/interview', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@codaco/interview')>()),
  Shell: (props: ShellProps) => {
    shell(props);
    return <p>The interview</p>;
  },
}));

const mapKey = createProtocolObjectId();
const photo = createProtocolObjectId();
const opener = { postMessage: vi.fn() };
const fetchMock = vi.fn((_url: string) =>
  Promise.resolve(
    Response.json({
      files: { [photo]: '/api/assets/photo.png' },
      keys: { [mapKey]: 'real-value' },
    }),
  ),
);

const withResources = (): FrescoPreviewPayload => {
  const payload = launchPayload();
  return {
    ...payload,
    protocol: {
      ...payload.protocol,
      name: 'Transnational Networks',
      assetManifest: {
        [mapKey]: { type: 'apikey', name: 'Map', value: 'placeholder' },
        [photo]: { type: 'image', name: 'Photo', source: 'photo.png' },
      },
    },
  };
};

const setOpener = (value: unknown) =>
  Object.defineProperty(window, 'opener', { value, configurable: true });

const deliver = (
  data: unknown,
  {
    source = opener,
    origin = window.location.origin,
  }: object & {
    source?: unknown;
    origin?: string;
  } = {},
) =>
  act(() => {
    const event = new MessageEvent('message', { data, origin });
    Object.defineProperty(event, 'source', { value: source });
    window.dispatchEvent(event);
  });

const open = () =>
  render(
    <AppI18nProvider locale="en" locales={frescoLocales} messages={{}}>
      <PreviewWindow />
    </AppI18nProvider>,
  );

const interview = async () => {
  await screen.findByText('The interview');
  const props = shell.mock.calls.at(-1)?.[0];
  if (!props) throw new Error('The interview is not shown');
  return props;
};

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  vi.stubGlobal('fetch', fetchMock);
  setOpener(opener);
});

afterEach(() => {
  vi.unstubAllGlobals();
  setOpener(null);
});

describe('the preview window', () => {
  it('reads the keys and the addresses of the files itself', async () => {
    open();
    deliver(withResources());
    const { payload, onRequestAsset } = await interview();
    expect(
      payload.protocol.assets.find(({ assetId }) => assetId === mapKey),
    ).toMatchObject({ value: 'real-value' });
    await expect(onRequestAsset(photo)).resolves.toBe('/api/assets/photo.png');
    await expect(onRequestAsset('unknown')).rejects.toThrow();
    expect(fetchMock.mock.calls).toEqual([
      ['/api/protocol-preview/study/draft'],
    ]);
  });

  it('says what is previewed, and that nothing is saved', async () => {
    open();
    deliver(withResources());
    await interview();
    const header = screen.getByRole('banner');
    expect(header).toHaveTextContent('Transnational Networks');
    expect(header).toHaveTextContent('Draft of version 4');
    expect(header).toHaveTextContent('Nothing that you enter here is saved.');
    expect(header).not.toHaveTextContent('example data');

    deliver({ ...withResources(), source: 'v2', version: 2 });
    await waitFor(() => expect(header).toHaveTextContent('Version 2'));
    deliver({ ...withResources(), useSyntheticData: true });
    await waitFor(() =>
      expect(header).toHaveTextContent('This preview uses example data.'),
    );
  });

  it('ignores a message from another site or another window', async () => {
    open();
    deliver(withResources(), { origin: 'https://other.example' });
    deliver(withResources(), { source: { postMessage: vi.fn() } });
    // A message that is accepted shows the header at once.
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    deliver(withResources());
    expect(screen.getByRole('banner')).toBeInTheDocument();
    await interview();
  });

  it('sends nothing to the server while answers change or at the end', async () => {
    const beacon = vi.fn(() => true);
    Object.defineProperty(window.navigator, 'sendBeacon', {
      value: beacon,
      configurable: true,
    });
    open();
    deliver(withResources());
    const { payload, onSync, onFinish } = await interview();
    fetchMock.mockClear();
    await onSync(payload.session.id, payload.session, {
      immediate: true,
      unloading: true,
    });
    await onFinish(
      payload.session.id,
      { stageId: 'finish', outcome: 'completed' },
      new AbortController().signal,
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(beacon).not.toHaveBeenCalled();
  });

  it('starts again with a new interview, and keeps the focus', async () => {
    open();
    deliver(withResources());
    const first = (await interview()).payload.session.id;
    const button = screen.getByRole('button', { name: 'Start again' });
    button.focus();
    fireEvent.click(button);
    expect(screen.queryByText('The interview')).not.toBeInTheDocument();
    expect(opener.postMessage).toHaveBeenCalledTimes(2);
    deliver(withResources());
    expect((await interview()).payload.session.id).not.toBe(first);
    expect(button).toHaveFocus();
  });

  it('closes with its button', async () => {
    const close = vi.spyOn(window, 'close').mockReturnValue(undefined);
    open();
    deliver(withResources());
    await interview();
    fireEvent.click(screen.getByRole('button', { name: 'Close preview' }));
    expect(close).toHaveBeenCalledOnce();
  });

  it('says that the preview could not be built when the keys cannot be read', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }));
    open();
    deliver(withResources());
    expect(
      await screen.findByRole('heading', {
        name: "Couldn't build the preview",
      }),
    ).toBeInTheDocument();
    expect(shell).not.toHaveBeenCalled();
  });

  it('leads to the protocol after a reload without the page that opened it', async () => {
    const { unmount } = open();
    deliver(withResources());
    await interview();
    unmount();
    setOpener(null);
    open();
    expect(
      screen.getByRole('heading', { name: 'This preview has ended' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'the protocol' })).toHaveAttribute(
      'href',
      '/dashboard/protocols/study',
    );
  });

  it('leads to the protocols when it was never given one', () => {
    setOpener(null);
    open();
    expect(screen.getByRole('link', { name: 'the protocol' })).toHaveAttribute(
      'href',
      '/dashboard/protocols',
    );
  });
});
