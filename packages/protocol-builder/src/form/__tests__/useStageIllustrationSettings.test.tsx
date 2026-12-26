import { screen, waitFor } from '@testing-library/react';
import { useEffect, type ReactNode } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';

import type { IllustrationSettings } from '@codaco/interface-images/illustrationSettings';

import OrdinalBinPromptsSection from '../../editors/ordinal-bin/sections/OrdinalBinPromptsSection.tsx';
import {
  CANVAS_IMAGE_ID,
  CANVAS_IMAGE_NAME,
  canvasImageAssets,
} from '../../sections/background/__tests__/canvasImageFixture.ts';
import { background } from '../../sections/background/background.tsx';
import { changeSubjectTo } from '../../sections/subject-picker/__tests__/changeSubject.ts';
import SubjectSection from '../../sections/subject-picker/SubjectSection.tsx';
import {
  type FixtureStageId,
  fixtureStageId,
} from '../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../testing/renderStageEditor.tsx';
import { useStageIllustrationSettings } from '../useStageIllustrationSettings.ts';

const Background = background();

/** The settings of each render of the probe, the latest last. */
let renders: IllustrationSettings[] = [];

function SettingsProbe() {
  const settings = useStageIllustrationSettings();
  useEffect(() => {
    renders.push(settings);
  });
  return null;
}

const open = async (stageId: FixtureStageId, section: ReactNode) => {
  const harness = renderStageEditor({
    stageId: fixtureStageId(stageId),
    assets: canvasImageAssets,
    sections: (
      <>
        <SettingsProbe />
        {section}
      </>
    ),
  });
  await harness.opened();
  return harness;
};

beforeEach(() => {
  renders = [];
});

describe('the settings of the open stage’s illustration', () => {
  it('follow the node type that the stage is changed to', async () => {
    const harness = await open(
      'name-generator-1',
      <SubjectSection entity="node" />,
    );
    expect(renders.at(-1)?.colors.node).toEqual(['node-color-seq-1']);

    await changeSubjectTo(harness.user, 'family member');

    await waitFor(() =>
      expect(renders.at(-1)?.colors.node).toEqual(['node-color-seq-2']),
    );
  });

  it('follow the color that a prompt is given', async () => {
    const harness = await open('ordinal-bin-1', <OrdinalBinPromptsSection />);
    expect(renders.at(-1)?.colors.ordinal).toBe('ord-color-seq-1');

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await harness.user.click(
      await screen.findByRole('radio', { name: 'Tomato' }),
    );
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(renders.at(-1)?.colors.ordinal).toBe('ord-color-seq-3'),
    );
  });

  it('follow the background that a canvas is given', async () => {
    const harness = await open('sociogram-1', <Background />);
    expect(renders.at(-1)?.background).toBe('circles');

    await harness.user.click(
      await screen.findByRole('option', { name: /Image/ }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Select an image' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: CANVAS_IMAGE_NAME }),
    );

    await waitFor(() =>
      expect(renders.at(-1)?.background).toEqual({ assetId: CANVAS_IMAGE_ID }),
    );
  });

  it('stay the same object while text that the illustration does not show is typed', async () => {
    const harness = await open(
      'name-generator-1',
      <SubjectSection entity="node" />,
    );
    const before = renders.at(-1);
    renders = [];

    const name = screen.getByRole('textbox', { name: 'Stage name' });
    await harness.user.type(name, ' and more');

    expect(name).toHaveDisplayValue(/ and more$/);
    // The editor renders its content once when the first change is made. The
    // settings cause no other render, however much is typed.
    expect(renders.length).toBeLessThanOrEqual(1);
    for (const settings of renders) expect(settings).toBe(before);
    // The settings are still followed after the text was typed.
    await changeSubjectTo(harness.user, 'family member');
    await waitFor(() =>
      expect(renders.at(-1)?.colors.node).toEqual(['node-color-seq-2']),
    );
  });
});
