import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { isPageMorphing, morphBetween, morphPage } from '../pageMorph';

describe('what changes shape between two pages', () => {
  it('is the card of the protocol, between the page that has it and any other', () => {
    expect(morphBetween('/protocol', '/protocol/codebook')).toEqual({
      stageId: null,
    });
    expect(morphBetween('/protocol/summary', '/protocol')).toEqual({
      stageId: null,
    });
  });

  it('is also the card of a stage, between that page and the editor of the stage', () => {
    expect(morphBetween('/protocol', '/protocol/stage/abc')).toEqual({
      stageId: 'abc',
    });
    expect(morphBetween('/protocol/stage/abc', '/protocol')).toEqual({
      stageId: 'abc',
    });
    // A new stage has no card yet.
    expect(morphBetween('/protocol', '/protocol/stage/new')).toEqual({
      stageId: null,
    });
  });

  it('is nothing between other pages', () => {
    expect(morphBetween('/protocol', '/protocol')).toBeNull();
    expect(morphBetween('/protocol/codebook', '/protocol/assets')).toBeNull();
    expect(morphBetween('/protocol', '/')).toBeNull();
    expect(morphBetween('/', '/protocol')).toBeNull();
  });
});

describe('the movement', () => {
  /** A browser that can move parts, and that ends the movement when told to. */
  const offerTransitions = () => {
    const ends: (() => void)[] = [];
    const start = vi.fn((update: () => Promise<void>) => {
      const updated = update();
      return {
        ready: updated,
        updateCallbackDone: updated,
        finished: new Promise<void>((resolve) => ends.push(resolve)),
      };
    });
    Object.assign(document, { startViewTransition: start });
    return { start, end: (nth = 0) => ends[nth]?.() };
  };
  const root = document.documentElement;
  const marked = () => document.querySelector('[data-page-morph-stage]');

  beforeEach(() => {
    MotionGlobalConfig.skipAnimations = false;
  });

  afterEach(() => {
    Reflect.deleteProperty(document, 'startViewTransition');
    document.body.innerHTML = '';
  });

  it('is left out, and the page drawn at once, where the browser cannot do it', () => {
    const update = vi.fn();
    morphPage({ stageId: 'abc' }, true, update);
    expect(update).toHaveBeenCalledOnce();
    expect(isPageMorphing()).toBe(false);
  });

  it('is left out where animations are turned off', () => {
    const { start } = offerTransitions();
    MotionGlobalConfig.skipAnimations = true;
    const update = vi.fn();
    morphPage({ stageId: null }, true, update);
    expect(update).toHaveBeenCalledOnce();
    expect(start).not.toHaveBeenCalled();
  });

  it('is left out while a dialog or a menu is still closing over the page', () => {
    const { start } = offerTransitions();
    document.body.innerHTML = '<div data-modal-backdrop></div>';
    const update = vi.fn();
    morphPage({ stageId: 'abc' }, false, update);
    expect(update).toHaveBeenCalledOnce();
    expect(start).not.toHaveBeenCalled();
  });

  it('tells the styles which movement it is, until it is over', async () => {
    const { end } = offerTransitions();
    morphPage({ stageId: null }, true, () => undefined);
    expect(root).toHaveAttribute('data-page-morph', 'opens-page');
    expect(isPageMorphing()).toBe(true);
    // The curve and the time are given to the styles from here.
    expect(root.style.getPropertyValue('--page-morph-easing')).toMatch(
      /^cubic-bezier\(/,
    );
    end();
    await vi.waitFor(() => expect(isPageMorphing()).toBe(false));
    expect(root).not.toHaveAttribute('data-page-morph');
    expect(root).not.toHaveAttribute('data-page-morph-arrives');
  });

  it('is not ended by the one before it', async () => {
    const { end } = offerTransitions();
    morphPage({ stageId: null }, true, () => undefined);
    morphPage({ stageId: null }, false, () => undefined);
    end(0);
    await Promise.resolve();
    await Promise.resolve();
    expect(isPageMorphing()).toBe(true);
    expect(root).toHaveAttribute('data-page-morph', 'closes-page');
    end(1);
    await vi.waitFor(() => expect(isPageMorphing()).toBe(false));
  });

  it('waits for the editor to draw its stage before the new page is shown', async () => {
    const { start, end } = offerTransitions();
    morphPage({ stageId: 'abc' }, true, () => {
      setTimeout(() => {
        document.body.innerHTML =
          '<main><div data-part="stage-name"><input /></div></main>';
      }, 30);
    });
    await start.mock.results[0]?.value.updateCallbackDone;
    expect(document.querySelector('input')).not.toBeNull();
    end();
    await vi.waitFor(() => expect(isPageMorphing()).toBe(false));
  });

  it('marks the card that the editor goes back into, and takes the mark away again', async () => {
    const { start, end } = offerTransitions();
    morphPage({ stageId: 'abc' }, false, () => {
      document.body.innerHTML =
        '<main><div data-map-key="other"></div><div data-map-key="abc"></div></main>';
    });
    await start.mock.results[0]?.value.updateCallbackDone;
    expect(marked()).toHaveAttribute('data-map-key', 'abc');
    end();
    await vi.waitFor(() => expect(marked()).toBeNull());
  });
});
