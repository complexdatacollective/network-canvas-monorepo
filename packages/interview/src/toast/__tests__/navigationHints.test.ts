import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createNavigationHintStore } from '../navigationHints';

const content = { description: 'Name someone.', variant: 'info' } as const;

describe('createNavigationHintStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('calls onClose when the participant closes a hint, but not when it is closed by its caller', () => {
    const store = createNavigationHintStore();
    const dismissed = { onClose: vi.fn(), onRemove: vi.fn() };
    const closed = { onClose: vi.fn(), onRemove: vi.fn() };

    const first = store.show({ ...content, target: 'forward', ...dismissed });
    store.dismiss(first);
    expect(dismissed.onClose).toHaveBeenCalledOnce();
    expect(dismissed.onRemove).toHaveBeenCalledOnce();
    expect(store.getCurrent()).toBeNull();

    const second = store.show({ ...content, target: 'forward', ...closed });
    store.close(second);
    expect(closed.onClose).not.toHaveBeenCalled();
    expect(closed.onRemove).toHaveBeenCalledOnce();
    expect(store.getCurrent()).toBeNull();
  });

  it('closes a hint after its timeout, and keeps one with a timeout of 0', () => {
    const store = createNavigationHintStore();
    const onClose = vi.fn();
    store.show({ ...content, target: 'forward', timeout: 1000, onClose });
    vi.advanceTimersByTime(999);
    expect(store.getCurrent()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(store.getCurrent()).toBeNull();
    expect(onClose).toHaveBeenCalledOnce();

    store.show({ ...content, target: 'forward', timeout: 0 });
    vi.advanceTimersByTime(60_000);
    expect(store.getCurrent()).not.toBeNull();
  });

  it('replaces the hint on screen, removing the old one without onClose', () => {
    const store = createNavigationHintStore();
    const old = { onClose: vi.fn(), onRemove: vi.fn() };
    store.show({ ...content, target: 'backward', ...old });
    const id = store.show({ ...content, target: 'forward' });
    expect(store.getCurrent()?.id).toBe(id);
    expect(store.getCurrent()?.target).toBe('forward');
    expect(old.onRemove).toHaveBeenCalledOnce();
    expect(old.onClose).not.toHaveBeenCalled();
  });

  it('updates a hint in place when shown again with its id', () => {
    const store = createNavigationHintStore();
    const onRemove = vi.fn();
    store.show({ ...content, id: 'limit', target: 'forward', onRemove });
    store.show({
      ...content,
      id: 'limit',
      target: 'forward',
      description: 'Updated.',
    });
    expect(onRemove).not.toHaveBeenCalled();
    expect(store.getCurrent()?.description).toBe('Updated.');
  });

  it('stops the timeout while paused and finishes it after resuming', () => {
    const store = createNavigationHintStore();
    store.show({ ...content, target: 'forward', timeout: 1000 });
    vi.advanceTimersByTime(600);
    store.pause('pointer');
    vi.advanceTimersByTime(10_000);
    expect(store.getCurrent()).not.toBeNull();
    store.resume('pointer');
    vi.advanceTimersByTime(399);
    expect(store.getCurrent()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(store.getCurrent()).toBeNull();
  });

  it('starts the timeout of a hint shown while the one before it was paused', () => {
    const store = createNavigationHintStore();
    store.show({ ...content, target: 'forward', timeout: 1000 });
    // The pointer is on the hint when another replaces it; the new hint is
    // drawn afresh and never receives the pointer's leaving.
    store.pause('pointer');
    store.show({ ...content, target: 'forward', timeout: 1000 });
    vi.advanceTimersByTime(1000);
    expect(store.getCurrent()).toBeNull();
  });

  it('keeps the timeout stopped until both the pointer and focus have left the hint', () => {
    const store = createNavigationHintStore();
    store.show({ ...content, target: 'forward', timeout: 1000 });
    store.pause('pointer');
    store.pause('focus');
    // The pointer leaves while focus stays on the hint.
    store.resume('pointer');
    vi.advanceTimersByTime(10_000);
    expect(store.getCurrent()).not.toBeNull();
    // The pointer comes back, and focus leaves.
    store.pause('pointer');
    store.resume('focus');
    vi.advanceTimersByTime(10_000);
    expect(store.getCurrent()).not.toBeNull();
    store.resume('pointer');
    vi.advanceTimersByTime(999);
    expect(store.getCurrent()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(store.getCurrent()).toBeNull();
  });

  it('keeps a hint updated in place paused while the pointer is on it', () => {
    const store = createNavigationHintStore();
    store.show({ ...content, id: 'limit', target: 'forward', timeout: 1000 });
    store.pause('pointer');
    // The popup keeps its place, so the pointer gets no new entering.
    store.show({
      ...content,
      id: 'limit',
      target: 'forward',
      timeout: 1000,
      description: 'Updated.',
    });
    vi.advanceTimersByTime(10_000);
    expect(store.getCurrent()?.description).toBe('Updated.');
    store.resume('pointer');
    vi.advanceTimersByTime(1000);
    expect(store.getCurrent()).toBeNull();
  });

  it('notifies subscribers when the hint changes', () => {
    const store = createNavigationHintStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    const id = store.show({ ...content, target: 'forward' });
    store.close(id);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    store.show({ ...content, target: 'forward' });
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
