import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useRef } from 'react';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { InterviewToastProvider } from '../InterviewToast';
import { NavigationHint } from '../NavigationHint';
import type { NavigationHintStore } from '../navigationHints';
import { useCurrentNavigationHint } from '../useNavigationHints';

const MESSAGE = 'Name at least one person before you continue.';

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub);
  globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
});

afterAll(() => {
  vi.unstubAllGlobals();
  globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
});

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function Toolbar({
  onStore,
}: {
  onStore: (store: NavigationHintStore) => void;
}) {
  const backRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const { store } = useCurrentNavigationHint();
  onStore(store);
  return (
    <div ref={toolbarRef}>
      <button ref={backRef} type="button">
        Back
      </button>
      <button ref={nextRef} type="button">
        Next
      </button>
      <NavigationHint
        anchors={{ backward: backRef, forward: nextRef }}
        clearOf={toolbarRef}
      />
    </div>
  );
}

function renderHint() {
  let store: NavigationHintStore | undefined;
  render(
    <InterviewToastProvider>
      <Toolbar
        onStore={(value) => {
          store = value;
        }}
      />
    </InterviewToastProvider>,
  );
  act(() => {
    store!.show({
      description: MESSAGE,
      variant: 'destructive',
      target: 'forward',
      timeout: 1000,
      // A click action gives the hint a second button for focus to move to.
      onClick: () => undefined,
      testId: 'hint-action',
    });
  });
  return store!;
}

describe('NavigationHint', () => {
  it('is named by its message, which is not also its description', () => {
    renderHint();
    const hint = screen.getByRole('dialog', { name: MESSAGE });
    expect(hint).not.toHaveAccessibleDescription();
    expect(hint).toHaveAttribute('data-interview-notice');
  });

  it('keeps its timeout stopped until both the pointer and focus have left it', () => {
    const store = renderHint();
    const hint = screen.getByRole('dialog', { name: MESSAGE });
    const action = within(hint).getByTestId('hint-action');
    const close = within(hint).getByRole('button', { name: 'Close' });

    fireEvent.pointerEnter(hint);
    act(() => close.focus());
    // The pointer leaves while focus stays on the hint.
    fireEvent.pointerLeave(hint);
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(store.getCurrent()).not.toBeNull();

    // Focus that moves between the hint's own buttons stays on it.
    const resume = vi.spyOn(store, 'resume');
    act(() => action.focus());
    expect(resume).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(store.getCurrent()).not.toBeNull();

    // Focus leaves too, and the timeout finishes.
    act(() => screen.getByRole('button', { name: 'Back' }).focus());
    expect(resume).toHaveBeenCalledWith('focus');
    act(() => {
      vi.advanceTimersByTime(999);
    });
    expect(store.getCurrent()).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(store.getCurrent()).toBeNull();
  });
});
