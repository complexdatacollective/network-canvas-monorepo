import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  type Stage,
} from '@codaco/protocol-validation';

import { testId } from '../../../__tests__/testId.ts';
import { protocolWrites } from '../stageWrites.ts';

const sociogram: Extract<Stage, { type: 'Sociogram' }> = {
  id: testId('stageWrites/stage-soc'),
  label: { 'en-US': 'Sociogram' },
  type: 'Sociogram',
  subject: { entity: 'node', types: ['person', 'place'] },
  layout: 'layout-map',
  background: { concentricCircles: 3 },
  prompts: [
    {
      id: testId('stageWrites/prompt-highlight'),
      text: { 'en-US': 'Who and where matters most?' },
      highlight: [
        {
          id: testId('stageWrites/highlight-person'),
          type: 'person',
          variable: asEntityAttributeReference('close'),
        },
        {
          id: testId('stageWrites/highlight-place'),
          type: 'place',
          variable: asEntityAttributeReference('favourite'),
        },
      ],
    },
  ],
};

describe('protocolWrites', () => {
  it('records each highlight variable of a Sociogram showing two node types under its own type', () => {
    const writes = protocolWrites([sociogram]);

    expect(writes?.node.get('person')).toEqual(new Set(['close']));
    expect(writes?.node.get('place')).toEqual(new Set(['favourite']));
  });
});
