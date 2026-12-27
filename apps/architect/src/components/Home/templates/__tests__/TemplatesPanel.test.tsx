import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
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
    const stages = within(
      within(card).getByRole('list', { name: 'Stages' }),
    ).getAllByRole('listitem');
    expect(stages).toHaveLength(first.protocol.stages.length);
    for (const [index, { label }] of first.protocol.stages.entries()) {
      // In English in every template, like the template's own name.
      expect(within(stages[index]!).getByText(label)).toHaveAttribute(
        'lang',
        'en',
      );
    }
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

  it('closes the card with an Escape from outside the wall, unless an open list uses it', async () => {
    renderPanel();
    await userEvent.click(face(first.name));
    const filter = screen.getByRole('combobox', { name: 'Filter by feature' });
    await userEvent.click(filter);
    await screen.findByRole('option', { name: 'World map' });

    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(filter).toHaveAttribute('aria-expanded', 'false'),
    );
    expect(
      screen.getByRole('button', { name: 'Close the preview' }),
    ).toBeInTheDocument();

    act(() => filter.focus());
    await userEvent.keyboard('{Escape}');
    expect(
      screen.queryByRole('button', { name: 'Close the preview' }),
    ).not.toBeInTheDocument();
  });

  it('leads with an arrow key to the card that is open already', async () => {
    renderPanel();
    await userEvent.click(face(second.name));
    act(() => face(first.name).focus());
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('heading', { name: second.name })).toHaveFocus();
  });

  it.each(['altKey', 'ctrlKey', 'metaKey', 'shiftKey'])(
    'leaves an arrow key with %s to the browser',
    (modifier) => {
      renderPanel();
      const button = face(first.name);
      act(() => button.focus());
      expect(
        fireEvent.keyDown(button, { key: 'ArrowDown', [modifier]: true }),
      ).toBe(true);
      expect(button).toHaveFocus();

      expect(fireEvent.keyDown(button, { key: 'ArrowDown' })).toBe(false);
      expect(button).not.toHaveFocus();
    },
  );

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

  it('says on each card whether it matches the filter, while there is one', async () => {
    renderPanel();
    const matches = () =>
      screen
        .getAllByText('Matches the filter')
        .map((text) => text.closest('li')?.dataset.template);
    expect(screen.queryByText(/match(es)? the filter/)).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('combobox', { name: 'Filter by feature' }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: 'World map' }),
    );
    expect(matches()).toEqual(['transnational-networks']);
    const others = screen.getAllByText('Does not match the filter');
    expect(others).toHaveLength(BUNDLED_TEMPLATES.length - 1);
    for (const text of others) expect(text).toHaveAttribute('lang', 'en');

    // An open card says it too.
    await userEvent.click(face('Transnational Networks'));
    expect(matches()).toEqual(['transnational-networks']);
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

  it('leaves no trace of a cursor that crosses a card within one frame', () => {
    renderPanel();
    const [card] = screen.getAllByRole('listitem');
    if (!card) throw new Error('No card');
    fireEvent.pointerMove(card, { pointerType: 'mouse' });
    expect('live' in card.dataset).toBe(true);
    fireEvent.pointerLeave(card, { pointerType: 'mouse' });
    expect('live' in card.dataset).toBe(false);
  });
});
