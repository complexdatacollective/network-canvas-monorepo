import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { createMemoryEditorHost } from '../../testing/memoryEditorHost.tsx';
import { fixtureProtocol } from '../../testing/protocolFixture.ts';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import {
  PreviewSettings,
  usePreviewStartsEmptyReason,
} from '../PreviewControls.tsx';
import type { PreviewStart } from '../previewStart.ts';

const protocol = fixtureProtocol();

const setUp = (start: PreviewStart) => {
  const host = createMemoryEditorHost({ protocol });
  function Controls() {
    const reason = usePreviewStartsEmptyReason(host.preview, start);
    return (
      <>
        <p role="status">{reason}</p>
        <PreviewSettings preview={host.preview} start={start} />
      </>
    );
  }
  renderWithEditorHost(<Controls />, { host });
  return { host, user: userEvent.setup() };
};

const setting = (name: string) => screen.getByRole('switch', { name });

describe('the preview settings', () => {
  it('change the options of the host', async () => {
    const { host, user } = setUp({ protocol, stageIndex: 1 });
    await user.click(setting('Respect skip logic'));
    expect(host.preview.options.getSnapshot()).toEqual({
      useSyntheticData: true,
      earlierStageData: true,
      respectSkipLogic: false,
    });
  });

  it('give the reason when the preview would start with nothing to show', async () => {
    const stageIndex = protocol.stages.findIndex(
      ({ type }) => type === 'Sociogram',
    );
    expect(stageIndex).toBeGreaterThan(0);
    const { user } = setUp({ protocol, stageIndex });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();

    await user.click(setting('Generate example attributes for all entities'));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    await user.click(setting('Generate example entities'));

    expect(screen.getByRole('status')).toHaveTextContent(
      'there would be no nodes or edges for it to show',
    );
  });

  it('offer nothing about earlier stages when there are none', () => {
    setUp({ protocol, stageIndex: 0 });
    expect(setting('Respect skip logic')).toBeVisible();
    expect(
      screen.queryByRole('switch', { name: 'Generate example entities' }),
    ).not.toBeInTheDocument();
  });
});
