import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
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

const people = [
  person('alice', 'Alice'),
  person('bob', 'Bob'),
  person('cleo', 'Cleo'),
];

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

/** What the live regions of the drag sources say. */
const announcements = () =>
  [...document.querySelectorAll('[role="status"]')].map(
    (region) => region.textContent,
  );

/** jsdom has no PointerEvent; a MouseEvent carries the coordinates. */
const pointer = (type: string, target: EventTarget, x = 0) => {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: 0,
  });
  Object.assign(event, { pointerId: 1, pointerType: 'mouse' });
  act(() => {
    target.dispatchEvent(event);
  });
};

// Ctrl+D picks up the focused person in a list whose people can be dragged.
const pickUp = (option: HTMLElement) => {
  act(() => option.focus());
  fireEvent.keyDown(option, { key: 'd', ctrlKey: true });
};

describe('NodeList drag and drop', () => {
  it('does not let its people be dragged when it is given no drag source', async () => {
    const dnd = renderList({});
    const alice = await screen.findByRole('option', { name: 'Alice' });

    pickUp(alice);

    expect(dnd().isDragging).toBe(false);
    expect(alice).not.toHaveAttribute('data-dragging');
  });

  it('lets its people be dragged when it is given a drag source', async () => {
    const dnd = renderList({ dragSource: { type: 'NODE' } });
    const alice = await screen.findByRole('option', { name: 'Alice' });

    pickUp(alice);

    expect(dnd().isDragging).toBe(true);
    expect(dnd().dragItem?.type).toBe('NODE');
    expect(dnd().dragItem?.items).toEqual([people[0]]);
    expect(alice).toHaveAttribute('data-dragging', 'true');
    await waitFor(() =>
      expect(announcements()).toContainEqual(
        expect.stringContaining('Alice grabbed'),
      ),
    );
  });

  it('is not a drop target when it is given no drop target', async () => {
    const dnd = renderList({ dragSource: { type: 'NODE' } });
    await screen.findByRole('option', { name: 'Alice' });

    expect(dnd().dropTargets.has('people-container')).toBe(false);
  });

  it('is a drop target, named for screen readers, when it is given a drop target', async () => {
    const dnd = renderList({
      dropTarget: {
        onDrop: () => true,
        accepts: ['NODE'],
        announcedName: 'Added people',
      },
    });
    await screen.findByRole('option', { name: 'Alice' });

    expect(dnd().dropTargets.get('people-container')).toMatchObject({
      accepts: ['NODE'],
      announcedName: 'Added people',
    });
  });

  it('hands its drop target the people dropped', async () => {
    const onDrop = vi.fn(() => true);
    const dnd = renderList({
      dropTarget: { onDrop, accepts: ['NODE'], announcedName: 'Added people' },
    });
    await screen.findByRole('option', { name: 'Alice' });

    act(() => {
      dnd().startDrag(
        {
          id: 'elsewhere',
          type: 'NODE',
          items: [people[1]!, people[2]!],
          sourceIds: ['elsewhere'],
          mode: 'keyboard',
          _sourceZone: null,
        },
        { x: 0, y: 0, width: 10, height: 10 },
      );
    });
    act(() => {
      dnd().setActiveDropTarget('people-container');
      dnd().endDrag(true);
    });

    await waitFor(() =>
      expect(onDrop).toHaveBeenCalledExactlyOnceWith([people[1], people[2]]),
    );
  });
});

describe('a NodeList that selects several people', () => {
  const selected = {
    selectionMode: 'multiple' as const,
    defaultSelectedKeys: ['cleo', 'alice'],
  };

  it('drags everyone selected when a selected person is picked up', async () => {
    const dnd = renderList({ dragSource: { type: 'NODE' }, ...selected });
    const cleo = await screen.findByRole('option', { name: 'Cleo' });

    pickUp(cleo);

    // In the order of the list, not the order of selection.
    expect(dnd().dragItem?.items).toEqual([people[0], people[2]]);
    expect(screen.getByRole('option', { name: 'Alice' })).toHaveAttribute(
      'data-dragging',
      'true',
    );
    expect(screen.getByRole('option', { name: 'Bob' })).not.toHaveAttribute(
      'data-dragging',
    );
    await waitFor(() =>
      expect(announcements()).toContainEqual(
        expect.stringContaining('2 people grabbed'),
      ),
    );
  });

  it('drags only the person picked up when they are not selected', async () => {
    const dnd = renderList({ dragSource: { type: 'NODE' }, ...selected });
    const bob = await screen.findByRole('option', { name: 'Bob' });

    pickUp(bob);

    expect(dnd().dragItem?.items).toEqual([people[1]]);
  });

  it('drags everyone selected by pointer, shown as a stack', async () => {
    const dnd = renderList({ dragSource: { type: 'NODE' }, ...selected });
    const cleo = await screen.findByRole('option', { name: 'Cleo' });
    HTMLElement.prototype.setPointerCapture = vi.fn();
    HTMLElement.prototype.releasePointerCapture = vi.fn();
    HTMLElement.prototype.hasPointerCapture = vi.fn(() => true);
    document.elementsFromPoint = () => [];

    pointer('pointerdown', cleo);
    pointer('pointermove', document, 40);

    expect(dnd().dragItem?.items).toEqual([people[0], people[2]]);
    expect(document.querySelector('[data-drag-preview-count]')).toHaveAttribute(
      'data-drag-preview-count',
      '2',
    );

    pointer('pointercancel', document, 40);
    expect(dnd().isDragging).toBe(false);
  });

  it('selects a person on a tap, as the census list does, without a drag source', async () => {
    const onItemClick = vi.fn();
    const dnd = renderList({ selectionMode: 'multiple', onItemClick });
    const bob = await screen.findByRole('option', { name: 'Bob' });

    fireEvent.click(bob);
    expect(screen.getByRole('option', { name: 'Bob' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(onItemClick).toHaveBeenCalledExactlyOnceWith(people[1]);

    // Without a drag source, nobody is picked up.
    pickUp(bob);
    expect(dnd().isDragging).toBe(false);
  });
});
