import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { BUNDLED_TEMPLATES } from '~/templates';

import TemplatesPanel from '../TemplatesPanel';

const reducedMotion = vi.hoisted(() => ({ current: false }));
vi.mock('@codaco/fresco-ui/reducedMotion', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@codaco/fresco-ui/reducedMotion')>()),
  usePrefersReducedMotion: () => reducedMotion.current,
}));

const renderPanel = () => {
  const onUseTemplate = vi.fn();
  render(
    <TemplatesPanel
      templates={BUNDLED_TEMPLATES}
      onUseTemplate={onUseTemplate}
    />,
  );
  return onUseTemplate;
};

const [first, second] = BUNDLED_TEMPLATES;
if (!first || !second) throw new Error('No bundled templates');

const face = (name: string) =>
  screen.getByRole('button', { name: new RegExp(`^${name}`) });

describe('<TemplatesPanel />', () => {
  it('has a card for each template', () => {
    renderPanel();
    const list = screen.getByRole('list', { name: 'Protocol templates' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(
      BUNDLED_TEMPLATES.length,
    );
    const names = within(list)
      .getAllByRole('button', { expanded: false })
      .map((button) => button.textContent);
    for (const [index, { name }] of BUNDLED_TEMPLATES.entries()) {
      expect(names[index]).toContain(name);
    }
  });

  it('opens a card on its title and starts from it', async () => {
    const onUseTemplate = renderPanel();
    await userEvent.click(face(first.name));

    const heading = screen.getByRole('heading', { name: first.name });
    expect(heading).toHaveFocus();
    const card = screen.getByRole('region', { name: first.name });
    expect(within(card).getByText('Example question')).toBeInTheDocument();
    expect(
      within(within(card).getByRole('list', { name: 'Stages' })).getAllByRole(
        'listitem',
      ),
    ).toHaveLength(first.protocol.stages.length);
    expect(onUseTemplate).not.toHaveBeenCalled();

    await userEvent.click(
      within(card).getByRole('button', { name: 'Use this template' }),
    );
    expect(onUseTemplate).toHaveBeenCalledExactlyOnceWith(first);
  });

  it.each(['the cross', 'Escape'])(
    'closes the card with %s, and returns the focus',
    async (way) => {
      renderPanel();
      await userEvent.click(face(second.name));
      if (way === 'Escape') await userEvent.keyboard('{Escape}');
      else {
        await userEvent.click(
          screen.getByRole('button', { name: 'Close the preview' }),
        );
      }
      expect(
        screen.queryByRole('button', { name: 'Close the preview' }),
      ).not.toBeInTheDocument();
      expect(face(second.name)).toHaveFocus();
    },
  );

  it('leaves the card open for an Escape that belongs to something else', async () => {
    renderPanel();
    await userEvent.click(face(first.name));
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' });
    expect(
      screen.getByRole('button', { name: 'Close the preview' }),
    ).toBeInTheDocument();
  });

  it('counts and marks the templates that have a feature', async () => {
    renderPanel();
    expect(screen.queryByText(/of \d+ templates/)).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('combobox', { name: 'Filter by feature' }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: 'World map' }),
    );

    expect(await screen.findByText('1 of 9 templates')).toBeInTheDocument();
    const emphasized = screen
      .getAllByRole('listitem')
      .filter((card) => !('dimmed' in card.dataset))
      .map((card) => card.dataset.template);
    expect(emphasized).toEqual(['transnational-networks']);
  });

  it.each([
    ['mouse', false, true],
    ['touch', false, false],
    ['mouse', true, false],
  ])(
    'moves a card under a %s with reduced motion %s: %s',
    (pointerType, reduced, moves) => {
      reducedMotion.current = reduced;
      renderPanel();
      const [card] = screen.getAllByRole('listitem');
      if (!card) throw new Error('No card');
      fireEvent(
        card,
        new PointerEvent('pointermove', { bubbles: true, pointerType }),
      );
      expect('live' in card.dataset).toBe(moves);
      reducedMotion.current = false;
    },
  );
});
