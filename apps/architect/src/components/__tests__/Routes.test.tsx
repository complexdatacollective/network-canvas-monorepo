import { Toast } from '@base-ui/react/toast';
import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CurrentProtocol } from '@codaco/protocol-validation';
import createTimeline from '~/ducks/middleware/timeline';
import activeProtocol, {
  setActiveProtocol,
} from '~/ducks/modules/activeProtocol';
import app from '~/ducks/modules/app';
import protocolsReducer, { addProtocol } from '~/ducks/modules/protocols';
import protocolValidation from '~/ducks/modules/protocolValidation';

import { loadProtocolRoutes } from '../protocolRoutesLoader';
import Routes from '../Routes';

// Mock wouter
const mockLocation = vi.fn();
const mockNavigate = vi.fn();

type RouteProps = {
  path: string | RegExp;
  component?: React.ComponentType<Record<string, unknown>>;
  children?: ReactNode;
} & Record<string, unknown>;

vi.mock('wouter', () => ({
  useLocation: () => [mockLocation(), mockNavigate],
  Route: ({ path, component: Component, children }: RouteProps) => {
    const currentPath = mockLocation();
    // Simple path matching for testing
    if (
      (path instanceof RegExp && path.test(currentPath)) ||
      path === currentPath ||
      (path === '/protocol' && currentPath.startsWith('/protocol/')) ||
      // Routes' own match for the lazily loaded editor routes.
      (path === '/protocol/*?' &&
        (currentPath === '/protocol' || currentPath.startsWith('/protocol/')))
    ) {
      if (Component) return <Component />;
      return <>{children}</>;
    }
    return null;
  },
  // This mock's Switch renders every child rather than the first match, so it
  // cannot show the fallback; RoutesUnknownPath.test.tsx covers it against
  // wouter's own router.
  Redirect: () => null,
  Switch: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

// ProtocolRouteGuard sends a protocol route with no protocol home through the
// raw browser-location navigate (not wouter's setter, which would raise the
// leave-editor confirmation over a redirect the user never asked for).
const { mockBrowserNavigate } = vi.hoisted(() => ({
  mockBrowserNavigate: vi.fn(),
}));

vi.mock('wouter/use-browser-location', () => ({
  navigate: mockBrowserNavigate,
}));

// Mock components to avoid complex rendering
vi.mock('~/components/Home/Home', () => ({
  default: () => <div data-testid="home">Home Component</div>,
}));

vi.mock('~/components/SketchImport/SketchImport', () => ({
  default: () => <div data-testid="sketch-import">Sketch Import Component</div>,
}));

vi.mock('~/components/Protocol', () => ({
  default: () => <div data-testid="protocol">Protocol Component</div>,
}));

vi.mock('~/components/pages/SummaryPage', () => ({
  default: () => <div data-testid="summary">Summary Component</div>,
}));

// Mock ProjectLayout so children render directly without needing the full nav setup
vi.mock('~/components/ProjectNav/ProjectLayout', () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

const mockProtocolName = 'Test Protocol';
const mockProtocolDescription = 'test description';

const mockProtocol: CurrentProtocol = {
  name: mockProtocolName,
  description: mockProtocolDescription,
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  stages: [],
  codebook: {
    node: {},
    edge: {},
    ego: {},
  },
  assetManifest: {},
};

const createTestStore = () =>
  configureStore({
    reducer: combineReducers({
      app,
      protocols: protocolsReducer,
      protocolValidation,
      activeProtocol: createTimeline(activeProtocol),
    }),
  });

type TestStore = ReturnType<typeof createTestStore>;

const createWrapper = (store: TestStore) => {
  return ({ children }: { children: ReactNode }) => (
    <Provider store={store}>{children}</Provider>
  );
};

describe('Routes', () => {
  // Routes loads the editor routes on demand. Load them up front, as the app
  // does once its start screen is up, so no test's wait includes compiling the
  // whole editor.
  beforeAll(async () => {
    await loadProtocolRoutes();
  }, 60_000);

  let store: TestStore;

  beforeEach(() => {
    store = createTestStore();
    mockLocation.mockClear();
    mockNavigate.mockClear();
    mockBrowserNavigate.mockClear();
  });

  it('should render Home component on root path', () => {
    mockLocation.mockReturnValue('/');

    render(
      <Toast.Provider>
        <Routes />
      </Toast.Provider>,
      {
        wrapper: createWrapper(store),
      },
    );

    expect(screen.getByTestId('home')).toBeInTheDocument();
  });

  it('should render Protocol component on protocol path', async () => {
    // Add protocol to store
    store.dispatch(
      addProtocol({
        protocol: mockProtocol,
        name: mockProtocolName,
        description: mockProtocolDescription,
      }),
    );
    store.dispatch(setActiveProtocol(mockProtocol));

    mockLocation.mockReturnValue('/protocol');

    render(
      <Toast.Provider>
        <Routes />
      </Toast.Provider>,
      {
        wrapper: createWrapper(store),
      },
    );

    // The editor routes are loaded on demand.
    expect(await screen.findByTestId('protocol')).toBeInTheDocument();
    expect(mockBrowserNavigate).not.toHaveBeenCalled();
  });

  // The phantom "Untitled protocol": every reducer under activeProtocol no-ops
  // against a null present, so an editor rendered here accepts input and drops
  // all of it.
  it('renders no protocol route, and leaves for Home, when no protocol is open', () => {
    mockLocation.mockReturnValue('/protocol');

    const { container } = render(
      <Toast.Provider>
        <Routes />
      </Toast.Provider>,
      {
        wrapper: createWrapper(store),
      },
    );

    expect(screen.queryByTestId('protocol')).not.toBeInTheDocument();
    // Nothing but RouteFocus's always-mounted (and empty) announcement region:
    // a live region has to exist before its content changes to be announced at
    // all, so it is deliberately outside the guard and outside the Switch. And
    // the toolbar, with only the Feedback button that every page has.
    const page = container.querySelectorAll(':scope > *:not([aria-live])');
    expect(page).toHaveLength(1);
    expect(page[0]?.textContent).toBe('Feedback');
    expect(page[0]).toContainElement(
      screen.getByRole('button', { name: 'Feedback' }),
    );
    expect(mockBrowserNavigate).toHaveBeenCalledWith('/', { replace: true });
  });

  it('should handle invalid protocol routes gracefully', async () => {
    store.dispatch(setActiveProtocol(mockProtocol));
    mockLocation.mockReturnValue('/protocol/non-existent-id');

    render(
      <Toast.Provider>
        <Routes />
      </Toast.Provider>,
      {
        wrapper: createWrapper(store),
      },
    );

    // Should still render the Protocol component, which will handle the missing protocol
    expect(await screen.findByTestId('protocol')).toBeInTheDocument();
  });

  it('should handle root path with trailing slash', () => {
    mockLocation.mockReturnValue('/');

    render(
      <Toast.Provider>
        <Routes />
      </Toast.Provider>,
      {
        wrapper: createWrapper(store),
      },
    );

    expect(screen.getByTestId('home')).toBeInTheDocument();
  });

  // Not a protocol route: it must render with no protocol open, since its job
  // is to open one.
  it('renders the Sketch import page without a protocol open', () => {
    mockLocation.mockReturnValue('/import-from-sketch');

    render(
      <Toast.Provider>
        <Routes />
      </Toast.Provider>,
      {
        wrapper: createWrapper(store),
      },
    );

    expect(screen.getByTestId('sketch-import')).toBeInTheDocument();
    expect(screen.queryByTestId('home')).not.toBeInTheDocument();
    expect(mockBrowserNavigate).not.toHaveBeenCalled();
  });
});
