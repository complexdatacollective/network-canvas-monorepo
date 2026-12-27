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

function Source() {
  const { dragProps } = useDragSource({
    payload: () => ({ type: 'stage', items: [{ id: 'consent' }] }),
    announcedName: 'Consent',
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

const renderSource = () => {
  render(
    <DndStoreProvider>
      <Source />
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
  it('is each step, in English', async () => {
    const user = renderSource();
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
});
