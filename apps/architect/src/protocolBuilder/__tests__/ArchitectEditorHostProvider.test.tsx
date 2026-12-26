import { configureStore } from '@reduxjs/toolkit';
import { act, render, screen } from '@testing-library/react';
import { type ReactNode, StrictMode, useEffect } from 'react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Router } from 'wouter';

import {
  useEditorHost,
  useEditorProtocol,
  useEditorReadOnly,
} from '@codaco/protocol-builder/host/EditorHostProvider';
import {
  type CurrentProtocol,
  CurrentProtocolSchema,
} from '@codaco/protocol-validation';
import allInterfaces from '@codaco/protocols/e2e/all-interfaces/protocol.json';
import {
  clearActiveProtocol,
  setActiveProtocol,
} from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId, setProtocolLockState } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';

import { ArchitectEditorHostProvider } from '../ArchitectEditorHostProvider.tsx';

const PROTOCOL: CurrentProtocol = CurrentProtocolSchema.parse(allInterfaces);

const openStore = () => {
  const store = configureStore({ reducer: rootReducer });
  store.dispatch(setActiveProtocolId('library-row-1'));
  store.dispatch(setActiveProtocol(PROTOCOL));
  return store;
};

const Name = () => {
  const host = useEditorHost();
  const name = useEditorProtocol((protocol) => protocol.name);
  const readOnly = useEditorReadOnly();
  return (
    <>
      <p>
        {name}, {readOnly ? 'to read' : 'to edit'}
      </p>
      <button
        type="button"
        onClick={() => void host.edit({ type: 'setDetails', name: 'Renamed' })}
      >
        Rename
      </button>
      <button
        type="button"
        onClick={() => host.links.navigate({ page: 'codebook' })}
      >
        Codebook
      </button>
    </>
  );
};

const Page = ({ onUnmount }: { onUnmount: () => void }) => {
  useEffect(() => onUnmount, [onUnmount]);
  return <p>Page</p>;
};

const renderIn = (store: ReturnType<typeof openStore>, children: ReactNode) =>
  render(
    <StrictMode>
      <Provider store={store}>
        <ArchitectEditorHostProvider>{children}</ArchitectEditorHostProvider>
      </Provider>
    </StrictMode>,
  );

describe('ArchitectEditorHostProvider', () => {
  beforeEach(() => window.history.replaceState(null, '', '/protocol'));

  it('gives the page the open protocol and follows it', () => {
    const store = openStore();
    renderIn(store, <Name />);
    expect(screen.getByText(`${PROTOCOL.name}, to edit`)).toBeInTheDocument();

    act(() => screen.getByRole('button', { name: 'Rename' }).click());
    expect(screen.getByText('Renamed, to edit')).toBeInTheDocument();

    act(() => {
      store.dispatch(setProtocolLockState('open-elsewhere'));
    });
    expect(screen.getByText('Renamed, to read')).toBeInTheDocument();
  });

  it("goes to a page through the router, so that the router's guards are asked", () => {
    const aroundNav = vi.fn();
    render(
      <Provider store={openStore()}>
        <Router aroundNav={aroundNav}>
          <ArchitectEditorHostProvider>
            <Name />
          </ArchitectEditorHostProvider>
        </Router>
      </Provider>,
    );
    act(() => screen.getByRole('button', { name: 'Codebook' }).click());
    expect(aroundNav.mock.calls[0]?.[1]).toBe('/protocol/codebook');
    expect(window.location.pathname).toBe('/protocol');
  });

  it('keeps the page when its protocol closes, and shows it when none is open', () => {
    const unmounted = vi.fn();
    const store = openStore();
    const { unmount } = render(
      <Provider store={store}>
        <ArchitectEditorHostProvider>
          <Page onUnmount={unmounted} />
          <Name />
        </ArchitectEditorHostProvider>
      </Provider>,
    );
    act(() => {
      store.dispatch(clearActiveProtocol());
    });
    expect(screen.getByText('Page')).toBeInTheDocument();
    expect(unmounted).not.toHaveBeenCalled();
    unmount();

    renderIn(
      configureStore({ reducer: rootReducer }),
      <Page onUnmount={unmounted} />,
    );
    expect(screen.getByText('Page')).toBeInTheDocument();
  });
});
