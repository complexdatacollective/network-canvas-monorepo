import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';

import { testId, testTypeId, testVariableId } from '../../../__tests__/testIds';

vi.mock('../../../hooks/useAssetUrl', () => ({
  useAssetUrl: vi.fn(),
}));

import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import { asEntityAttributeReference } from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import { CurrentStepProvider } from '../../../contexts/CurrentStepContext';
import { InterviewQueryClientProvider } from '../../../contexts/InterviewQueryClientProvider';
import { StageMetadataContext } from '../../../contexts/StageMetadataContext';
import { ContractProvider } from '../../../contract/context';
import { useAssetUrl } from '../../../hooks/useAssetUrl';
import protocol from '../../../store/modules/protocol';
import session from '../../../store/modules/session';
import ui from '../../../store/modules/ui';
import type { RegisterBeforeNext, StageProps } from '../../../types';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import NetworkComposer from '../NetworkComposer';

// jsdom does not implement ResizeObserver; provide a no-op stub.
beforeAll(() => {
  // jsdom does not implement pointer capture, which the canvas drag uses.
  if (!HTMLElement.prototype.setPointerCapture) {
    HTMLElement.prototype.setPointerCapture = () => undefined;
  }
  if (!HTMLElement.prototype.releasePointerCapture) {
    HTMLElement.prototype.releasePointerCapture = () => undefined;
  }
  if (typeof window.ResizeObserver === 'undefined') {
    window.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

// Default to "no image resolved" so existing tests (which don't configure
// background.image) exercise the ConcentricCircles fallback path.
beforeEach(() => {
  vi.mocked(useAssetUrl).mockReturnValue({
    url: null,
    isLoading: false,
    error: null,
  });
});

const NODE_TYPE = testTypeId('person');
const EDGE_TYPE = testTypeId('knows');
const LAYOUT_VAR = testVariableId('xy_position');
const QUICK_ADD_VAR = testVariableId('var-quick-add');

// Typed independently of the (currently narrower) protocol-validation schema
// so tests can exercise background.image ahead of the schema restoring it.
type TestBackground = {
  concentricCircles?: number;
  skewedTowardCenter?: boolean;
  image?: string;
};

const defaultBackground: TestBackground = {
  concentricCircles: 4,
  skewedTowardCenter: true,
};

const stage = {
  id: testId('nc1'),
  type: 'NetworkComposer' as const,
  label: { en: 'Network Composer' },
  layout: LAYOUT_VAR,
  nodes: [
    {
      id: testId('node-entry'),
      subject: { entity: 'node' as const, type: NODE_TYPE },
      label: { en: 'Person' },
      quickAdd: asEntityAttributeReference(QUICK_ADD_VAR),
    },
  ],
  edges: [
    {
      id: testId('edge-config'),
      subject: { entity: 'edge' as const, type: EDGE_TYPE },
      label: { en: 'Knows' },
    },
  ],
  background: defaultBackground,
};

const codebook = {
  node: {
    [NODE_TYPE]: withDefaultNodeLabel({
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' as const },
      variables: {
        [QUICK_ADD_VAR]: {
          name: 'name',
          type: 'text' as const,
        },
      },
    }),
  },
  edge: {
    [EDGE_TYPE]: {
      name: 'Knows',
      color: 'edge-color-seq-1',
      variables: {},
    },
  },
  layouts: { [LAYOUT_VAR]: { name: 'position' } },
  ego: { variables: {} },
};

const makeNodes = () => [
  {
    [entityPrimaryKeyProperty]: 'n1',
    type: NODE_TYPE,
    [entityAttributesProperty]: {
      [LAYOUT_VAR]: { x: 0.3, y: 0.3 },
    },
  },
  {
    [entityPrimaryKeyProperty]: 'n2',
    type: NODE_TYPE,
    [entityAttributesProperty]: {
      [LAYOUT_VAR]: { x: 0.7, y: 0.7 },
    },
  },
];

function renderInterface(stageOverride: typeof stage = stage) {
  const store = configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: {
        id: 's',
        promptIndex: 0,
        network: {
          nodes: makeNodes(),
          edges: [],
          ego: { [entityAttributesProperty]: {} },
        },
      } as never,
      protocol: {
        id: 'p',
        hash: 'h',
        schemaVersion: 9,
        localization: { defaultLocale: 'en', locales: ['en'] },
        codebook,
        stages: [stageOverride],
      } as never,
    },
    middleware: (g) => g({ serializableCheck: false }),
  });

  const registerBeforeNext: RegisterBeforeNext = vi.fn();
  const moveForward = vi.fn();

  const props: StageProps<'NetworkComposer'> = {
    stage: stageOverride as StageProps<'NetworkComposer'>['stage'],
    getNavigationHelpers: () => ({ moveForward, moveBackward: vi.fn() }),
  };

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <Provider store={store}>
        <DndStoreProvider>
          <InterviewQueryClientProvider protocolKey="test-protocol">
            <ContractProvider
              onFinish={vi.fn()}
              onRequestAsset={vi.fn()}
              flags={{ isE2E: false, isDevelopment: false }}
            >
              <CurrentStepProvider
                currentStep={0}
                onStepChange={() => undefined}
              >
                <StageMetadataContext.Provider value={registerBeforeNext}>
                  <DialogProvider>
                    <TestProtocolLocalization>
                      {children}
                    </TestProtocolLocalization>
                  </DialogProvider>
                </StageMetadataContext.Provider>
              </CurrentStepProvider>
            </ContractProvider>
          </InterviewQueryClientProvider>
        </DndStoreProvider>
      </Provider>
    );
  }

  render(<NetworkComposer {...props} />, { wrapper: Wrapper });

  return { store };
}

