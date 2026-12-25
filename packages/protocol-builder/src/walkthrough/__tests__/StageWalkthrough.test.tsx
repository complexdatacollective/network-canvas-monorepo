import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ProtocolEditorHost } from '../../host/editorHost.ts';
import { EditorHostProvider } from '../../host/EditorHostProvider.tsx';
import { createMemoryEditorHost } from '../../testing/memoryEditorHost.tsx';
import { fixtureProtocol } from '../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../testing/renderStageEditor.tsx';
import StageWalkthrough from '../StageWalkthrough.tsx';
import WalkthroughButton from '../WalkthroughButton.tsx';
import { closeWalkthrough } from '../walkthroughStore.ts';

const Scene = vi.hoisted(() => vi.fn());
vi.mock('../scenes/sceneRegistry.ts', () => ({
  SCENES: { 'information-intro': () => Scene() },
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
  beforeEach(() => {
    Scene.mockReturnValue(<svg data-testid="scene" />);
  });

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

  it('opens beside the form of the stage, whatever its id is', async () => {
    const form = new DOMRect(100, 0, 800, 900);
    const page = new DOMRect(0, 0, 1600, 900);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: Element) {
        return this instanceof HTMLFormElement ? form : page;
      },
    );
    const panel = await openGuide(
      createMemoryEditorHost({ protocol: fixtureProtocol() }),
    );
    const width = 480;
    const inTheCorner = page.width - width;
    const card = panel.parentElement;
    const left = Number(
      /translateX\((\d+)px\)/u.exec(card?.style.transform ?? '')?.[1],
    );
    expect(left).toBeGreaterThanOrEqual(form.right);
    expect(left).toBeLessThan(inTheCorner);
  });

  it('tells the host about a scene that fails to load, and keeps the step', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    Scene.mockImplementation(() => {
      throw new Error('chunk gone');
    });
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

  // SVG text starts at its other end in a right-to-left page.
  it('draws a scene from left to right in every interface language', async () => {
    await openGuide(createMemoryEditorHost({ protocol: fixtureProtocol() }));
    expect(screen.getByTestId('scene').closest('[dir]')).toHaveAttribute(
      'dir',
      'ltr',
    );
  });
});
