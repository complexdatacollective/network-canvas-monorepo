import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { fixtureProtocol } from '../../testing/protocolFixture.ts';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import { getInterfaceTypes } from '../interfaceOptions.ts';
import StageChooserDialog from '../StageChooserDialog.tsx';

const renderChooser = () => {
  const onChoose = vi.fn();
  const onOpenChange = vi.fn();
  renderWithEditorHost(
    <StageChooserDialog open onOpenChange={onOpenChange} onChoose={onChoose} />,
    { protocol: fixtureProtocol() },
  );
  return { onChoose, onOpenChange };
};

const capabilityFilter = (name: string) =>
  within(
    screen.getByRole('group', { name: 'Interface capability filters' }),
  ).getByRole('button', { name });

// The cards are the dialog's only buttons named by an interface title alone.
const offeredInterfaces = () =>
  getInterfaceTypes()
    .map(({ title }) => title)
    .filter((title) => screen.queryByRole('button', { name: title }) !== null);

describe('StageChooserDialog', () => {
  it('offers every interface once', () => {
    renderChooser();
    const titles = getInterfaceTypes().map(({ title }) => title);
    expect(offeredInterfaces()).toEqual(titles);
  });

  it('gives the caller the type that was chosen, and closes', () => {
    const { onChoose, onOpenChange } = renderChooser();
    fireEvent.click(screen.getByRole('button', { name: 'Sociogram' }));
    expect(onChoose.mock.calls).toEqual([['Sociogram']]);
    expect(onOpenChange.mock.calls).toEqual([[false]]);
  });

  it('chooses the first result of a search with the Enter key', () => {
    const { onChoose } = renderChooser();
    const search = screen.getByRole('searchbox', { name: 'Search interfaces' });
    fireEvent.change(search, { target: { value: 'sociogram' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onChoose.mock.calls).toEqual([['Sociogram']]);
  });

  it('chooses nothing when it is cancelled', () => {
    const { onChoose, onOpenChange } = renderChooser();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onOpenChange.mock.calls).toEqual([[false]]);
    expect(onChoose).not.toHaveBeenCalled();
  });
});

describe('StageChooserDialog capability filters', () => {
  it('finds Information, the Language Chooser, Anonymisation and the Finish Screen under Utilities', () => {
    renderChooser();

    fireEvent.click(capabilityFilter('Utilities'));

    expect(capabilityFilter('Utilities')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(offeredInterfaces()).toEqual([
      'Information',
      'Language Chooser',
      'Anonymisation Interface',
      'Finish Screen',
    ]);
  });

  it('no longer lists Anonymisation as capturing node attributes', () => {
    renderChooser();

    fireEvent.click(capabilityFilter('Capture Node Attributes'));

    expect(offeredInterfaces()).not.toContain('Anonymisation Interface');
    expect(offeredInterfaces()).toContain('Per Alter Form');
  });
});
