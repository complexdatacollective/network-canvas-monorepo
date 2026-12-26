import { describe, expect, it } from 'vitest';

import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';

import { InMemoryProtocolStore } from '../protocolStore.ts';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const MAP = testVariableId('map');
const SPOT = testVariableId('spot');

const nodeType = (
  name: string,
  rosterLayoutNames?: Record<string, string>,
) => ({
  name,
  color: 'node-color-seq-1',
  shape: { default: 'circle' },
  ...(rosterLayoutNames === undefined ? {} : { rosterLayoutNames }),
});

const person = sectionId({ kind: 'codebookNode', typeId: PERSON });
const place = sectionId({ kind: 'codebookNode', typeId: PLACE });

describe('deleting a layout from the in-memory host', () => {
  it('removes the roster names that node types give the layout', () => {
    const store = new InMemoryProtocolStore(
      {
        [person]: nodeType('Person', { Position: MAP }),
        [place]: nodeType('Place', { Position: MAP, Spot: SPOT }),
        [sectionId({ kind: 'codebookLayout', layoutId: MAP })]: {
          name: 'map',
        },
        [sectionId({ kind: 'codebookLayout', layoutId: SPOT })]: {
          name: 'spot',
        },
        [sectionId({ kind: 'settings' })]: {},
        [sectionId({ kind: 'stageOrder' })]: { stages: [] },
      },
      () => crypto.randomUUID(),
    );

    const outcome = store.deleteLayout(MAP, {
      sessionId: 'session',
      userId: 'user',
      displayName: 'Researcher',
    });

    expect(outcome.status).toBe('applied');
    expect(store.read(person).document).toEqual(nodeType('Person'));
    expect(store.read(place).document).toEqual(
      nodeType('Place', { Spot: SPOT }),
    );
  });
});
