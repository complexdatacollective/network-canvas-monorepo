import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AnimatePresence, motion } from 'motion/react';
import { describe, expect, it, vi } from 'vitest';

import { withAnimationsEnabled } from '@codaco/vitest-config/modern/with-animations-enabled';
import { BUNDLED_TEMPLATES } from '~/templates';

import TemplateWall from '../TemplateWall';

const renderWall = () => {
  const onUseTemplate = vi.fn();
  render(
    <TemplateWall
      templates={BUNDLED_TEMPLATES}
      feature={null}
      onUseTemplate={onUseTemplate}
    />,
  );
  return onUseTemplate;
};

const names = BUNDLED_TEMPLATES.map(({ name }) => name);
const nameOf = (index: number) => {
  const name = names[index];
  if (name === undefined) throw new Error(`No template ${index}`);
  return name;
};
/** The button of a closed card that can be reached. */
const closedCard = (index: number) =>
  screen.getByRole('button', {
    name: (accessibleName) => accessibleName.startsWith(nameOf(index)),
  });
/** The templates whose closed cards can be reached. */
const reachable = () =>
  screen
    .getAllByRole('button', { expanded: false })
    .map((button) =>
      names.findIndex((name) => button.textContent?.startsWith(name)),
    );

describe('<TemplateWall />', () => {
  it('shows every card without a Motion element around it', () => {
    renderWall();
    expect(reachable()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const cards = screen.getAllByRole('listitem');
    expect(cards).toHaveLength(9);
    for (const card of cards) expect(card).toBeVisible();
  });

  it('takes the covered cards out of reach while a card is open, and brings them back', async () => {
    renderWall();
    await userEvent.click(closedCard(4));
    expect(screen.getByRole('region', { name: nameOf(4) })).toBeVisible();
    // It lies over the cells 4, 5, 7 and 8.
    expect(reachable()).toEqual([0, 1, 2, 3, 6]);
    // Nor is an empty item of the list left for them.
    expect(screen.getAllByRole('listitem')).toHaveLength(6);
    // The keyboard does not reach them either.
    const buttons = screen.getAllByRole('button', {
      hidden: true,
      expanded: false,
    });
    expect(
      names.filter((name) =>
        buttons
          .find((button) => button.textContent?.startsWith(name))
          ?.closest('[inert]'),
      ),
    ).toEqual([4, 5, 7, 8].map(nameOf));

    // Another card opens instead of it.
    await userEvent.click(closedCard(0));
    expect(screen.getByRole('heading', { name: nameOf(0) })).toHaveFocus();
    expect(
      screen.queryByRole('region', { name: nameOf(4) }),
    ).not.toBeInTheDocument();
    expect(reachable()).toEqual([2, 5, 6, 7, 8]);

    await userEvent.keyboard('{Escape}');
    expect(reachable()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(closedCard(0)).toHaveFocus();
  });

  it('leaves the focus where it is when Escape is pressed elsewhere on the page', async () => {
    const outside = document.createElement('button');
    document.body.append(outside);
    try {
      renderWall();
      await userEvent.click(closedCard(4));
      act(() => outside.focus());
      await userEvent.keyboard('{Escape}');
      expect(
        screen.queryByRole('region', { name: nameOf(4) }),
      ).not.toBeInTheDocument();
      expect(outside).toHaveFocus();

      // Nor does it move from another card of the wall.
      await userEvent.click(closedCard(4));
      act(() => closedCard(0).focus());
      await userEvent.keyboard('{Escape}');
      expect(closedCard(4)).toBeInTheDocument();
      expect(closedCard(0)).toHaveFocus();
    } finally {
      outside.remove();
    }
  });

  it('gives the focus back to the card when it is lost, or in something that is leaving', async () => {
    const leaving = document.createElement('div');
    leaving.dataset.leaving = '';
    const inside = document.createElement('button');
    leaving.append(inside);
    document.body.append(leaving);
    try {
      renderWall();
      for (const loseFocus of [
        () => screen.getByRole('heading', { name: nameOf(4) }).blur(),
        () => inside.focus(),
      ]) {
        await userEvent.click(closedCard(4));
        act(loseFocus);
        await userEvent.keyboard('{Escape}');
        expect(closedCard(4)).toHaveFocus();
      }
    } finally {
      leaving.remove();
    }
  });

  it('leaves Escape to an open dialog, but not to one that is leaving', async () => {
    renderWall();
    const dialog = document.createElement('div');
    dialog.role = 'dialog';
    dialog.dataset.open = '';
    document.body.append(dialog);
    try {
      await userEvent.click(closedCard(4));
      await userEvent.keyboard('{Escape}');
      expect(screen.getByRole('region', { name: nameOf(4) })).toBeVisible();

      delete dialog.dataset.open;
      dialog.dataset.closed = '';
      await userEvent.keyboard('{Escape}');
      expect(
        screen.queryByRole('region', { name: nameOf(4) }),
      ).not.toBeInTheDocument();
    } finally {
      dialog.remove();
    }
  });

  it('opens a covered card with an arrow key', async () => {
    renderWall();
    await userEvent.click(closedCard(4));
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('heading', { name: nameOf(5) })).toHaveFocus();
  });

  it('shows what the template is for, without its stages', async () => {
    const onUseTemplate = renderWall();
    await userEvent.click(closedCard(2));
    const card = screen.getByRole('region', { name: nameOf(2) });
    expect(
      within(card).getByText(/three validated scales: UCLA-3/),
    ).toBeInTheDocument();
    expect(within(card).getByText('Example question')).toBeInTheDocument();
    expect(within(card).queryByRole('list')).not.toBeInTheDocument();
    await userEvent.click(
      within(card).getByRole('button', { name: 'Use this template' }),
    );
    expect(onUseTemplate).toHaveBeenCalledExactlyOnceWith(BUNDLED_TEMPLATES[2]);
  });

  it('keeps the text of a closing card out of reach until it has left', async () => {
    renderWall();
    await userEvent.click(closedCard(4));
    const text = screen.getByRole('region', { name: nameOf(4) });
    await withAnimationsEnabled(async () => {
      await userEvent.click(
        screen.getByRole('button', { name: 'Close the preview' }),
      );
      expect(text).toBeInTheDocument();
      expect(text).toHaveAttribute('inert');
      expect(
        screen.queryByRole('button', { name: 'Close the preview' }),
      ).not.toBeInTheDocument();
      await vi.waitFor(() => expect(text).not.toBeInTheDocument());
    });
  });

  it('leaves with the Motion element around it', async () => {
    const wall = (shown: boolean) => (
      <AnimatePresence>
        {shown && (
          <motion.div
            initial="hidden"
            animate="visible"
            exit="exit"
            variants={{}}
          >
            <TemplateWall
              templates={BUNDLED_TEMPLATES}
              feature={null}
              onUseTemplate={vi.fn()}
            />
          </motion.div>
        )}
      </AnimatePresence>
    );
    const { rerender } = render(wall(true));
    const [card] = screen.getAllByRole('listitem');
    if (!card) throw new Error('No card');
    await vi.waitFor(() => expect(card).toBeVisible());
    await withAnimationsEnabled(async () => {
      act(() => rerender(wall(false)));
      expect(card).toBeInTheDocument();
      await vi.waitFor(() => expect(card.style.opacity).not.toBe('1'));
      await vi.waitFor(() => expect(card).not.toBeInTheDocument());
    });
  });
});
