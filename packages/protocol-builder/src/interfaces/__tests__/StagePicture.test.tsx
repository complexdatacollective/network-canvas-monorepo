import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { IllustrationSettings } from '@codaco/interface-images/illustrationSettings';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { createValue } from '../../host/createValue.ts';
import type { ProtocolEditorHost } from '../../host/editorHost.ts';
import { EditorHostProvider } from '../../host/EditorHostProvider.tsx';
import {
  ResourceClientProvider,
  useResourceClient,
} from '../../resources/client.tsx';
import { ProtocolBuilderProvider } from '../../state/context.ts';
import { createMemoryEditorHost } from '../../testing/memoryEditorHost.tsx';
import StagePicture from '../StagePicture.tsx';

const settings = (
  background: IllustrationSettings['background'],
): IllustrationSettings => ({
  colors: { node: ['node-color-seq-4'] },
  background,
});

const image = (contents: string) => new Blob([contents], { type: 'image/png' });

const dataUrl = (contents: string) => `data:image/png;base64,${btoa(contents)}`;

const drawnImages = () =>
  [...document.querySelectorAll('image')].map((element) =>
    element.getAttribute('href'),
  );

const protocol = {
  schemaVersion: 9,
  name: 'Pictures',
  localization: { defaultLocale: 'en', locales: ['en'] },
  codebook: {},
  assetManifest: {
    map: { type: 'image', name: 'Map', source: 'map.png' },
    other: { type: 'image', name: 'Other', source: 'other.png' },
  },
  stages: [],
} satisfies CurrentProtocol;

const readBlob = vi.fn<ProtocolEditorHost['resources']['readBlob']>();
const reportError = vi.fn<ProtocolEditorHost['reportError']>();

/** A host of a protocol of its own, because the pictures are kept by protocol. */
const createHost = () => {
  const missing = createValue<ReadonlySet<string>>(new Set());
  const host = createMemoryEditorHost({ protocol });
  const snapshot = { ...host.protocol.getSnapshot(), protocolId: newId() };
  return {
    missing,
    host: {
      ...host,
      protocol: { ...host.protocol, getSnapshot: () => snapshot },
      resources: { ...host.resources, readBlob, missing: missing.readable },
      reportError,
    } satisfies ProtocolEditorHost,
  };
};

let created = 0;
const newId = () => {
  created += 1;
  return `protocol-${created}`;
};

beforeEach(() => {
  readBlob.mockReset();
  reportError.mockReset();
});

describe('StagePicture', () => {
  it('draws the stage’s colors, hidden from assistive technology', () => {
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
    readBlob.mockResolvedValue(image('map'));
    render(
      <EditorHostProvider host={createHost().host}>
        <StagePicture
          type="Sociogram"
          settings={settings({ assetId: 'map' })}
        />
        <StagePicture
          type="Narrative"
          settings={settings({ assetId: 'map' })}
        />
      </EditorHostProvider>,
    );

    await waitFor(() =>
      expect(drawnImages()).toEqual([dataUrl('map'), dataUrl('map')]),
    );
    expect(readBlob).toHaveBeenCalledTimes(1);
    expect(readBlob).toHaveBeenCalledWith('map');
  });

  it('has a blank background where there is no host to read the image', () => {
    const { container } = render(
      <StagePicture type="Sociogram" settings={settings({ assetId: 'map' })} />,
    );
    const blank = render(
      <StagePicture type="Sociogram" settings={settings('blank')} />,
    );

    expect(container.innerHTML).toBe(blank.container.innerHTML);
  });

  it('has a blank background and reports the problem when the image cannot be read', async () => {
    const problem = new Error('the file could not be read');
    readBlob.mockRejectedValue(problem);
    const { container } = render(
      <EditorHostProvider host={createHost().host}>
        <StagePicture
          type="Sociogram"
          settings={settings({ assetId: 'map' })}
        />
      </EditorHostProvider>,
    );

    await waitFor(() =>
      expect(reportError).toHaveBeenCalledWith(problem, 'readResource'),
    );
    const blank = render(
      <StagePicture type="Sociogram" settings={settings('blank')} />,
    );
    expect(container.innerHTML).toBe(blank.container.innerHTML);
  });

  it('draws the image when a missing file is supplied', async () => {
    readBlob.mockResolvedValue(image('map'));
    const { host, missing } = createHost();
    missing.set(new Set(['map']));
    render(
      <EditorHostProvider host={host}>
        <StagePicture
          type="Sociogram"
          settings={settings({ assetId: 'map' })}
        />
      </EditorHostProvider>,
    );
    expect(drawnImages()).toEqual([]);
    expect(readBlob).not.toHaveBeenCalled();

    act(() => missing.set(new Set()));

    await waitFor(() => expect(drawnImages()).toEqual([dataUrl('map')]));
  });

  it('draws a supplied image that was read before it was known to be missing', async () => {
    readBlob.mockResolvedValueOnce(null);
    const { host, missing } = createHost();
    render(
      <EditorHostProvider host={host}>
        <StagePicture
          type="Sociogram"
          settings={settings({ assetId: 'map' })}
        />
      </EditorHostProvider>,
    );
    await waitFor(() => expect(readBlob).toHaveBeenCalledTimes(1));
    act(() => missing.set(new Set(['map'])));
    expect(drawnImages()).toEqual([]);

    readBlob.mockResolvedValue(image('map'));
    act(() => missing.set(new Set()));

    await waitFor(() => expect(drawnImages()).toEqual([dataUrl('map')]));
  });

  it('draws an image that the open edit has imported and not yet saved', async () => {
    const host = createMemoryEditorHost({ protocol });
    const { protocolId } = host.protocol.getSnapshot();
    const ImportedPicture = () => {
      const client = useResourceClient();
      const [assetId, setAssetId] = useState('none');
      const importImage = async () => {
        const result = await client.stageUpload({
          kind: 'image',
          name: 'New map',
          source: 'new-map.png',
          contentType: 'image/png',
          bytes: Uint8Array.from(new TextEncoder().encode('new map')),
          requestId: 'import',
        });
        if (result.status === 'ok') setAssetId(result.data.id);
      };
      return (
        <>
          <button type="button" onClick={() => void importImage()}>
            Import
          </button>
          <StagePicture type="Sociogram" settings={settings({ assetId })} />
        </>
      );
    };
    render(
      <EditorHostProvider host={host}>
        <ProtocolBuilderProvider value={{ adapter: host.adapter, protocolId }}>
          <ResourceClientProvider>
            <ImportedPicture />
          </ResourceClientProvider>
        </ProtocolBuilderProvider>
      </EditorHostProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Import' }));

    await waitFor(() => expect(drawnImages()).toEqual([dataUrl('new map')]));
    expect(
      Object.keys(host.protocol.getSnapshot().protocol.assetManifest ?? {}),
    ).toEqual(['map', 'other']);
  });

  it('does not show one image while another is read', async () => {
    readBlob.mockResolvedValueOnce(image('first'));
    const { host } = createHost();
    const picture = (assetId: string) => (
      <EditorHostProvider host={host}>
        <StagePicture type="Sociogram" settings={settings({ assetId })} />
      </EditorHostProvider>
    );
    const { rerender } = render(picture('map'));
    await waitFor(() => expect(drawnImages()).toEqual([dataUrl('first')]));

    readBlob.mockReturnValue(new Promise(() => {}));
    rerender(picture('other'));

    expect(drawnImages()).toEqual([]);
  });
});
