import { describe, expect, it } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import {
  fixtureProtocol,
  fixtureStageId,
  fixtureTypeId,
} from '@codaco/protocol-builder/testing/protocolFixture';

import { describeCondition } from '../describeCondition';

describe('the description of a condition', () => {
  it('names each function that its rules compare', () => {
    const protocol = fixtureProtocol();
    const stageId = fixtureStageId('sociogram-1');
    const stage = protocol.stages.find(({ id }) => id === stageId);
    if (stage === undefined) throw new Error('There is no stage');
    const types = ['person', 'family member'] as const;
    stage.functions = Object.fromEntries(
      types.map((type) => [
        testId(type),
        { function: 'numberOfNodes', nodeType: fixtureTypeId('node', type) },
      ]),
    );
    const text = describeCondition(
      {
        join: 'AND',
        rules: types.map((type) => ({
          id: testId(`rule ${type}`),
          type: 'function',
          options: {
            function: testId(type),
            operator: 'GREATER_THAN',
            value: 2,
          },
        })),
      },
      stageId,
      protocol,
      createAppIntl({ locale: 'en' }),
    );
    expect(text).toMatch(
      /person.* is greater than 2 and .*family member.* is greater than 2/u,
    );
  });
});
