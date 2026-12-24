import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import { testProtocol } from '~/__tests__/helpers';
import CodebookPage from '~/components/pages/CodebookPage';
import VariableRoleConflictsAlert from '~/components/VariableRoleConflictsAlert';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { architectCatalogSource } from '~/locales/catalogs';
import { ArchitectEditorHostProvider } from '~/protocolBuilder/ArchitectEditorHostProvider';
import { codebookView } from '~/utils/codebookView';

import { ArchitectI18nProvider } from '../ArchitectI18nProvider';
import { ARCHITECT_LOCALE_KEY } from '../preference';

// Every attribute, so many that both languages group the digits.
const ATTRIBUTE_COUNT = 12_345;

// Supply a large count of conflicts without a protocol that has them.
const conflicts = vi.hoisted(() => {
  const entries: never[] = [];
  entries.length = 45_678;
  return entries;
});
vi.mock('~/selectors/issues', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/selectors/issues')>()),
  getVariableRoleConflicts: () => conflicts,
}));

// The provider shows a language once its catalog has loaded. Loading
// Spanish up front lets a switch to it render synchronously, as the
// assertions below expect.
beforeAll(() => architectCatalogSource.load('es'));

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
});

afterEach(() => {
  cleanup();
  codebookView.clear();
  vi.restoreAllMocks();
});

it('formats the Codebook counts and the sibling conflict count in the active locale', () => {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }),
  });
  store.dispatch(
    setActiveProtocol(
      testProtocol({
        codebook: {
          ego: {
            variables: Object.fromEntries(
              Array.from({ length: ATTRIBUTE_COUNT }, (_, index) => [
                `attribute-${index}`,
                { name: `attribute_${index}`, type: 'text' as const },
              ]),
            ),
          },
        },
      }),
    ),
  );
  store.dispatch(setActiveProtocolId('protocol-1'));
  // The rows themselves are not what this is about.
  codebookView.set({
    search: '',
    unusedOnly: false,
    collapsed: new Set(['ego']),
  });
  render(
    <Provider store={store}>
      <QueryClientProvider client={new QueryClient()}>
        <ArchitectI18nProvider>
          <ArchitectEditorHostProvider>
            <CodebookPage />
          </ArchitectEditorHostProvider>
          <VariableRoleConflictsAlert />
        </ArchitectI18nProvider>
      </QueryClientProvider>
    </Provider>,
  );
  // The one section there is, so the one being read.
  const entry = () => document.querySelector('[aria-current="location"]');

  expect(screen.getByRole('table')).toHaveTextContent(
    '12,345 attributes · not used',
  );
  expect(entry()).toHaveTextContent('12,345 unused');
  expect(
    screen.getByText(
      '45,678 attributes are written both with and without validation',
    ),
  ).toBeInTheDocument();

  act(() => {
    localStorage.setItem(ARCHITECT_LOCALE_KEY, 'es');
    window.dispatchEvent(
      new StorageEvent('storage', { key: ARCHITECT_LOCALE_KEY }),
    );
  });
  // The words of the new page are translated in a pass of their own; its
  // numbers follow the language already.
  expect(entry()).toHaveTextContent('12.345 attributes');
  expect(
    screen.getByText(
      '45.678 atributos se escriben tanto con validación como sin ella',
    ),
  ).toBeInTheDocument();
});
