import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ComponentProps, useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';

import { DndStoreProvider } from '../DndStoreProvider';
import { useDragSource } from '../useDragSource';
import { useDropTarget } from '../useDropTarget';

// jsdom implements no hit testing: nothing is ever under a place.
beforeEach(() => {
  document.elementsFromPoint = () => [];
});

type Announcements = NonNullable<
  Parameters<typeof useDragSource>[0]['announcements']
>;

function Source({ announcements }: { announcements?: Announcements }) {
  const { dragProps } = useDragSource({
    payload: () => ({ type: 'stage', items: [{ id: 'consent' }] }),
    announcedName: 'Consent',
    announcements,
  });
  return <div {...dragProps}>Consent</div>;
}

function Target(props: ComponentProps<'div'>) {
  const [dropped, setDropped] = useState(false);
  const { dropProps } = useDropTarget({
    id: 'end',
    accepts: ['stage'],
    announcedName: 'the end',
    onDrop: () => setDropped(true),
  });
  return (
    <div {...dropProps} {...props}>
      {dropped ? 'dropped' : 'empty'}
    </div>
  );
}

const renderWith = (announcements?: Announcements) => {
  render(
    <DndStoreProvider>
      <Source announcements={announcements} />
      <Target />
    </DndStoreProvider>,
  );
  screen.getByRole('button', { name: 'Consent' }).focus();
  return userEvent.setup();
};

const said = () =>
  screen
    .getAllByRole('status')
    .map((region) => region.textContent)
    .join('');

describe('what a keyboard drag announces', () => {
  it('is in English without announcements', async () => {
    const user = renderWith();
    await user.keyboard('{Control>}d{/Control}');
    expect(said()).toBe(
      'Consent grabbed, use arrow keys to navigate to drop targets, press Escape to cancel',
    );
    await user.keyboard('{ArrowDown}');
    expect(said()).toBe('Drop target 1 of 1: the end');
    await user.keyboard('{Escape}');
    expect(said()).toBe(
      'Drop cancelled, Consent returned to original position',
    );
  });

  it('is what the host gives for each step', async () => {
    const user = renderWith({
      pickedUp: (name) => `Moving ${name}.`,
      overTarget: ({ position, total, name }) => `${position}/${total} ${name}`,
      cancelled: (name) => `${name} stays.`,
    });
    await user.keyboard('{Control>}d{/Control}');
    expect(said()).toBe('Moving Consent.');
    await user.keyboard('{ArrowDown}');
    expect(said()).toBe('1/1 the end');
    await user.keyboard('{Escape}');
    expect(said()).toBe('Consent stays.');
  });

  it('is marked with the language that it is in', async () => {
    render(
      <DndStoreProvider>
        <div lang="ar" style={{ direction: 'rtl' }}>
          <Source announcements={{ pickedUp: () => 'رُفع' }} />
        </div>
      </DndStoreProvider>,
    );
    screen.getByRole('button', { name: 'Consent' }).focus();
    const user = userEvent.setup();
    const region = () =>
      screen
        .getAllByRole('status')
        .find((candidate) => candidate.textContent !== '');

    await user.keyboard('{Control>}d{/Control}');
    expect(region()).toHaveAttribute('lang', 'ar');
    expect(region()).toHaveAttribute('dir', 'rtl');
    await user.keyboard('{Escape}');
    expect(region()).toHaveAttribute('lang', 'en');
    expect(region()).toHaveAttribute('dir', 'ltr');
  });

  it('keeps the English for a step that the host leaves out', async () => {
    const user = renderWith({ pickedUp: (name) => `Moving ${name}.` });
    await user.keyboard('{Control>}d{/Control}');
    await user.keyboard('{Escape}');
    expect(said()).toBe(
      'Drop cancelled, Consent returned to original position',
    );
  });
});
