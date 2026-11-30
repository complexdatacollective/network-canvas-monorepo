import { render } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

// Stand in for the real node so this exercises what Canvas hands down, without
// pulling in the store and protocol context ConnectedNode needs.
type ReceivedProps = {
  selected?: boolean;
  highlighted?: boolean;
  dimmed?: boolean;
  disabled?: boolean;
  onSelect?: unknown;
  style?: React.CSSProperties;
};
const received: ReceivedProps[] = [];
vi.mock('../CanvasNode', () => ({
  default: (props: ReceivedProps) => {
    received.push(props);
    return null;
  },
}));

// Draws edges from the codebook in the store, which this test has no need of.
vi.mock('../EdgeLayer', () => ({ default: () => null }));

import { testTypeId, testVariableId } from '../../__tests__/testIds';
import Canvas from '../Canvas';
import { createCanvasStore } from '../useCanvasStore';

// jsdom implements neither observer; the canvas watches its own size and the
// drop target watches size and visibility.
beforeAll(() => {
  const noopObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  };
  globalThis.ResizeObserver ??=
    noopObserver as unknown as typeof ResizeObserver;
  globalThis.IntersectionObserver ??=
    noopObserver as unknown as typeof IntersectionObserver;
});

const HIGHLIGHT_VAR = testVariableId('closeness');
const NODE_ID = 'n1';

const node = (highlighted: boolean): NcNode =>
  ({
    [entityPrimaryKeyProperty]: NODE_ID,
    type: testTypeId('person'),
    [entityAttributesProperty]: { [HIGHLIGHT_VAR]: highlighted },
  }) as unknown as NcNode;

function renderCanvas(
  props: Partial<React.ComponentProps<typeof Canvas>> = {},
  highlighted = false,
) {
  received.length = 0;
  const store = createCanvasStore();
  store.getState().setPosition(NODE_ID, { x: 0.5, y: 0.5 });

  render(
    <DndStoreProvider>
      <Canvas
        background={null}
        selectedNodeId={null}
        nodes={[node(highlighted)]}
        edges={[]}
        store={store}
        highlightAttributes={{ [testTypeId('person')]: HIGHLIGHT_VAR }}
        onNodeSelect={vi.fn()}
        {...props}
      />
    </DndStoreProvider>,
  );

  return received[0];
}

describe('Canvas node toggle wiring', () => {
  // The derivation is unit-tested on its own; this asserts Canvas actually
  // routes through it, which a helper test cannot show.
  it('reports the highlight attribute for a highlight prompt', () => {
    expect(renderCanvas({ nodeToggle: 'highlight' }, true)?.selected).toBe(
      true,
    );
    expect(renderCanvas({ nodeToggle: 'highlight' }, false)?.selected).toBe(
      false,
    );
  });

  it('reports the pending edge source for an edge prompt', () => {
    expect(
      renderCanvas({ nodeToggle: 'edge', selectedNodeId: NODE_ID })?.selected,
    ).toBe(true);
    expect(renderCanvas({ nodeToggle: 'edge' })?.selected).toBe(false);
  });

  it('unwires activation entirely for a prompt that toggles nothing', () => {
    // Activation does nothing, so the node must be no kind of toggle — not
    // selectable, and never announced as pressable.
    const props = renderCanvas({ nodeToggle: null }, true);
    expect(props?.onSelect).toBeUndefined();
    expect(props?.selected).toBe(false);
  });

  it('highlights a node only by the attribute its type names', () => {
    expect(renderCanvas({}, true)?.highlighted).toBe(true);
    expect(
      renderCanvas({ highlightAttributes: { other: HIGHLIGHT_VAR } }, true)
        ?.highlighted,
    ).toBe(false);
  });

  it('dims only the nodes isNodeDimmed names, without disabling them', () => {
    const dimmed = renderCanvas({ isNodeDimmed: () => true });
    expect(dimmed?.dimmed).toBe(true);
    expect(dimmed?.disabled).toBe(false);
    expect(renderCanvas({ isNodeDimmed: () => false })?.dimmed).toBe(false);
  });

  it('wires activation whenever the prompt has a toggle', () => {
    expect(renderCanvas({ nodeToggle: 'highlight' })?.onSelect).toBeDefined();
    expect(renderCanvas({ nodeToggle: 'edge' })?.onSelect).toBeDefined();
  });
});
