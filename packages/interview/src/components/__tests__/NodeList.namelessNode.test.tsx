import { render, screen } from '@testing-library/react';
import { motion } from 'motion/react';
import { Provider } from 'react-redux';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import {
  dynamicValueNameFor,
  type Label,
  type Variable,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testVariableId } from '../../__tests__/testIds';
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

// The name the list gives the collection for announcing a dragged item.
const dragged = vi.hoisted(() => ({
  announcedNameOf: undefined as
    | ((key: string) => string | undefined)
    | undefined,
}));
vi.mock(
  '@codaco/fresco-ui/collection/dnd/useDragAndDrop',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('@codaco/fresco-ui/collection/dnd/useDragAndDrop')
      >();
    return {
      ...actual,
      useDragAndDrop: <T,>(
        options: Parameters<typeof actual.useDragAndDrop<T>>[0],
      ) => {
        dragged.announcedNameOf = options.getItemAnnouncedName;
        return actual.useDragAndDrop<T>(options);
      },
    };
  },
);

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

const NOTE_VARIABLE = testVariableId('note');

const variables: Record<string, Variable> = {
  [NAME_VARIABLE]: { name: 'name', type: 'text', component: 'Text' },
  [NOTE_VARIABLE]: { name: 'note', type: 'text', component: 'Text' },
};

/** A Label that shows only the note, which comes out blank without one. */
const noteLabel: Label = {
  logic: 'same',
  wording: {
    everyLanguage: `{${dynamicValueNameFor({
      kind: 'attribute',
      role: 'node',
      variableId: NOTE_VARIABLE,
    })}}`,
  },
};

const person = (
  id: string,
  attributes: NcNode[typeof entityAttributesProperty],
): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  type: NODE_TYPE,
  [entityAttributesProperty]: attributes,
});

describe('NodeList with a node whose Label comes out blank', () => {
  it('names the node, and a drag of it, in plain words', async () => {
    const nameless = person('nameless', { [NAME_VARIABLE]: 'Ada' });
    const noted = person('noted', { [NOTE_VARIABLE]: 'Bee' });
    const nodes = [nameless, noted];
    const store = createEncryptionStore(nodes, undefined, variables, {
      personType: { label: noteLabel },
    });
    render(
      <Provider store={store}>
        <TestInterviewAssets>
          <TestProtocolLocalization>
            <InterviewI18nProvider>
              <CurrentStepProvider
                currentStep={0}
                onStepChange={() => undefined}
              >
                <DndStoreProvider>
                  <motion.div initial="initial" animate="animate">
                    <NodeList
                      id="people"
                      items={nodes}
                      announcedName="People"
                    />
                  </motion.div>
                </DndStoreProvider>
              </CurrentStepProvider>
            </InterviewI18nProvider>
          </TestProtocolLocalization>
        </TestInterviewAssets>
      </Provider>,
    );

    expect(
      await screen.findByRole('option', { name: 'Item without a name' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Bee' })).toBeInTheDocument();
    expect(dragged.announcedNameOf?.('nameless')).toBe('Item without a name');
    expect(dragged.announcedNameOf?.('noted')).toBe('Bee');
  });
});
