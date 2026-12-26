import { describe, expect, it } from 'vitest';

import {
  OWN_MODEL,
  type OwnModelSettings,
} from '@codaco/protocol-builder-core/review/ownModel';
import { STUDY_CONTEXT } from '@codaco/protocol-builder-core/testing/reviewFixtures';

import {
  currentReviewTarget,
  reviewProgressFraction,
  reviewProviderChoices,
  reviewStartBlock,
  serviceProviderFor,
} from '../reviewRun.ts';

const NOW = Date.parse('2026-11-12T12:00:00.000Z');
const LATER = '2026-11-13T00:00:00.000Z';
const MUCH_LATER = '2026-12-01T00:00:00.000Z';

const SETTINGS: OwnModelSettings = {
  address: 'http://localhost:11434/v1',
  model: 'llama',
  apiKey: 'sk-own',
};

const idle = { status: 'idle' } as const;
const providers = ['anthropic', 'openai'] as const;
const refused = (
  provider: 'anthropic' | 'openai',
  code: 'daily_limit' | 'monthly_limit' | 'too_large',
  retryAt: string | null,
) => ({ status: 'failed', code, retryAt, provider }) as const;

describe('the progress of a review', () => {
  it('only ever increases, and stays short of the end', () => {
    // A review as it goes: the thinking grows, then the answer.
    const steps: [received: number, thinking: number][] = [
      [0, 0],
      [0, 200],
      [0, 2500],
      [0, 1_000_000],
      [1, 1_000_000],
      [500, 1_000_000],
      [5000, 1_000_000],
      [1_000_000, 1_000_000],
    ];
    let previous = 0;
    for (const [received, thinking] of steps) {
      const fraction = reviewProgressFraction(received, thinking);
      expect(fraction).toBeGreaterThan(previous);
      expect(fraction).toBeLessThanOrEqual(0.95);
      previous = fraction;
    }
    expect(reviewProgressFraction(0, 0)).toBeCloseTo(0.05);
  });

  it('moves during the thinking, and never as far as any of the answer takes it', () => {
    expect(reviewProgressFraction(0, 1_000_000)).toBeLessThan(
      reviewProgressFraction(1, 0),
    );
    expect(reviewProgressFraction(0, 2500)).toBeGreaterThan(
      reviewProgressFraction(0, 0) + 0.2,
    );
  });
});

describe('the providers of a service', () => {
  it('all have budget until the service says otherwise', () => {
    expect(
      reviewProviderChoices({ providers, spent: {}, run: idle }, NOW),
    ).toEqual([
      { provider: 'anthropic', available: true, retryAt: null },
      { provider: 'openai', available: true, retryAt: null },
    ]);
  });

  it('are held, once spent, until the time that the service gave', () => {
    const state = {
      providers,
      spent: { openai: { retryAt: LATER } },
      run: idle,
    };
    expect(reviewProviderChoices(state, NOW)).toEqual([
      { provider: 'anthropic', available: true, retryAt: null },
      { provider: 'openai', available: false, retryAt: Date.parse(LATER) },
    ]);
    expect(
      reviewProviderChoices(state, Date.parse(LATER) - 1)[1],
    ).toMatchObject({ available: false });
    expect(reviewProviderChoices(state, Date.parse(LATER))[1]).toEqual({
      provider: 'openai',
      available: true,
      retryAt: null,
    });
  });

  it('are held with no time until the service is asked again', () => {
    expect(
      reviewProviderChoices(
        { providers, spent: { anthropic: { retryAt: null } }, run: idle },
        Date.parse(MUCH_LATER),
      )[0],
    ).toEqual({ provider: 'anthropic', available: false, retryAt: null });
  });

  it.each(['daily_limit', 'monthly_limit'] as const)(
    'are held after refusing a review (%s), though the service has not said that they are spent',
    (code) => {
      const state = {
        providers,
        spent: {},
        run: refused('openai', code, LATER),
      };
      expect(reviewProviderChoices(state, NOW)).toEqual([
        { provider: 'anthropic', available: true, retryAt: null },
        { provider: 'openai', available: false, retryAt: Date.parse(LATER) },
      ]);
      expect(reviewProviderChoices(state, Date.parse(LATER))[1]).toMatchObject({
        available: true,
      });
      expect(
        reviewProviderChoices(
          { providers, spent: {}, run: refused('openai', code, null) },
          Date.parse(MUCH_LATER),
        )[1],
      ).toEqual({ provider: 'openai', available: false, retryAt: null });
    },
  );

  it('are not held for a failure that is not about their budget', () => {
    expect(
      reviewProviderChoices(
        { providers, spent: {}, run: refused('openai', 'too_large', LATER) },
        NOW,
      )[1],
    ).toMatchObject({ available: true });
  });

  it('are held until the later of two times that were given', () => {
    expect(
      reviewProviderChoices(
        {
          providers,
          spent: { openai: { retryAt: LATER } },
          run: refused('openai', 'monthly_limit', MUCH_LATER),
        },
        NOW,
      )[1],
    ).toEqual({
      provider: 'openai',
      available: false,
      retryAt: Date.parse(MUCH_LATER),
    });
  });

  it('give way to the first with budget while the chosen one has none', () => {
    const choices = (anthropic: boolean, openai: boolean) => [
      { provider: 'anthropic' as const, available: anthropic, retryAt: null },
      { provider: 'openai' as const, available: openai, retryAt: null },
    ];
    expect(serviceProviderFor('openai', choices(true, true))).toBe('openai');
    expect(serviceProviderFor('openai', choices(true, false))).toBe(
      'anthropic',
    );
    expect(serviceProviderFor('anthropic', choices(false, true))).toBe(
      'openai',
    );
    expect(serviceProviderFor('openai', choices(false, false))).toBe('openai');
  });
});

