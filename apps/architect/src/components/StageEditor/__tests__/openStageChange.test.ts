import { afterEach, describe, expect, it, vi } from 'vitest';

import type { CurrentProtocol } from '@codaco/protocol-validation';
import {
  makeProtocol,
  WELCOME_STAGE_ID,
  NAMES_STAGE_ID,
} from '~/protocolReview/__tests__/fixtures';

import { carryIntoOpenStage, registerOpenStage } from '../openStageChange';

describe('carryIntoOpenStage', () => {
  let unregister: (() => void) | undefined;

  afterEach(() => {
    unregister?.();
    unregister = undefined;
  });

  const retitled = (protocol: CurrentProtocol, stageId: string) => ({
    ...protocol,
    stages: protocol.stages.map((stage) =>
      stage.id === stageId ? { ...stage, label: 'Changed' } : stage,
    ),
  });

  it('hands the open stage the change to it, and nothing for a change elsewhere', () => {
    const carry = vi.fn();
    unregister = registerOpenStage(WELCOME_STAGE_ID, carry);
    const protocol = makeProtocol();
    carryIntoOpenStage(protocol, retitled(protocol, NAMES_STAGE_ID));
    expect(carry).not.toHaveBeenCalled();
    carryIntoOpenStage(protocol, retitled(protocol, WELCOME_STAGE_ID));
    expect(carry).toHaveBeenCalledTimes(1);
    const rewrite = carry.mock.calls[0]?.[0] as (
      fields: Record<string, unknown>,
    ) => Record<string, unknown>;
    expect(rewrite({ label: 'Welcome', mine: 1 })).toEqual({
      label: 'Changed',
      mine: 1,
    });
  });

  it('carries nothing with no editor open, or for a stage the change removed', () => {
    const protocol = makeProtocol();
    expect(() =>
      carryIntoOpenStage(protocol, retitled(protocol, WELCOME_STAGE_ID)),
    ).not.toThrow();
    const carry = vi.fn();
    unregister = registerOpenStage(WELCOME_STAGE_ID, carry);
    carryIntoOpenStage(protocol, {
      ...protocol,
      stages: protocol.stages.filter((stage) => stage.id !== WELCOME_STAGE_ID),
    });
    expect(carry).not.toHaveBeenCalled();
    unregister();
    carryIntoOpenStage(protocol, retitled(protocol, WELCOME_STAGE_ID));
    expect(carry).not.toHaveBeenCalled();
  });
});
