import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ComponentProps, type ReactNode, StrictMode } from 'react';
import { Provider } from 'react-redux';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { actionCreators as protocolActions } from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { ProtocolReadOnlyContext } from '~/hooks/useProtocolReadOnly';
import { developmentProtocol } from '~/templates/development-protocol';

import Codebook from '../Codebook';
import { clearCodebookView } from '../codebookView';

type Options = ComponentProps<typeof Codebook> & {
  protocol?: CurrentProtocol;
  prepare?: (protocol: CurrentProtocol) => void;
  readOnly?: boolean;
  /** Keeps the search and the filter of the page rendered before it. */
  keepView?: boolean;
  /** Rendered before the codebook, within the same providers. */
  before?: ReactNode;
};

/** The Codebook page's content for a protocol, by default the development one. */
export const renderCodebook = ({
  protocol = developmentProtocol,
  prepare,
  readOnly = false,
  keepView = false,
  before,
  ...props
}: Options = {}) => {
  if (!keepView) clearCodebookView();
  const edited = structuredClone(protocol);
  prepare?.(edited);
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }),
  });
  store.dispatch(protocolActions.setActiveProtocol(edited));
  store.dispatch(setActiveProtocolId('protocol-1'));
  const client = new QueryClient();
  const tree = (next: ComponentProps<typeof Codebook>) => (
    <StrictMode>
      <Provider store={store}>
        <QueryClientProvider client={client}>
          <ProtocolReadOnlyContext value={readOnly}>
            <DialogProvider>
              {before}
              <Codebook {...next} />
            </DialogProvider>
          </ProtocolReadOnlyContext>
        </QueryClientProvider>
      </Provider>
    </StrictMode>
  );
  const { rerender, unmount } = render(tree(props));
  return {
    store,
    user: userEvent.setup(),
    unmount,
    rerender: (next: ComponentProps<typeof Codebook>) => rerender(tree(next)),
  };
};

/** One section of the table: a type, the participant or the layouts. */
export const sectionNamed = (name: string): HTMLElement => {
  const section = screen
    .getByRole('heading', { level: 2, name })
    .closest('tbody');
  if (section === null) throw new Error(`No section “${name}”.`);
  return section;
};

export const querySection = (name: string) =>
  screen.queryByRole('heading', { level: 2, name });
