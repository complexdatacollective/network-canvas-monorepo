'use client';

import type { Decorator } from '@storybook/react-vite';
import { MotionGlobalConfig } from 'motion/react';
import { type ReactNode, useState } from 'react';

import { AnimationProvider } from '../AnimationProvider';
import {
  ReducedMotionContext,
  type ReducedMotionSetting,
} from '../reducedMotion';

function Animated({
  reducedMotion,
  children,
}: Readonly<{ reducedMotion: ReducedMotionSetting; children: ReactNode }>) {
  // The preview turns animations off in an automated browser as it renders,
  // so they are turned back on after that and before the story renders:
  // Motion's, and Base UI's wait for what it closes to finish.
  useState(() => {
    MotionGlobalConfig.skipAnimations = false;
    globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
  });
  return (
    // The preview's own setting would otherwise count, as the outermost.
    <ReducedMotionContext.Provider
      value={{ setting: reducedMotion, provided: false }}
    >
      <AnimationProvider reducedMotion={reducedMotion}>
        {children}
      </AnimationProvider>
    </ReducedMotionContext.Provider>
  );
}

/** Draws a story with its animations, also in an automated browser. */
export const withAnimations =
  (reducedMotion: ReducedMotionSetting = 'never'): Decorator =>
  (StoryComponent) => (
    <Animated reducedMotion={reducedMotion}>
      <StoryComponent />
    </Animated>
  );

/** For `beforeEach`: puts back what `withAnimations` changes on the page. */
export const restoreAnimationsAfterwards = () => {
  const { skipAnimations } = MotionGlobalConfig;
  const { BASE_UI_ANIMATIONS_DISABLED } = globalThis;
  return () => {
    MotionGlobalConfig.skipAnimations = skipAnimations;
    globalThis.BASE_UI_ANIMATIONS_DISABLED = BASE_UI_ANIMATIONS_DISABLED;
  };
};

/** Waits until what is on the page has been drawn. */
export const nextDrawing = () =>
  new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  });

/**
 * Presses a control and stops every browser animation that this starts at its
 * first frame. `at` then draws the page as it is after some milliseconds, so
 * that a story can look at any moment of an animation without waiting for it.
 */
export const pressAndHold = async (control: HTMLElement) => {
  control.click();
  // The change is committed, and what makes up for it has started.
  await new Promise((resolve) => {
    setTimeout(resolve);
  });
  const held = document.getAnimations();
  for (const animation of held) animation.pause();
  return {
    held,
    at: (time: number) => {
      for (const animation of held) animation.currentTime = time;
    },
    finish: async () => {
      for (const animation of held) animation.finish();
      await Promise.all(held.map((animation) => animation.finished));
    },
  };
};
