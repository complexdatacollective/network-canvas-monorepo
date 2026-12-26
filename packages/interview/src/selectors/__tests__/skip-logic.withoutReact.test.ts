import { describe, expect, it, vi } from 'vitest';

// `./stage-availability` is this module. A host reads it in code that runs
// without React: an Interviewer database module and Architect's preview start.
const noReact = vi.hoisted(() => () => {
  throw new Error('React was loaded');
});
vi.mock('react', noReact);
vi.mock('react-dom', noReact);
vi.mock('react-redux', noReact);

describe('./stage-availability', () => {
  it('loads without React', async () => {
    const { getLastAvailableAuthoredStageIndex, interviewDate } =
      await import('../skip-logic');
    expect(
      getLastAvailableAuthoredStageIndex(
        { stages: [{ id: 'first' }], codebook: {} },
        { ego: { _uid: 'ego', attributes: {} }, nodes: [], edges: [] },
        interviewDate(),
        {},
      ),
    ).toBe(0);
  });
});
