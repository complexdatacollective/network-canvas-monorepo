import { render, screen } from '@testing-library/react';
import { motion } from 'motion/react';
import { Provider } from 'react-redux';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import {
  asEntityAttributeReference,
  type Panel as PanelType,
  type Variable,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testVariableId } from '../../../../__tests__/testIds';
import { CurrentStepProvider } from '../../../../contexts/CurrentStepContext';
import { InterviewI18nProvider } from '../../../../i18n/InterviewI18nProvider';
import { TestInterviewAssets } from '../../../__tests__/TestInterviewAssets';
import { TestProtocolLocalization } from '../../../__tests__/TestProtocolLocalization';
import {
  createEncryptionStore,
  NODE_TYPE,
} from '../../../Anonymisation/__tests__/encryptionFixtures';
import NodePanel from '../NodePanel';

const NOTE_VARIABLE = testVariableId('note');

// No attribute's name contains "name" or "label", so the default Label
// shows the Node number.
const variables: Record<string, Variable> = {
  [NOTE_VARIABLE]: { name: 'note', type: 'text', component: 'Text' },
};

const row = (id: string): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  type: NODE_TYPE,
  [entityAttributesProperty]: { [NOTE_VARIABLE]: `note ${id}` },
});

/** The rows of a data file: none of them is in the network. */
const rows = [row('row-1'), row('row-2'), row('row-3')];

vi.mock('../../../../hooks/useExternalData', () => ({
  default: () => ({ externalData: rows, status: { state: 'ready' } }),
}));

vi.mock('../../../../hooks/useCustomShapeSvgs', () => ({
  useCustomShapeSvgs: () => ({}),
}));

// What the list gives the collection: the text it types ahead by, for each
// row as the collection last read it, and the name it announces a drag by.
const recorded = vi.hoisted(() => ({
  typeahead: new Map<string, string>(),
  announcedNameOf: undefined as
    | ((key: string) => string | undefined)
    | undefined,
}));
vi.mock(
  '@codaco/fresco-ui/collection/components/Collection',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('@codaco/fresco-ui/collection/components/Collection')
      >();
    const { createElement, useCallback } = await import('react');
    const { entityPrimaryKeyProperty: idProperty } =
      await import('@codaco/shared-consts');
    function RecordingCollection(
      props: Parameters<typeof actual.Collection<NcNode>>[0],
    ) {
      const { textValueExtractor } = props;
      const recording = useCallback(
        (node: NcNode) => {
          const text = textValueExtractor(node);
          recorded.typeahead.set(node[idProperty], text);
          return text;
        },
        [textValueExtractor],
      );
      return createElement(actual.Collection<NcNode>, {
        ...props,
        textValueExtractor: recording,
      });
    }
    return { ...actual, Collection: RecordingCollection };
  },
);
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
        recorded.announcedNameOf = options.getItemAnnouncedName;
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

const panelConfig: PanelType = {
  id: testId('panel-1'),
  title: { en: 'People from the data file' },
  dataSource: 'asset-1',
  columnMapping: [
    { column: 'Note', variable: asEntityAttributeReference(NOTE_VARIABLE) },
  ],
};

describe('NodePanel with rows of a data file', () => {
  it('types ahead and announces each row by the Node number it shows', async () => {
    const store = createEncryptionStore([], undefined, variables);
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
                    <NodePanel
                      panelConfig={panelConfig}
                      disableDragging={false}
                      accepts={[]}
                      panelNumber={0}
                      minimize={false}
                      onDrop={vi.fn()}
                      onUpdate={vi.fn()}
                      id="panel-1"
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
      await screen.findByRole('option', { name: 'Node 3' }),
    ).toBeInTheDocument();
    expect(recorded.typeahead).toEqual(
      new Map([
        ['row-1', 'Node 1'],
        ['row-2', 'Node 2'],
        ['row-3', 'Node 3'],
      ]),
    );
    expect(recorded.announcedNameOf?.('row-2')).toBe('Node 2');
  });
});
