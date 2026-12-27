import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { EditorPreview } from '../../host/editorHost.ts';
import {
  createMemoryEditorHost,
  type MemoryEditorHost,
} from '../../testing/memoryEditorHost.tsx';
import { fixtureProtocol } from '../../testing/protocolFixture.ts';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import { usePreviewLauncher } from '../usePreviewLauncher.ts';

const protocol = fixtureProtocol();
const target = { protocol, startStage: 1 };
const launch = {
  ...target,
  useSyntheticData: true,
  earlierStageData: true,
  respectSkipLogic: true,
};

type GetTarget = Parameters<typeof usePreviewLauncher<[]>>[0];

function Launcher({ getTarget }: Readonly<{ getTarget: GetTarget }>) {
  const { preview, isOpening } = usePreviewLauncher(getTarget);
  return (
    <button type="button" onClick={() => void preview()}>
      {isOpening ? 'Opening' : 'Preview'}
    </button>
  );
}

const setUp = ({
  open = async (launched) => ({
    kind: (await launched) === null ? 'withdrawn' : 'delivered',
  }),
  getTarget = () => target,
}: Readonly<{
  open?: EditorPreview['open'];
  getTarget?: GetTarget;
}> = {}) => {
  const memory = createMemoryEditorHost({ protocol });
  const opened = vi.fn(open);
  const recordEvent = vi.fn();
  const reportError = vi.fn();
  const host: MemoryEditorHost = {
    ...memory,
    preview: { ...memory.preview, open: opened },
    recordEvent,
    reportError,
  };
  renderWithEditorHost(<Launcher getTarget={getTarget} />, { host });
  return { opened, recordEvent, reportError };
};

const press = () => fireEvent.click(screen.getByRole('button'));

describe('usePreviewLauncher', () => {
  it('opens a known target in the click, with the options of the researcher', async () => {
    const { opened, recordEvent } = setUp();
    press();
    expect(opened).toHaveBeenCalledExactlyOnceWith(launch);
    await waitFor(() =>
      expect(recordEvent).toHaveBeenCalledExactlyOnceWith({
        name: 'protocol_previewed',
        useSyntheticData: true,
      }),
    );
  });

  // A browser allows the window only while it handles the click.
  it('opens in the click with a promise while the target is not known', async () => {
    let answer: (known: typeof target) => void = () => undefined;
    const { opened } = setUp({
      getTarget: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    press();
    expect(opened).toHaveBeenCalledOnce();
    answer(target);
    await expect(opened.mock.calls[0]?.[0]).resolves.toEqual(launch);
    await screen.findByRole('button', { name: 'Preview' });
  });

  it('withdraws the preview, and says nothing, when there is no target after all', async () => {
    const { opened, recordEvent } = setUp({
      getTarget: () => Promise.resolve(undefined),
    });
    press();
    await expect(opened.mock.calls[0]?.[0]).resolves.toBeNull();
    await screen.findByRole('button', { name: 'Preview' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(recordEvent).not.toHaveBeenCalled();
  });

  it('says why a target is refused', async () => {
    const { opened, recordEvent, reportError } = setUp({
      getTarget: () => Promise.resolve({ blocked: 'This stage has problems.' }),
    });
    press();
    expect(
      await screen.findByRole('dialog', {
        name: 'The preview could not be opened',
      }),
    ).toHaveTextContent('This stage has problems.');
    await expect(opened.mock.calls[0]?.[0]).resolves.toBeNull();
    expect(recordEvent).not.toHaveBeenCalled();
    expect(reportError).not.toHaveBeenCalled();
  });

  it('explains a window that the browser blocked, and records no preview', async () => {
    const { recordEvent } = setUp({
      open: () => Promise.resolve({ kind: 'popup-blocked' }),
    });
    press();
    expect(
      await screen.findByRole('dialog', { name: 'Preview popup blocked' }),
    ).toHaveTextContent('Allow popups for this site');
    expect(recordEvent).not.toHaveBeenCalled();
  });

  it('reports a failure to the host, and shows the researcher no raw error', async () => {
    const failure = new Error('postMessage could not be cloned');
    const { reportError } = setUp({ open: () => Promise.reject(failure) });
    press();
    const dialog = await screen.findByRole('dialog', {
      name: 'Preview Failed',
    });
    expect(dialog).toHaveTextContent('Failed to open preview');
    expect(dialog).not.toHaveTextContent('cloned');
    expect(reportError).toHaveBeenCalledExactlyOnceWith(failure, 'openPreview');
  });

  it('opens one window when the button is pressed again while it opens', async () => {
    let finish: () => void = () => undefined;
    const { opened } = setUp({
      open: () =>
        new Promise((resolve) => {
          finish = () => resolve({ kind: 'delivered' });
        }),
    });
    press();
    press();
    await screen.findByRole('button', { name: 'Opening' });
    press();
    expect(opened).toHaveBeenCalledOnce();
    finish();
    await screen.findByRole('button', { name: 'Preview' });
  });
});
