import { describe, expect, it } from 'vitest';

import { getEffectiveMinPercent, stopsOf } from '../useResizablePanel';

describe('getEffectiveMinPercent', () => {
  it('returns the percentage min when no pixel floor is set', () => {
    expect(getEffectiveMinPercent(10, 90, undefined, 800)).toBe(10);
  });

  it('returns the percentage min when the container is unmeasured', () => {
    expect(getEffectiveMinPercent(10, 90, 400, 0)).toBe(10);
  });

  it('converts the pixel floor to a percentage of the container', () => {
    // 400px of a 500px container = 80%, which exceeds the 10% floor.
    expect(getEffectiveMinPercent(10, 90, 400, 500)).toBe(80);
  });

  it('keeps the percentage min when it is larger than the pixel floor', () => {
    // 400px of a 2000px container = 20%, but min% is 25.
    expect(getEffectiveMinPercent(25, 90, 400, 2000)).toBe(25);
  });

  it('never exceeds max even when the pixel floor is larger than the container', () => {
    expect(getEffectiveMinPercent(10, 90, 1200, 800)).toBe(90);
  });
});

describe('stopsOf', () => {
  const steps = { size: (step: number) => `${step * 100}px`, default: 3 };
  const pixels = (length: string) => Number.parseFloat(length);

  it('stops at every step below the largest size, and at the largest size', () => {
    expect(stopsOf(steps, 50, 800, pixels)).toEqual([
      { value: 12.5, step: 1 },
      { value: 25, step: 2 },
      { value: 37.5, step: 3 },
      { value: 50, step: 'max' },
    ]);
  });

  it('starts at the smallest step', () => {
    expect(stopsOf({ ...steps, min: 3 }, 50, 800, pixels)).toEqual([
      { value: 37.5, step: 3 },
      { value: 50, step: 'max' },
    ]);
  });

  it('has only the largest size where no step fits', () => {
    expect(stopsOf(steps, 50, 100, pixels)).toEqual([
      { value: 50, step: 'max' },
    ]);
  });

  it('ends where nothing can be measured', () => {
    expect(stopsOf(steps, 50, 800, () => 0)).toEqual([
      { value: 50, step: 'max' },
    ]);
  });
});
