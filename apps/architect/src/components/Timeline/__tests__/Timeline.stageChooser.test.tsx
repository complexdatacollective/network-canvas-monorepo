import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { actionCreators as protocolActions } from '~/ducks/modules/activeProtocol';
import { rootReducer } from '~/ducks/modules/root';
import { developmentProtocol } from '~/templates/development-protocol';

import Timeline from '../Timeline';

describe('choosing a stage from the timeline', () => {
  // jsdom does not implement scrollIntoView, which the highlight effect calls.
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('highlights the row under a pointer that moved before the dialog opened', async () => {
    const store = configureStore({
      reducer: rootReducer,
      middleware: (getDefault) =>
        getDefault({ serializableCheck: false, immutableCheck: false }),
    });
    store.dispatch(protocolActions.setActiveProtocol(developmentProtocol));
    render(
      <Provider store={store}>
        <Timeline />
      </Provider>,
    );

    fireEvent.mouseMove(window);
    fireEvent.click(screen.getByRole('button', { name: 'Add new stage' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Select an Interface Type',
    });
    const row = within(dialog).getByRole('button', {
      name: 'Name Generator (quick add)',
    });
    expect(row).not.toHaveClass('bg-builder-highlight');

    fireEvent.mouseEnter(row);

    expect(row).toHaveClass('bg-builder-highlight');
  });
});
