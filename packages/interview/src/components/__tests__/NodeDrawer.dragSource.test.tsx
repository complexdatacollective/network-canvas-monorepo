import { act, fireEvent, render, screen } from '@testing-library/react';
import { type ComponentProps, useEffect } from 'react';
import { Provider } from 'react-redux';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { StoreApi } from 'zustand';

import { type DndStore, DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import { useDndStoreApi } from '@codaco/fresco-ui/dnd/DndStoreProvider';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { CurrentStepProvider } from '../../contexts/CurrentStepContext';
import { InterviewI18nProvider } from '../../i18n/InterviewI18nProvider';
import { TestInterviewAssets } from '../../interfaces/__tests__/TestInterviewAssets';
import { TestProtocolLocalization } from '../../interfaces/__tests__/TestProtocolLocalization';
import {
  createEncryptionStore,
  NAME_VARIABLE,
  NODE_TYPE,
} from '../../interfaces/Anonymisation/__tests__/encryptionFixtures';
import NodeDrawer from '../NodeDrawer';

// The drawer's own tests replace the people in it; these draw them, since
// what is under test is whether a person can be picked up.

// The drawer sits inside a stage, whose node type its drop hint may name.
vi.mock('../../hooks/useStageSubjectName', () => ({
  useStageSubjectName: () => 'Person',
}));

// jsdom has neither observer; the drawer uses them.
class StubObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', StubObserver);
  vi.stubGlobal('IntersectionObserver', StubObserver);
});

const person = (id: string, name: string): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  type: NODE_TYPE,
  [entityAttributesProperty]: { [NAME_VARIABLE]: name },
});

const people = [person('alice', 'Alice'), person('bob', 'Bob')];

// Names stored as plain text, so each person's button is named by them.
const store = createEncryptionStore(people, undefined, {
  [NAME_VARIABLE]: { name: 'name', type: 'text' },
});

function CaptureDndStore({
  onStore,
}: {
  onStore: (store: StoreApi<DndStore>) => void;
}) {
  const dndStore = useDndStoreApi();
  useEffect(() => onStore(dndStore), [dndStore, onStore]);
  return null;
}

function renderDrawer(props: Omit<ComponentProps<typeof NodeDrawer>, 'nodes'>) {
  let dndStore: StoreApi<DndStore> | null = null;
  render(
    <Provider store={store}>
      <TestInterviewAssets>
        <TestProtocolLocalization>
          <InterviewI18nProvider>
            <CurrentStepProvider currentStep={0} onStepChange={() => undefined}>
              <DndStoreProvider>
                <CaptureDndStore
                  onStore={(captured) => {
                    dndStore = captured;
                  }}
                />
                <NodeDrawer nodes={people} {...props} />
              </DndStoreProvider>
            </CurrentStepProvider>
          </InterviewI18nProvider>
        </TestProtocolLocalization>
      </TestInterviewAssets>
    </Provider>,
  );
  return () => dndStore!.getState();
}

// Ctrl+D picks up the focused person when they can be dragged.
const pickUp = (target: HTMLElement) => {
  act(() => target.focus());
  fireEvent.keyDown(target, { key: 'd', ctrlKey: true });
};

describe('NodeDrawer people', () => {
  it('cannot be dragged when the drawer is given no drag source, and can be tapped', async () => {
    const onNodeClick = vi.fn();
    const dnd = renderDrawer({ onNodeClick });
    const alice = await screen.findByRole('button', { name: 'Alice' });

    pickUp(alice);
    expect(dnd().isDragging).toBe(false);
    expect(alice).not.toHaveAttribute('data-dragging');

    fireEvent.click(alice);
    expect(onNodeClick).toHaveBeenCalledTimes(1);
    expect(onNodeClick).toHaveBeenCalledWith(people[0]);
  });

  it('can be dragged, as that type, when the drawer is given a drag source', async () => {
    const dnd = renderDrawer({ dragSource: { type: 'UNPOSITIONED_NODE' } });
    const alice = await screen.findByRole('button', { name: 'Alice' });

    pickUp(alice);

    expect(dnd().isDragging).toBe(true);
    expect(dnd().dragItem?.type).toBe('UNPOSITIONED_NODE');
    // The drag carries the person, as they are in the network.
    expect(dnd().dragItem?.items).toEqual([people[0]]);
    expect(alice).toHaveAttribute('data-dragging', 'true');
  });
});