/** The accessible name of a placed node without a name. */
const PLACED_NODE = /^Node \d$/;

describe('NetworkComposer canvas', () => {
  it('renders placed nodes without names by their numbers', async () => {
    renderInterface();
    // Neither node has a name, and participants never see a codebook type's
    // name, so each shows its number among the nodes of its type.
    await waitFor(() => {
      expect(
        screen
          .getAllByRole('button', { name: PLACED_NODE })
          .map((node) => node.getAttribute('aria-label')),
      ).toEqual(['Node 1', 'Node 2']);
    });
  });

  it('puts placed nodes in the tab order so they can be reached at all', async () => {
    renderInterface();

    // Activation and dragging are declared to Node, which derives the tab
    // stop itself: focusable exactly when focusing does something.
    await waitFor(() => {
      const nodes = screen.getAllByRole('button', { name: PLACED_NODE });
      expect(nodes).toHaveLength(2);
      for (const node of nodes) {
        expect(node.tabIndex).toBe(0);
      }
    });
  });

  it('tells assistive technology which placed nodes are selected', async () => {
    renderInterface();

    await waitFor(() => {
      const nodes = screen.getAllByRole('button', { name: PLACED_NODE });
      for (const node of nodes) {
        expect(node).toHaveAttribute('aria-pressed', 'false');
      }
    });
  });

  it('keeps focus on a node selected from the keyboard', async () => {
    renderInterface();

    const nodes = await screen.findAllByRole('button', { name: PLACED_NODE });
    const node = nodes[0]!;
    node.focus();
    expect(node).toHaveFocus();

    // Pointer taps hand focus to the stage root so its shortcuts stay live;
    // doing that to a keyboard user drops them back at the tool palette.
    // Keyboard activation reaches the button as a click with detail 0.
    fireEvent.click(node, { detail: 0 });

    await waitFor(() => expect(node).toHaveFocus());
  });

  it('does not apply stale pointer modifiers to a keyboard selection', async () => {
    renderInterface();

    const nodes = await screen.findAllByRole('button', { name: PLACED_NODE });
    const [first, second] = [nodes[0]!, nodes[1]!];

    // A shift-modified pointer tap arrives as a click still carrying the
    // modifier.
    fireEvent.pointerDown(first, {
      button: 0,
      clientX: 0,
      clientY: 0,
      pointerId: 1,
    });
    fireEvent.pointerUp(first, { clientX: 0, clientY: 0, pointerId: 1 });
    fireEvent.click(first, { detail: 1, shiftKey: true });
    await waitFor(() => expect(first).toHaveAttribute('aria-pressed', 'true'));

    // A keyboard selection carries no pointer gesture, so held modifiers must
    // not turn a plain Enter into a modified selection: it selects alone.
    fireEvent.click(second, { detail: 0, shiftKey: true });

    await waitFor(() => {
      expect(second).toHaveAttribute('aria-pressed', 'true');
      expect(first).toHaveAttribute('aria-pressed', 'false');
    });
  });

  it('renders the concentric circles background svg when background.concentricCircles is set', () => {
    renderInterface();
    // Other chrome (e.g. tool palette icons) also renders aria-hidden svgs, so
    // only the decorative background layer is a reliable place to look.
    expect(
      screen
        .getByTestId('composer-background')
        .querySelectorAll('svg[aria-hidden="true"]').length,
    ).toBeGreaterThan(0);
  });

  it('renders the resolved background image instead of concentric circles when background.image is set', () => {
    vi.mocked(useAssetUrl).mockReturnValue({
      url: 'blob:mock-background-image',
      isLoading: false,
      error: null,
    });

    renderInterface({
      ...stage,
      background: { image: 'asset-1' },
    });

    const backgroundWrapper = screen.getByTestId('composer-background');
    const img = backgroundWrapper.querySelector(
      'img[src="blob:mock-background-image"]',
    );
    expect(img).toHaveAttribute('src', 'blob:mock-background-image');
    expect(img).toHaveAttribute('alt', '');
    expect(img).toHaveAttribute('aria-hidden', 'true');

    expect(
      backgroundWrapper.querySelectorAll('svg[aria-hidden="true"]'),
    ).toHaveLength(0);
  });

  it('keeps the decorative background non-interactive so background taps reach the canvas', () => {
    // Regression guard: the background wrapper sits above the canvas (absolute
    // inset-0). If it captures pointer events, it — not the canvas — becomes the
    // pointerdown target, and the `e.target === e.currentTarget` gate in
    // ComposerCanvas silently swallows every background tap, breaking add-node,
    // tap-to-deselect and lasso. jsdom can't reproduce the hit-test (it dispatches
    // straight at the canvas), so assert the layer is pointer-events-none instead.
    renderInterface();
    expect(screen.getByTestId('composer-background')).toHaveClass(
      'pointer-events-none',
    );
  });
});
