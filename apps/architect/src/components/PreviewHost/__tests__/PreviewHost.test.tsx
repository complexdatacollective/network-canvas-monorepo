import { act, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Shell } from '@codaco/interview';
import { fixtureProtocol } from '@codaco/protocol-builder/testing/protocolFixture';

import type { ArchitectPreviewPayload } from '../architectPreviewPayload';
import { PreviewHost } from '../PreviewHost';

type ShellProps = ComponentProps<typeof Shell>;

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

const photo = new Blob(['photo'], { type: 'image/png' });
const payload: ArchitectPreviewPayload = {
  type: 'preview:payload',
  protocol: fixtureProtocol(),
  protocolId: 'library-row-1',
  startStage: 0,
  useSyntheticData: false,
  earlierStageData: false,
  respectSkipLogic: true,
  memoryAssets: [{ assetId: 'photo', name: 'photo', data: photo }],
};

/**
 * Architect's side of the shared preview: where the files of the interview
 * come from. What the preview does with the protocol is tested with
 * `PreviewSession`.
 */
describe('PreviewHost', () => {
  const originalOpener: unknown = window.opener;
  const opener = { postMessage: vi.fn() };
  const createObjectURL = vi.fn((_file: unknown) => 'blob:photo');

  beforeEach(() => {
    Object.defineProperty(window, 'opener', {
      value: opener,
      configurable: true,
    });
    vi.spyOn(URL, 'createObjectURL').mockImplementation(createObjectURL);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, 'opener', {
      value: originalOpener,
      configurable: true,
    });
  });

  it('gives the interview the files that arrived with the protocol, and refuses one that it does not have', async () => {
    render(<PreviewHost />);
    const event = new MessageEvent('message', {
      data: payload,
      origin: window.location.origin,
    });
    Object.defineProperty(event, 'source', { value: opener });
    act(() => {
      window.dispatchEvent(event);
    });
    await screen.findByText('The interview');
    const requestAsset = shell.mock.lastCall?.[0].onRequestAsset;
    if (requestAsset === undefined) throw new Error('no resolver');

    await expect(requestAsset('photo')).resolves.toBe('blob:photo');
    expect(createObjectURL).toHaveBeenCalledExactlyOnceWith(photo);
    await expect(requestAsset('absent')).rejects.toThrow(/absent/);
  });

  it('names Architect when the protocol does not arrive', () => {
    vi.useFakeTimers();
    try {
      render(<PreviewHost />);
      act(() => {
        vi.advanceTimersByTime(5_000);
      });
      expect(
        screen.getByText("Couldn't reach the Architect tab"),
      ).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
