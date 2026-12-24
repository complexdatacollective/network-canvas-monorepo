import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { lazy } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ProtocolEditorHost } from '../../host/editorHost.ts';
import { EditorHostProvider } from '../../host/EditorHostProvider.tsx';
import { createMemoryEditorHost } from '../../testing/memoryEditorHost.tsx';
import { fixtureProtocol } from '../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../testing/renderStageEditor.tsx';
import StageWalkthrough from '../StageWalkthrough.tsx';
import WalkthroughButton from '../WalkthroughButton.tsx';
import { closeWalkthrough } from '../walkthroughStore.ts';

vi.mock('../scenes/sceneRegistry.ts', () => ({
  SCENES: {
    'information-intro': lazy(() => Promise.reject(new Error('chunk gone'))),
  },
}));

const openGuide = async (host: ProtocolEditorHost) => {
  renderStageEditor({
    stageId: 'information-1',
    sections: <></>,
    header: () => (
      <EditorHostProvider host={host}>
        <WalkthroughButton />
        <StageWalkthrough coveredTop="4rem" />
      </EditorHostProvider>
    ),
  });
  await userEvent.click(
    await screen.findByRole('button', { name: 'Walkthrough' }),
  );
  return screen.findByRole('region', { name: 'What an information stage is' });
};

describe('the guide to a stage', () => {
  afterEach(() => {
    act(() => closeWalkthrough({ restoreFocus: false }));
    vi.restoreAllMocks();
  });

  it('opens at its first step and closes with Escape', async () => {
    const panel = await openGuide(
      createMemoryEditorHost({ protocol: fixtureProtocol() }),
    );
    expect(panel).toHaveTextContent('Step 1 of');
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(panel).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Walkthrough' })).toHaveFocus();
  });

  it('tells the host about a scene that fails to load, and keeps the step', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const reportError = vi.fn();
    const recordEvent = vi.fn();
    const panel = await openGuide({
      ...createMemoryEditorHost({ protocol: fixtureProtocol() }),
      reportError,
      recordEvent,
    });

    await waitFor(() => expect(recordEvent).toHaveBeenCalledOnce());
    expect(recordEvent).toHaveBeenCalledWith({
      name: 'walkthrough_scene_failed',
      scene: 'information-intro',
    });
    expect(reportError).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ message: 'chunk gone' }),
      'walkthroughScene',
    );
    expect(panel).toBeInTheDocument();
  });
});
