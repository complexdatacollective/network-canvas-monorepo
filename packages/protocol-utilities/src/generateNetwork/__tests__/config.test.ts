import { afterEach, describe, expect, it, vi } from 'vitest';

import type { GenerationConfig } from '../config.ts';
import { resolveGenerationConfig } from '../config.ts';

describe('resolveGenerationConfig', () => {
  // `GenerationConfig` is exported from the package entry, so a required field
  // on it breaks any consumer that annotates a whole config. This annotation is
  // the guard: make `today` required again and this file stops compiling, which
  // is the signal that the change needs a major release rather than a minor.
  it('accepts a complete config annotated without a date', () => {
    const config: GenerationConfig = {
      rosterDrawRatio: 0.7,
      nodeCount: { min: 1, max: 8 },
      dropOutFactor: 0.15,
      sociogramEdgeProbability: { min: 0.3, max: 0.5 },
      sociogramLayoutRange: { min: 0.1, max: 0.9 },
      censusEdgeProbability: { min: 0.4, max: 0.6 },
      networkComposerEdgeProbability: { min: 0.05, max: 0.1 },
      inProgressClearRatio: 0.5,
    };

    expect(resolveGenerationConfig(config).today).toMatch(
      /^\d{4}-\d{2}-\d{2}$/,
    );
  });

  it('pins the run to a supplied date', () => {
    expect(resolveGenerationConfig({ today: '2001-09-11' }).today).toBe(
      '2001-09-11',
    );
  });

  it('reads the clock when no date is supplied', () => {
    const config = resolveGenerationConfig();

    expect(config.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(config.sociogramEdgeProbability).toEqual({ min: 0.08, max: 0.15 });
  });

  it('resolves a date rather than keeping an explicit undefined', () => {
    expect(resolveGenerationConfig({ today: undefined }).today).toMatch(
      /^\d{4}-\d{2}-\d{2}$/,
    );
  });

  describe('where the date of the device is not the UTC date', () => {
    afterEach(() => {
      vi.useRealTimers();
      vi.unstubAllEnvs();
    });

    it('takes the date that rules read from the device, and date bounds from UTC', () => {
      vi.stubEnv('TZ', 'America/Chicago');
      vi.useFakeTimers({ now: new Date('2026-12-25T02:00:00Z') });

      expect(resolveGenerationConfig()).toMatchObject({
        today: '2026-12-25',
        interviewDate: '2026-12-24',
      });
      // A supplied date is both, unless both are supplied.
      expect(resolveGenerationConfig({ today: '2001-09-11' })).toMatchObject({
        today: '2001-09-11',
        interviewDate: '2001-09-11',
      });
      expect(
        resolveGenerationConfig({
          today: '2001-09-11',
          interviewDate: '2001-09-10',
        }),
      ).toMatchObject({ today: '2001-09-11', interviewDate: '2001-09-10' });
    });
  });

  it('reads every range written with its larger end first as the interval between its ends', () => {
    const config = resolveGenerationConfig({
      nodeCount: { min: 8, max: 2 },
      sociogramEdgeProbability: { min: 0.5, max: 0.1 },
      sociogramLayoutRange: { min: 0.9, max: 0.2 },
      censusEdgeProbability: { min: 0.5, max: 0 },
      networkComposerEdgeProbability: { min: 0.3, max: 0.2 },
    });

    expect(config.nodeCount).toEqual({ min: 2, max: 8 });
    expect(config.sociogramEdgeProbability).toEqual({ min: 0.1, max: 0.5 });
    expect(config.sociogramLayoutRange).toEqual({ min: 0.2, max: 0.9 });
    expect(config.censusEdgeProbability).toEqual({ min: 0, max: 0.5 });
    expect(config.networkComposerEdgeProbability).toEqual({
      min: 0.2,
      max: 0.3,
    });
  });

  it('keeps a supplied tuning value alongside the resolved date', () => {
    const config = resolveGenerationConfig({ dropOutFactor: 0.9 });

    expect(config.dropOutFactor).toBe(0.9);
    expect(config.nodeCount).toEqual({ min: 1, max: 8 });
  });
});
