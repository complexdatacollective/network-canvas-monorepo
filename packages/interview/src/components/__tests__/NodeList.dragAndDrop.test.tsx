import { act, fireEvent, render, screen } from '@testing-library/react';
import { motion } from 'motion/react';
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
import NodeList from '../NodeList';

// jsdom has neither observer; the list uses them.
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

// Names stored as plain text, so each person's option is named by them.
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

function renderList(props: ComponentProps<typeof NodeList>) {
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
                <motion.div initial="initial" animate="animate">
                  <NodeList id="people" items={people} {...props} />
                </motion.div>
              </DndStoreProvider>
            </CurrentStepProvider>
          </InterviewI18nProvider>
        </TestProtocolLocalization>
      </TestInterviewAssets>
    </Provider>,
  );
  return () => dndStore!.getState();
}

// Ctrl+D picks up the focused person in a list whose people can be dragged.
const pickUp = (option: HTMLElement) => {
  act(() => option.focus());
  fireEvent.keyDown(option, { key: 'd', ctrlKey: true });
};

describe('NodeList drag and drop', () => {
  it('does not let its people be dragged when it is given no itemType', async () => {
    const dnd = renderList({});
    const alice = await screen.findByRole('option', { name: 'Alice' });

    pickUp(alice);

    expect(dnd().isDragging).toBe(false);
    expect(alice).not.toHaveAttribute('data-dragging');
  });

  it('lets its people be dragged when it is given an itemType', async () => {
    const dnd = renderList({ itemType: 'NODE' });
    const alice = await screen.findByRole('option', { name: 'Alice' });

    pickUp(alice);

    expect(dnd().isDragging).toBe(true);
    expect(dnd().dragItem?.type).toBe('NODE');
    expect(alice).toHaveAttribute('data-dragging', 'true');
  });

  it('is not a drop target when it is given no onDrop', async () => {
    const dnd = renderList({ itemType: 'NODE' });
    await screen.findByRole('option', { name: 'Alice' });

    expect(dnd().dropTargets.has('people-container')).toBe(false);
  });

  it('is a drop target, named for screen readers, when it is given onDrop', async () => {
    const dnd = renderList({
      onDrop: () => true,
      accepts: ['NODE'],
      announcedName: 'Added people',
    });
    await screen.findByRole('option', { name: 'Alice' });

    expect(dnd().dropTargets.get('people-container')).toMatchObject({
      accepts: ['NODE'],
      announcedName: 'Added people',
    });
  });
});
