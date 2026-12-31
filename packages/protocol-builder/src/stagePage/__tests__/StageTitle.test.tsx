import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { stageTypeDocumentationUrl } from '../../interfaces/documentation.ts';
import {
  fixtureStageIds,
  loadFixtureStage,
} from '../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../testing/renderStageEditor.tsx';
import StageTitle from '../StageTitle.tsx';

/**
 * The stage title, mounted through the editor's HEADER slot as a page
 * mounts it. `sections` is empty so the harness mounts the shell alone:
 * a whole named editor would be three hundred controls of noise.
 */
const openTitle = (stageId: string) =>
  renderStageEditor({
    stageId,
    sections: <></>,
    header: () => <StageTitle />,
  });

describe('the stage title', () => {
  /**
   * Which of twenty interfaces is open, at a glance. The illustration has to
   * be the one of THIS interface: a title that had stopped reading the stage's
   * type would show one illustration on all twenty.
   */
  it.each(fixtureStageIds())(
    'shows the illustration of the interface for %s',
    (stageId) => {
      const { type } = loadFixtureStage(stageId);
      const { container } = openTitle(stageId);

      expect(
        container
          .querySelector('svg[data-interface]')
          ?.getAttribute('data-interface'),
        stageId,
      ).toBe(type);

      // Decorative: the panel beside it names the interface.
      expect(screen.queryAllByRole('img')).toEqual([]);
    },
  );

  it('draws the illustration in the colors of the stage', () => {
    // Its node type is the one in the fixture without the default color.
    const { container } = openTitle('family-pedigree-1');

    expect(
      container
        .querySelector<SVGElement>('svg[data-interface] [style]')
        ?.style.getPropertyValue('--illustration-node-0'),
    ).toBe('var(--node-2)');
  });

  // Text, not a control: it sits beside two buttons, and cannot be pressed.
  it('names the type of the stage, as text', () => {
    openTitle('information-1');

    const label = screen.getByText('Stage type');
    expect(label.nextElementSibling).toHaveTextContent('Information');
    expect(label.closest('button, a')).toBeNull();
  });

  /**
   * And the documentation link is this stage's interface too: twenty
   * distinct URLs, so a title that had settled on one fails nineteen.
   */
  it.each(fixtureStageIds())(
    'points %s at its own documentation',
    (stageId) => {
      const { type } = loadFixtureStage(stageId);
      openTitle(stageId);

      expect(
        screen.getByRole('link', { name: 'Documentation' }),
        stageId,
      ).toHaveAttribute('href', stageTypeDocumentationUrl(type));
    },
  );
});

/**
 * The title claims focus from nobody, on any stage.
 *
 * A stage being created used to open with the cursor in its name, because
 * naming it was the first thing there was to do. It arrives already named now,
 * so a new stage is an ordinary route arrival: `RouteFocus` lands on the
 * route's heading, and a control that took focus from it would move a screen
 * reader's cursor past the one thing that says which stage was opened.
 *
 * Asked of a title drawn once the stage is EDITABLE, which is what makes it
 * answerable at all: a title mounted beside an editor still waiting on its
 * acquire draws a DISABLED control, and a control that cannot take focus
 * proves nothing about whether anything tried to give it.
 */
const editableTitle = {
  sections: <></>,
  header: ({ readOnly }: { readOnly: boolean }) =>
    readOnly ? null : <StageTitle />,
} as const;

describe('what the host adds to the title', () => {
  it('draws the host’s button to the guide beside the documentation', () => {
    renderStageEditor({
      stageId: 'information-1',
      sections: <></>,
      header: () => (
        <StageTitle walkthrough={<button type="button">Guide</button>} />
      ),
    });

    expect(
      screen.getByRole('button', { name: 'Guide' }).parentElement,
    ).toContainElement(screen.getByRole('link', { name: 'Documentation' }));
  });
});

describe('where the researcher starts', () => {
  it.each([
    ['a stage being created', { create: { type: 'Information', position: 2 } }],
    ['a stage the interview already holds', { stageId: 'information-1' }],
  ] as const)('claims no focus on %s', async (_case, opened) => {
    const harness = renderStageEditor({ ...opened, ...editableTitle });
    await harness.opened();

    const name = screen.getByRole('textbox', { name: 'Stage name' });
    // Enabled, so it COULD have taken focus.
    expect(name).toBeEnabled();
    expect(name).not.toHaveFocus();
    // And nothing else in the title took it either, so the route's own
    // landing point is still free to have it.
    expect(document.body).toHaveFocus();
  });
});
