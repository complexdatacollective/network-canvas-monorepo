import { describe, expect, it, vi } from 'vitest';

import { createNestedDraftRegistry } from '../nestedDrafts.ts';

const leavePage = () => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

describe('createNestedDraftRegistry', () => {
  it('asks each open editor at the time of the question', () => {
    const registry = createNestedDraftRegistry();
    let typed = false;
    const close = registry.register(() => typed);
    expect(registry.hasOpen()).toBe(true);
    expect(registry.hasDirty()).toBe(false);
    typed = true;
    expect(registry.hasDirty()).toBe(true);
    close();
    expect(registry.hasOpen()).toBe(false);
    expect(registry.hasDirty()).toBe(false);
  });

  it('warns before the page closes only while a draft would be lost', () => {
    const registry = createNestedDraftRegistry();
    let typed = false;
    const close = registry.register(() => typed);
    expect(leavePage()).toBe(false);
    typed = true;
    expect(leavePage()).toBe(true);
    close();
    expect(leavePage()).toBe(false);
  });

  it('announces when an editor opens or closes', () => {
    const registry = createNestedDraftRegistry();
    const listener = vi.fn();
    const stop = registry.subscribe(listener);
    const close = registry.register(() => false);
    close();
    close();
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    registry.register(() => false);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('tells the listening editors to give up their drafts', () => {
    const registry = createNestedDraftRegistry();
    const discard = vi.fn();
    const stop = registry.onDiscardAll(discard);
    registry.discardAll();
    stop();
    registry.discardAll();
    expect(discard).toHaveBeenCalledTimes(1);
  });
});
