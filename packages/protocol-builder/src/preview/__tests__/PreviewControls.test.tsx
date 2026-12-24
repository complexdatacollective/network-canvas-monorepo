import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { EditorPreview } from '../../host/editorHost.ts';
import {
  createMemoryEditorHost,
  type MemoryEditorHost,
} from '../../testing/memoryEditorHost.tsx';
import { fixtureProtocol } from '../../testing/protocolFixture.ts';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import { PreviewControls } from '../PreviewControls.tsx';
import type { PreviewStart } from '../previewStart.ts';
import type { PreviewTarget } from '../usePreviewLauncher.ts';

const protocol = fixtureProtocol();
const target: PreviewTarget = { protocol, startStage: 1 };

const setUp = ({
  open = () => Promise.resolve({ kind: 'delivered' }),
  blockedReason,
  start,
  getTarget = () => Promise.resolve(target),
}: Readonly<{
  open?: EditorPreview['open'];
  blockedReason?: string;
  start?: PreviewStart;
  getTarget?: () => Promise<PreviewTarget | undefined>;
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
  const user = userEvent.setup();
  renderWithEditorHost(
    <PreviewControls
      getTarget={getTarget}
      blockedReason={blockedReason}
      start={start}
    />,
    { host },
  );
  return { host, user, opened, recordEvent, reportError };
};

const previewButton = () => screen.getByRole('button', { name: 'Preview' });

describe('PreviewControls', () => {
  it('opens the target with the options that the researcher chose', async () => {
    const { user, opened, recordEvent } = setUp();

    await user.click(screen.getByRole('button', { name: 'Preview settings' }));
    await user.click(
      await screen.findByRole('switch', { name: 'Respect skip logic' }),
    );
    await user.keyboard('{Escape}');
    await user.click(previewButton());

    expect(opened).toHaveBeenCalledExactlyOnceWith({
      protocol,
      startStage: 1,
      useSyntheticData: true,
      earlierStageData: true,
      respectSkipLogic: false,
    });
    await waitFor(() =>
      expect(recordEvent).toHaveBeenCalledExactlyOnceWith({
        name: 'protocol_previewed',
        useSyntheticData: true,
      }),
    );
  });

  it('opens nothing when there is no target after all', async () => {
    const getTarget = vi.fn(() => Promise.resolve(undefined));
    const { user, opened } = setUp({ getTarget });

    await user.click(previewButton());

    expect(getTarget).toHaveBeenCalledOnce();
    expect(opened).not.toHaveBeenCalled();
  });

  it('says why the interview cannot be previewed, and opens nothing', async () => {
    const getTarget = vi.fn(() => Promise.resolve(target));
    const { user } = setUp({ blockedReason: 'Fix the name first.', getTarget });

    expect(previewButton()).toHaveAttribute('aria-disabled', 'true');
    expect(previewButton()).toHaveAccessibleDescription('Fix the name first.');
    await user.click(previewButton());
    await user.keyboard('{Enter}');

    expect(getTarget).not.toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: 'Preview settings' }),
    ).toBeEnabled();
  });

  it('is unavailable while the preview would start with nothing to show', async () => {
    const stageIndex = protocol.stages.findIndex(
      ({ type }) => type === 'Sociogram',
    );
    expect(stageIndex).toBeGreaterThan(0);
    const { user } = setUp({ start: { protocol, stageIndex } });
    expect(previewButton()).not.toHaveAttribute('aria-disabled');

    await user.click(screen.getByRole('button', { name: 'Preview settings' }));
    await user.click(
      await screen.findByRole('switch', {
        name: 'Generate example attributes for all entities',
      }),
    );
    await user.click(
      screen.getByRole('switch', { name: 'Generate example entities' }),
    );
    await user.keyboard('{Escape}');

    expect(previewButton()).toHaveAttribute('aria-disabled', 'true');
    expect(previewButton()).toHaveAccessibleDescription(
      /there would be no nodes or edges for it to show/,
    );
  });

  it('offers nothing about earlier stages when there are none', async () => {
    const { user } = setUp({ start: { protocol, stageIndex: 0 } });

    await user.click(screen.getByRole('button', { name: 'Preview settings' }));
    await screen.findByRole('switch', { name: 'Respect skip logic' });

    expect(
      screen.queryByRole('switch', { name: 'Generate example entities' }),
    ).not.toBeInTheDocument();
  });

  it('explains a window that the browser blocked, and records no preview', async () => {
    const { user, recordEvent } = setUp({
      open: () => Promise.resolve({ kind: 'popup-blocked' }),
    });

    await user.click(previewButton());

    expect(
      await screen.findByRole('dialog', { name: 'Preview popup blocked' }),
    ).toHaveTextContent('Allow popups for this site');
    expect(recordEvent).not.toHaveBeenCalled();
  });

  it('reports a failure to the host, and shows the researcher no raw error', async () => {
    const failure = new Error('postMessage could not be cloned');
    const { user, reportError } = setUp({
      open: () => Promise.reject(failure),
    });

    await user.click(previewButton());

    const dialog = await screen.findByRole('dialog', {
      name: 'Preview Failed',
    });
    expect(dialog).toHaveTextContent('Failed to open preview');
    expect(dialog).not.toHaveTextContent('cloned');
    expect(reportError).toHaveBeenCalledExactlyOnceWith(failure, 'openPreview');
  });

  it('opens one window when the button is pressed again while it opens', async () => {
    let finish: () => void = () => undefined;
    const { user, opened } = setUp({
      open: () =>
        new Promise((resolve) => {
          finish = () => resolve({ kind: 'delivered' });
        }),
    });

    await user.click(previewButton());
    const opening = await screen.findByRole('button', {
      name: 'Opening preview…',
    });
    expect(opening).toHaveAttribute('aria-disabled', 'true');
    await user.click(opening);
    expect(opened).toHaveBeenCalledOnce();

    finish();
    expect(
      await screen.findByRole('button', { name: 'Preview' }),
    ).not.toHaveAttribute('aria-disabled');
  });
});
