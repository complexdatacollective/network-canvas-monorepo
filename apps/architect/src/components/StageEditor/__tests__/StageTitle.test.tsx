import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { stageTypeDocumentationUrl } from '@codaco/protocol-builder/interfaces/documentation';
import {
  fixtureStageIds,
  loadFixtureStage,
} from '@codaco/protocol-builder/testing/protocolFixture';
import { renderStageEditor } from '@codaco/protocol-builder/testing/renderStageEditor';
import { STAGE_HERO_HEIGHT_VARIABLE } from '~/utils/stageHeroHeight';

import StageTitle from '../StageTitle';
import {
  closeWalkthrough,
  goToWalkthroughStep,
  setWalkthroughCollapsed,
} from '../walkthrough/walkthroughStore';

/**
 * Architect's own stage title, mounted through the editor's HEADER slot as the
 * route mounts it. `sections` is empty so the harness mounts the shell alone:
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

/**
 * The button beside the stage's name that opens its walkthrough. The panel is
 * drawn elsewhere on the page, so its own controls are stood in for by the
 * store they write to.
 */
describe('the Walkthrough button', () => {
  afterEach(() => {
    act(() => closeWalkthrough({ restoreFocus: false }));
  });

  const openWithWalkthrough = async () => {
    openTitle('information-1');
    return screen.findByRole('button', { name: 'Walkthrough' });
  };

  it('stays in place, unavailable, while the walkthrough is open', async () => {
    const button = await openWithWalkthrough();
    fireEvent.click(button);

    expect(screen.getByRole('button', { name: 'Walkthrough' })).toBe(button);
    expect(button).toHaveAttribute('aria-disabled', 'true');
  });

  it('takes focus back when the walkthrough closes', async () => {
    const button = await openWithWalkthrough();
    fireEvent.click(button);
    act(() => closeWalkthrough());

    expect(button).toHaveFocus();
    expect(button).not.toHaveAttribute('aria-disabled');
  });

  it('resumes a minimized walkthrough, and says how far it had got', async () => {
    const button = await openWithWalkthrough();
    fireEvent.click(button);
    act(() => {
      goToWalkthroughStep(1);
      setWalkthroughCollapsed(true);
    });

    expect(button).toHaveAccessibleName('Resume walkthrough');
    expect(button).toHaveAccessibleDescription(/^Step 2 of \d+: \S/);
    expect(button).toHaveFocus();

    fireEvent.click(button);
    expect(button).toHaveAccessibleName('Walkthrough');
    expect(button).toHaveAttribute('aria-disabled', 'true');
  });
});

const publishedHeight = () =>
  document.documentElement.style.getPropertyValue(STAGE_HERO_HEIGHT_VARIABLE);

afterEach(() => {
  document.documentElement.style.removeProperty(STAGE_HERO_HEIGHT_VARIABLE);
});

/**
 * The route starts the list of the stage's sections, in the column beside the
 * editor, below this title — which means knowing how much room the title took
 * (`~/utils/stageHeroHeight`). So the title measures itself and says.
 */
describe('the height the stage title publishes', () => {
  it('is the measured height of the title, on the document root', async () => {
    renderStageEditor({ stageId: 'information-1', ...editableTitle });

    // 600px is the height the test environment's `ResizeObserver` reports for
    // every element it is asked about; what matters is that the published
    // value is the OBSERVED one and carries a unit, not a constant written
    // into the component.
    await waitFor(() => {
      expect(publishedHeight()).toBe('600px');
    });
  });

  it('never publishes a title of no height', () => {
    // `openTitle`, not `editableTitle`: this one has to read the variable in
    // the tick the title MOUNTS in, and `editableTitle` draws nothing until
    // the stage has been acquired — so there would be no title to have
    // measured zero, and the assertion would hold with the measuring taken
    // out altogether.
    openTitle('information-1');

    // Read synchronously: the title measures zero here, and a zero published
    // would pull the section list back up level with the top of the column —
    // the fault this exists to fix — for as long as the zero stood. The
    // stylesheet's starting value holds instead, so the variable resolves.
    expect(publishedHeight()).not.toBe('0px');
  });

  it('takes the value away again when the editor goes', async () => {
    const harness = renderStageEditor({
      stageId: 'information-1',
      ...editableTitle,
    });

    await waitFor(() => {
      expect(publishedHeight()).toBe('600px');
    });

    // Every other route lays out no title at all, so the value must not
    // outlive this one and pad a column that has nothing above it.
    await harness.cancel();

    expect(publishedHeight()).toBe('');
  });
});
