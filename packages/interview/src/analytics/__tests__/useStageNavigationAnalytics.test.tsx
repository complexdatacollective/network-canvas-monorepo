import { configureStore } from '@reduxjs/toolkit';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { afterEach, describe, expect, it, vi } from 'vitest';

import protocol from '../../store/modules/protocol';
import session from '../../store/modules/session';
import ui from '../../store/modules/ui';
import { AnalyticsContext } from '../AnalyticsContext';
import type { AnalyticsStageType } from '../events';
import { NULL_TRACKER, type Tracker } from '../tracker';
import { useStageNavigationAnalytics } from '../useStageNavigationAnalytics';

function makeWrapper(tracker: Tracker, stages: Array<{ type: string }>) {
  const store = configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      protocol: {
        id: 'p',
        hash: 'h',
        schemaVersion: 9,
        codebook: {},
        stages,
      } as never,
    },
    middleware: (g) => g({ serializableCheck: false }),
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <Provider store={store}>
        <AnalyticsContext.Provider value={tracker}>
          {children}
        </AnalyticsContext.Provider>
      </Provider>
    );
  };
}

describe('useStageNavigationAnalytics', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('emits interview_started + stage_entered on first mount', () => {
    const tracker = { track: vi.fn(), captureException: vi.fn() };
    const wrapper = makeWrapper(tracker, [
      { type: 'Information' },
      { type: 'NameGenerator' },
    ]);
    renderHook(
      () =>
        useStageNavigationAnalytics({
          stage_index: 0,
          stage_type: 'Information',
        }),
      { wrapper },
    );

    expect(tracker.track).toHaveBeenCalledWith('interview_started');
    expect(tracker.track).toHaveBeenCalledWith(
      'stage_entered',
      expect.objectContaining({
        stage_type: 'Information',
        stage_index: 0,
        direction: 'initial',
      }),
    );
  });

  it('emits stage_exited with duration_ms on rerender to a new step', async () => {
    const tracker = { track: vi.fn(), captureException: vi.fn() };
    const stages = [{ type: 'Information' }, { type: 'NameGenerator' }];
    const wrapper = makeWrapper(tracker, stages);
    const { rerender } = renderHook(
      (props: { stage_index: number; stage_type?: AnalyticsStageType }) =>
        useStageNavigationAnalytics(props),
      {
        wrapper,
        initialProps: { stage_index: 0, stage_type: 'Information' },
      },
    );
    await new Promise((r) => setTimeout(r, 10));
    tracker.track.mockClear();
    rerender({ stage_index: 1, stage_type: 'NameGenerator' });

    const exitCall = tracker.track.mock.calls.find(
      ([n]) => n === 'stage_exited',
    );
    expect(exitCall?.[1]).toMatchObject({
      stage_type: 'Information',
      stage_index: 0,
      exit_direction: 'forward',
    });
    expect(typeof exitCall?.[1].duration_ms).toBe('number');
  });

  it('does not report the interview finished on reaching the finish stage', () => {
    const tracker = { track: vi.fn(), captureException: vi.fn() };
    const wrapper = makeWrapper(tracker, [
      { type: 'Information' },
      { type: 'FinishSession' },
    ]);
    renderHook(
      () =>
        useStageNavigationAnalytics({
          stage_index: 1,
          stage_type: 'FinishSession',
        }),
      { wrapper },
    );
    expect(tracker.track).not.toHaveBeenCalledWith(
      'interview_finished',
      expect.anything(),
    );
  });

  it('starts recording only once a tracker arrives, so the start is not lost', () => {
    const tracker = { track: vi.fn(), captureException: vi.fn() };
    const stages = [{ type: 'Information' }, { type: 'NameGenerator' }];
    let current: Tracker = NULL_TRACKER;
    const store = configureStore({
      reducer: { session, protocol, ui },
      preloadedState: {
        protocol: {
          id: 'p',
          hash: 'h',
          schemaVersion: 8,
          codebook: {},
          stages,
        } as never,
      },
      middleware: (g) => g({ serializableCheck: false }),
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <Provider store={store}>
        <AnalyticsContext.Provider value={current}>
          {children}
        </AnalyticsContext.Provider>
      </Provider>
    );
    const { rerender } = renderHook(
      () =>
        useStageNavigationAnalytics({
          stage_index: 0,
          stage_type: 'Information',
        }),
      { wrapper },
    );

    current = tracker;
    rerender();

    expect(tracker.track.mock.calls.map(([name]) => name)).toEqual([
      'interview_started',
      'stage_entered',
    ]);
  });

  it('does not record a step that the participant is passed over on arrival', () => {
    const tracker = { track: vi.fn(), captureException: vi.fn() };
    const wrapper = makeWrapper(tracker, [
      { type: 'Information' },
      { type: 'AlterForm' },
    ]);
    const { rerender } = renderHook(
      (props: {
        stage_index: number;
        stage_type?: AnalyticsStageType;
        enabled: boolean;
      }) => useStageNavigationAnalytics(props),
      {
        wrapper,
        initialProps: {
          stage_index: 1,
          stage_type: 'AlterForm',
          enabled: false,
        },
      },
    );

    expect(tracker.track).toHaveBeenCalledWith('interview_started');
    expect(tracker.track).not.toHaveBeenCalledWith(
      'stage_entered',
      expect.anything(),
    );

    tracker.track.mockClear();
    rerender({
      stage_index: 0,
      stage_type: 'Information',
      enabled: true,
    });

    expect(tracker.track).toHaveBeenCalledWith(
      'stage_entered',
      expect.objectContaining({
        stage_type: 'Information',
        stage_index: 0,
        direction: 'initial',
      }),
    );
    expect(tracker.track).not.toHaveBeenCalledWith(
      'stage_exited',
      expect.anything(),
    );
  });

  it('does not enter a stage again that the participant never left', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = new Date('2026-01-01T00:00:00.000Z').getTime();
    vi.setSystemTime(start);
    const tracker = { track: vi.fn(), captureException: vi.fn() };
    const wrapper = makeWrapper(tracker, [
      { type: 'Information' },
      { type: 'NameGenerator' },
    ]);
    const first: { stage_index: number; stage_type: AnalyticsStageType } = {
      stage_index: 0,
      stage_type: 'Information',
    };
    const { rerender } = renderHook(
      (props: {
        stage_index: number;
        stage_type?: AnalyticsStageType;
        enabled: boolean;
      }) => useStageNavigationAnalytics(props),
      { wrapper, initialProps: { ...first, enabled: true } },
    );

    vi.setSystemTime(start + 5000);
    rerender({ ...first, enabled: false });
    rerender({ ...first, enabled: true });

    expect(tracker.track.mock.calls.map(([name]) => name)).toEqual([
      'interview_started',
      'stage_entered',
    ]);

    vi.setSystemTime(start + 8000);
    rerender({ stage_index: 1, stage_type: 'NameGenerator', enabled: true });

    expect(tracker.track).toHaveBeenCalledWith(
      'stage_exited',
      expect.objectContaining({ stage_index: 0, duration_ms: 8000 }),
    );
  });
});
