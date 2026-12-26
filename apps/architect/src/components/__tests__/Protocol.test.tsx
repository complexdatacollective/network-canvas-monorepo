import { configureStore } from '@reduxjs/toolkit';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import type { CurrentProtocol } from '@codaco/protocol-validation';
import { timelineActions } from '~/ducks/middleware/timeline';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { setProtocolLockState } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { ArchitectEditorHostProvider } from '~/protocolBuilder/ArchitectEditorHostProvider';
import { getProtocol } from '~/selectors/protocol';

import Protocol from '../Protocol';

vi.mock('~/components/Timeline', () => ({
  default: () => null,
}));

const protocol: CurrentProtocol = {
  name: 'Study',
  description: 'About the study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  assetManifest: {},
  codebook: { node: {}, edge: {}, ego: {} },
  stages: [],
};

const renderPage = () => {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }),
  });
  store.dispatch(setActiveProtocol(protocol));
  render(
    <Provider store={store}>
      <ArchitectEditorHostProvider>
        <Protocol />
      </ArchitectEditorHostProvider>
    </Provider>,
  );
  return { store, user: userEvent.setup() };
};

const nameControl = () =>
  screen.getByRole('textbox', { name: 'Protocol name' });
const descriptionControl = () =>
  screen.getByRole('textbox', { name: 'Protocol description' });

describe('Protocol', () => {
  it('gives the Stages page an h1 that route changes land focus on', () => {
    renderPage();

    const heading = screen.getByRole('heading', { level: 1, name: 'Stages' });
    expect(heading).toHaveAttribute('data-route-focus-target');
    expect(heading).toHaveAttribute('tabindex', '-1');
  });

  it('saves the name and the description in the open protocol, and follows undo', async () => {
    const { store, user } = renderPage();

    await user.clear(nameControl());
    await user.type(nameControl(), 'Pilot{Enter}');
    expect(getProtocol(store.getState())?.name).toBe('Pilot');

    await user.type(descriptionControl(), ', in short');
    await user.tab();
    expect(getProtocol(store.getState())?.description).toBe(
      'About the study, in short',
    );

    act(() => {
      store.dispatch(timelineActions.undo());
    });
    expect(descriptionControl()).toHaveValue('About the study');
    expect(nameControl()).toHaveValue('Pilot');

    act(() => {
      store.dispatch(timelineActions.undo());
    });
    expect(nameControl()).toHaveValue('Study');
  });

  it('cannot be changed while another tab has the protocol open', () => {
    const { store } = renderPage();
    expect(nameControl()).toBeEnabled();

    act(() => {
      store.dispatch(setProtocolLockState('open-elsewhere'));
    });

    expect(nameControl()).toBeDisabled();
    expect(descriptionControl()).toBeDisabled();
  });

  it('links to the codebook', async () => {
    const { user } = renderPage();

    await user.click(screen.getByRole('link', { name: '0 node types' }));

    expect(window.location.pathname).toBe('/protocol/codebook');
    window.history.replaceState(null, '', '/');
  });
});
