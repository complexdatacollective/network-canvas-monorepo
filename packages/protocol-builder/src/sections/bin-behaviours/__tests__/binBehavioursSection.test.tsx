import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { chooseFromInsertMenu } from '../../../testing/insertMenu.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { binBehaviours, binWording } from '../binBehaviours.tsx';

const BinBehaviours = binBehaviours();
const CASES = [
  { stageId: 'ordinal-bin-1', BinWording: binWording('OrdinalBin') },
  {
    stageId: 'categorical-bin-1',
    BinWording: binWording('CategoricalBin'),
  },
] as const;

const gateSwitch = () =>
  screen.findByRole('switch', { name: 'Require every node to be placed' });
const noticeField = () =>
  screen.findByRole('textbox', { name: 'Nodes not yet placed' });
const wordingSwitch = () =>
  screen.findByRole('switch', { name: 'Customize built-in wording' });

/**
 * Switches the stage's built-in wording on and shows the stage's own words:
 * where the stage also shows words its kind shares, they are a part of their
 * own that starts closed.
 */
const showStageWording = async (
  user: ReturnType<typeof renderStageEditor>['user'],
) => {
  await user.click(await wordingSwitch());
  const specific = screen.queryByRole('button', {
    name: 'Specific to this stage',
  });
  if (specific) await user.click(specific);
};

describe.each(CASES)(
  'how the participant places nodes on $stageId',
  ({ stageId, BinWording }) => {
    const open = () => ({
      stageId,
      sections: (
        <>
          <BinBehaviours />
          <BinWording />
        </>
      ),
    });

    it('saves a stage that never chose, unchanged', async () => {
      const harness = renderStageEditor(open());

      await harness.roundTrip({ unowned: ['subject', 'prompts'] });
    });

    it('shows drag and drop as chosen when the stage says nothing', async () => {
      renderStageEditor(open());

      expect(
        await screen.findByRole('option', { name: /Drag and drop/ }),
      ).toHaveAttribute('aria-selected', 'true');
    });

    it('saves tap to place, and drag and drop again', async () => {
      const harness = renderStageEditor(open());

      await harness.user.click(
        await screen.findByRole('option', { name: /Tap to place/ }),
      );
      expect((await harness.submit())?.stageDocument.behaviours).toEqual({
        interactionMode: 'select',
      });

      await harness.user.click(
        await screen.findByRole('option', { name: /Drag and drop/ }),
      );
      expect((await harness.submit())?.stageDocument.behaviours).toEqual({
        interactionMode: 'drag',
      });
    });

    it('does not require every node to be placed, and asks for no notice', async () => {
      renderStageEditor(open());

      expect(await gateSwitch()).not.toBeChecked();
      expect(
        screen.queryByRole('textbox', { name: 'Nodes not yet placed' }),
      ).not.toBeInTheDocument();
    });

    it('lets the notice name the node type', async () => {
      const harness = renderStageEditor(open());

      await harness.user.click(await gateSwitch());
      await showStageWording(harness.user);
      await harness.user.click(await noticeField());
      await chooseFromInsertMenu(
        harness.user,
        /^Attribute/,
        await noticeField(),
      );

      const menu = await screen.findByRole('dialog', {
        name: 'Insert an attribute',
      });
      expect(
        within(menu).getByText('Contextual attributes'),
      ).toBeInTheDocument();
      expect(
        within(menu).getByRole('option', { name: /^Node type/ }),
      ).toBeInTheDocument();
    });

    it('switched on, shows the words Network Canvas supplies and saves none of them', async () => {
      const harness = renderStageEditor(open());

      await harness.user.click(await gateSwitch());
      await showStageWording(harness.user);

      expect(await noticeField()).toHaveTextContent(
        'You must place every item before you can continue.',
      );
      const request = await harness.submit();
      expect(request?.stageDocument.behaviours).toEqual({
        requireCompletePlacement: true,
      });
      // They are Network Canvas's, which the interview shows for a stage
      // that holds none.
      expect(request?.stageDocument).not.toHaveProperty('unplacedNodesNotice');
    });

    it('switched back off, drops the notice it no longer shows', async () => {
      const harness = renderStageEditor(open());

      await harness.user.click(await gateSwitch());
      await showStageWording(harness.user);
      await noticeField();
      await harness.user.click(await gateSwitch());

      const request = await harness.submit();
      expect(request?.stageDocument).not.toHaveProperty('unplacedNodesNotice');
    });
  },
);
