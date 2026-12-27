import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { BUNDLED_TEMPLATES } from '~/templates';

import type { ProtocolRowItem } from '../library/useProtocolRows';
import MainPanel from '../MainPanel';

const makeRows = (count: number): ProtocolRowItem[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `protocol-${index}`,
    textValue: `Study ${index}`,
    name: `Study ${index}`,
    updatedAt: -index,
    onOpen: vi.fn(),
  }));

const panel = (count: number) => (
  <MainPanel
    rows={makeRows(count)}
    templates={BUNDLED_TEMPLATES}
    onUseTemplate={vi.fn()}
  />
);

const tab = (name: string) => screen.getByRole('tab', { name });
const openTab = () => screen.getByRole('tab', { selected: true }).textContent;
const wall = () => screen.findByRole('list', { name: 'Protocol templates' });
const filter = () =>
  screen.queryByRole('combobox', { name: 'Filter by feature' });
const filterBy = async (feature: string) => {
  await userEvent.click(
    screen.getByRole('combobox', { name: 'Filter by feature' }),
  );
  await userEvent.click(await screen.findByRole('option', { name: feature }));
};

const [first] = BUNDLED_TEMPLATES;
if (!first) throw new Error('No bundled templates');
const face = () =>
  screen.getByRole('button', { name: new RegExp(`^${first.name}`) });

describe('<MainPanel /> tabs', () => {
  it('opens the templates when there are no saved protocols', async () => {
    render(panel(0));
    expect(openTab()).toBe('Templates');
    expect(await wall()).toBeInTheDocument();
    expect(filter()).toBeInTheDocument();
    expect(screen.queryByText(/no saved protocols/)).not.toBeInTheDocument();
  });

  it('opens the protocols when there is one', () => {
    render(panel(1));
    expect(openTab()).toBe('Your protocols');
    expect(
      screen.getByRole('grid', { name: 'Your protocols' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('list', { name: 'Protocol templates' }),
    ).not.toBeInTheDocument();
    expect(filter()).not.toBeInTheDocument();
  });

  it('stays on the tab that is open when the library changes', async () => {
    const { rerender } = render(panel(0));
    rerender(panel(2));
    expect(openTab()).toBe('Templates');
    expect(await wall()).toBeInTheDocument();

    await userEvent.click(tab('Your protocols'));
    await screen.findByRole('grid', { name: 'Your protocols' });
    rerender(panel(0));
    expect(
      await screen.findByText('You have no saved protocols yet'),
    ).toBeInTheDocument();
    expect(openTab()).toBe('Your protocols');
  });

  it('has one panel, which belongs to the open tab', async () => {
    render(panel(0));
    const belongsTo = (name: string) => {
      const tabPanel = screen.getByRole('tabpanel', { name });
      expect(tab(name)).toHaveAttribute('aria-controls', tabPanel.id);
      return tabPanel;
    };
    expect(belongsTo('Templates')).toContainElement(await wall());

    await userEvent.click(tab('Your protocols'));
    const protocols = belongsTo('Your protocols');
    expect(
      await within(protocols).findByText('You have no saved protocols yet'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('list', { name: 'Protocol templates' }),
    ).not.toBeInTheDocument();
    await waitFor(() => expect(filter()).not.toBeInTheDocument());
  });
});

describe('<MainPanel /> filter', () => {
  it('counts and marks the templates that have a feature', async () => {
    render(panel(0));
    expect(screen.queryByText(/of \d+ templates/)).not.toBeInTheDocument();
    await filterBy('World map');

    expect(await screen.findByText('1 of 9 templates')).toBeInTheDocument();
    const matches = screen.getAllByText('Matches the filter');
    expect(matches.map((text) => text.closest('li')?.dataset.template)).toEqual(
      ['transnational-networks'],
    );
  });

  it('is kept while the other tab is open', async () => {
    render(panel(1));
    await userEvent.click(tab('Templates'));
    await filterBy('World map');
    await userEvent.click(tab('Your protocols'));
    await waitFor(() =>
      expect(screen.queryByText('1 of 9 templates')).not.toBeInTheDocument(),
    );
    await userEvent.click(tab('Templates'));
    expect(await screen.findByText('1 of 9 templates')).toBeInTheDocument();
  });

  it('uses an Escape while its list is open, and an open template uses the next one', async () => {
    render(panel(0));
    await userEvent.click(face());
    const combobox = screen.getByRole('combobox', {
      name: 'Filter by feature',
    });
    await userEvent.click(combobox);
    await screen.findByRole('option', { name: 'World map' });

    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(combobox).toHaveAttribute('aria-expanded', 'false'),
    );
    expect(
      screen.getByRole('button', { name: 'Close the preview' }),
    ).toBeInTheDocument();

    act(() => combobox.focus());
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Close the preview' }),
      ).not.toBeInTheDocument(),
    );
  });
});
