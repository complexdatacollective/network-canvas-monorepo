import { act, renderHook, waitFor } from '@testing-library/react';
import { MotionGlobalConfig } from 'motion/react';
import type { PropsWithChildren } from 'react';
import { describe, expect, test } from 'vitest';

import { AnimationProvider } from '@codaco/fresco-ui/AnimationProvider';
import type { ReducedMotionSetting } from '@codaco/fresco-ui/reducedMotion';
import { withAnimationsEnabled } from '@codaco/vitest-config/modern/with-animations-enabled';

import { usePanZoom } from '../usePanZoom';

/** The pan and zoom of an empty viewport, under the given reduced-motion
 * setting. */
const renderPanZoom = (reducedMotion: ReducedMotionSetting) => {
  const viewport = document.createElement('div');
  const content = document.createElement('div');
  viewport.append(content);
  const wrapper = ({ children }: PropsWithChildren) => (
    <AnimationProvider reducedMotion={reducedMotion}>
      {children}
    </AnimationProvider>
  );
  return renderHook(
    () =>
      usePanZoom({
        viewportRef: { current: viewport },
        contentRef: { current: content },
      }),
    { wrapper },
  );
};

// Each zoom is read as soon as the call returns. A view that jumps must be
// where it is going by then: a jump put off to a later frame would undo a
// drag or zoom made in the meantime.
describe('usePanZoom, moving the view', () => {
  test('jumps in the same call while animations are turned off', () => {
    expect(MotionGlobalConfig.skipAnimations).toBe(true);
    const { result } = renderPanZoom('never');

    act(() => result.current.zoomBy(1));

    expect(result.current.scale.get()).toBe(2);
  });

  test('jumps in the same call while motion is reduced', async () => {
    await withAnimationsEnabled(() => {
      const { result } = renderPanZoom('always');

      act(() => result.current.zoomBy(1));

      expect(result.current.scale.get()).toBe(2);
    });
  });

  test('animates while motion is allowed', async () => {
    await withAnimationsEnabled(async () => {
      const { result } = renderPanZoom('never');

      act(() => result.current.zoomBy(1));

      expect(result.current.scale.get()).toBe(1);
      expect(result.current.headed().scale).toBe(2);
      const seen = new Set<number>();
      const unsubscribe = result.current.scale.on('change', (value) =>
        seen.add(value),
      );
      await waitFor(() => expect(result.current.scale.get()).toBeCloseTo(2, 2));
      unsubscribe();
      // On its way, the zoom passed through values between the two.
      expect([...seen].some((value) => value > 1.05 && value < 1.95)).toBe(
        true,
      );
    });
  });
});