const ready = {
  providers,
  spent: {},
  run: idle,
  enabled: true,
  studyContext: STUDY_CONTEXT,
  writer: 'anthropic',
  ownModel: null,
  quota: null,
} as const;

describe('where a review is sent', () => {
  it('is the researcher’s own model only while it is the choice and its settings are kept', () => {
    expect(currentReviewTarget(ready, NOW)).toEqual({ provider: 'anthropic' });
    // Chosen with nothing kept: the service writes the review.
    expect(currentReviewTarget({ ...ready, writer: OWN_MODEL }, NOW)).toEqual({
      provider: 'anthropic',
    });
    expect(
      currentReviewTarget(
        { ...ready, writer: OWN_MODEL, ownModel: SETTINGS },
        NOW,
      ),
    ).toEqual({ provider: OWN_MODEL, settings: SETTINGS });
    // Kept, but another model chosen.
    expect(
      currentReviewTarget(
        { ...ready, writer: 'openai', ownModel: SETTINGS },
        NOW,
      ),
    ).toEqual({ provider: 'openai' });
  });

  it('is always the researcher’s own model when the host has no service', () => {
    expect(currentReviewTarget({ ...ready, providers: [] }, NOW)).toEqual({
      provider: OWN_MODEL,
      settings: null,
    });
  });
});

describe('what stops a review', () => {
  const spentQuota = { limit: 5, remaining: 0, resetsAt: LATER };

  it('is nothing for a protocol that has its study details', () => {
    expect(reviewStartBlock(ready, NOW)).toBeNull();
  });

  it('is the hourly limit until it resets', () => {
    const state = { ...ready, quota: spentQuota };
    expect(reviewStartBlock(state, NOW)).toEqual({
      code: 'hourly_limit',
      resetsAt: LATER,
    });
    expect(reviewStartBlock(state, Date.parse(LATER))).toBeNull();
  });

  it('names a limit ahead of study details that are still to give', () => {
    const state = { ...ready, studyContext: undefined, quota: spentQuota };
    expect(reviewStartBlock(state, NOW)).toMatchObject({
      code: 'hourly_limit',
    });
    expect(reviewStartBlock(state, Date.parse(LATER))).toEqual({
      code: 'missing_study_context',
    });
  });

  it('is every budget being spent, or a review that is running', () => {
    expect(
      reviewStartBlock(
        {
          ...ready,
          spent: { anthropic: { retryAt: LATER }, openai: { retryAt: null } },
        },
        NOW,
      ),
    ).toEqual({ code: 'budget_spent' });
    expect(
      reviewStartBlock(
        {
          ...ready,
          run: {
            status: 'running',
            startedAt: NOW,
            received: 0,
            thinking: 0,
            provider: 'anthropic',
          },
        },
        NOW,
      ),
    ).toEqual({ code: 'running' });
  });

  it('is never a limit of the service for the researcher’s own model, which must be described first', () => {
    const own = { ...ready, providers: [], quota: spentQuota };
    expect(reviewStartBlock(own, NOW)).toEqual({ code: 'missing_own_model' });
    expect(reviewStartBlock({ ...own, ownModel: SETTINGS }, NOW)).toBeNull();
  });
});
