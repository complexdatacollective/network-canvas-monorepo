import { MotionGlobalConfig, type Transition } from 'motion/react';

import { prefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';

/** The page with the card of the protocol and the map of its stages. */
export const OVERVIEW_PATH = '/protocol';

const STAGE_PATH = /^\/protocol\/stage\/([^/]+)$/;

/** The stage that turns into its editor, or null for any other page. */
type Morph = Readonly<{ stageId: string | null }>;

/**
 * What changes shape between two pages. The card of the protocol turns into the
 * bar at the top of every other page of the protocol, and back. The card of a
 * stage on the map turns into the editor of the stage, and back. Between any
 * other two pages nothing does.
 */
export const morphBetween = (from: string, to: string): Morph | null => {
  if (from === to) return null;
  const other =
    from === OVERVIEW_PATH ? to : to === OVERVIEW_PATH ? from : null;
  if (!other?.startsWith(`${OVERVIEW_PATH}/`)) return null;
  const stageId = STAGE_PATH.exec(other)?.[1] ?? null;
  return { stageId: stageId === 'new' ? null : stageId };
};

/**
 * On what the protocol is shown in: its card, on the page of the stages, or the
 * bar that takes its place. Only one of them moves.
 */
export const PROTOCOL_ATTRIBUTE = 'data-page-morph-protocol';

/** On the card of the one stage that turns into its editor. */
const STAGE_ATTRIBUTE = 'data-page-morph-stage';

/** On the document during a movement. The value says which one it is. */
const MOVEMENT_ATTRIBUTE = 'data-page-morph';

/** On the document from when the next page is drawn, until the movement ends. */
const ARRIVAL_ATTRIBUTE = 'data-page-morph-arrives';

/**
 * How long the browser waits for the other end of a stage's movement to be
 * drawn, in milliseconds. It shows the old page until then, so this is no
 * longer than a click may take to have an effect.
 */
const STAGE_WAIT = 400;

/** The name field, which the editor draws once it has read its stage. */
const EDITOR = 'main [data-part="stage-name"] :is(input, textarea)';

let running: ViewTransition | null = null;

/** Whether the page being drawn takes over the parts of the one before it. */
export const isPageMorphing = () => running !== null;

const canMorph = () =>
  typeof document.startViewTransition === 'function' &&
  document.visibilityState === 'visible' &&
  // The named parts would come in front of a dialog or a menu that is closing.
  document.querySelector('[data-modal-backdrop]') === null &&
  !MotionGlobalConfig.skipAnimations &&
  !prefersReducedMotion();

const cardOf = (stageId: string) => `[data-map-key="${CSS.escape(stageId)}"]`;

const markStage = (stageId: string | null) => {
  for (const marked of document.querySelectorAll(`[${STAGE_ATTRIBUTE}]`)) {
    marked.removeAttribute(STAGE_ATTRIBUTE);
  }
  if (stageId === null) return;
  document.querySelector(cardOf(stageId))?.setAttribute(STAGE_ATTRIBUTE, '');
};

/** Whether something is drawn that the new page draws after the rest. */
const isDrawn = (selector: string) => document.querySelector(selector) !== null;

/** Not by frames: the browser draws none while it waits for the new page. */
const drawn = (selector: string) =>
  new Promise<void>((resolve) => {
    if (isDrawn(selector)) {
      resolve();
      return;
    }
    const finish = () => {
      observer.disconnect();
      clearTimeout(timer);
      resolve();
    };
    const observer = new MutationObserver(() => {
      if (isDrawn(selector)) finish();
    });
    const timer = setTimeout(finish, STAGE_WAIT);
    observer.observe(document.body, { childList: true, subtree: true });
  });

/**
 * How the cards and the bar move: off at once, and then gliding into their
 * places without going too far. In seconds, as Motion takes it.
 */
export const GLIDE = {
  duration: 0.6,
  ease: [0.32, 0.72, 0, 1],
} as const satisfies Transition;

/** Gives the same movement to `page-morph.css`. */
const provideGlide = (style: CSSStyleDeclaration) => {
  style.setProperty('--page-morph-duration', `${GLIDE.duration}s`);
  style.setProperty(
    '--page-morph-easing',
    `cubic-bezier(${GLIDE.ease.join(', ')})`,
  );
};

/**
 * Draws the next page with `update`, and moves what it has in common with the
 * last one from its old place to its new one. The browser does this by itself:
 * it takes pictures of the parts that `page-morph.css` names, before and after,
 * and that file says how each of them moves.
 */
export const morphPage = (
  { stageId }: Morph,
  opensPage: boolean,
  update: () => void,
) => {
  if (!canMorph()) {
    update();
    return;
  }
  const { documentElement: root } = document;
  provideGlide(root.style);
  root.setAttribute(
    MOVEMENT_ATTRIBUTE,
    `${opensPage ? 'opens' : 'closes'}-${stageId === null ? 'page' : 'stage'}`,
  );
  root.removeAttribute(ARRIVAL_ATTRIBUTE);
  markStage(stageId);
  // The browser ends a movement that is still going on.
  const transition = document.startViewTransition(async () => {
    root.setAttribute(ARRIVAL_ATTRIBUTE, '');
    update();
    if (stageId === null) return;
    await drawn(opensPage ? EDITOR : cardOf(stageId));
    if (!opensPage) markStage(stageId);
  });
  running = transition;
  const settle = () => {
    if (running !== transition) return;
    running = null;
    root.removeAttribute(MOVEMENT_ATTRIBUTE);
    root.removeAttribute(ARRIVAL_ATTRIBUTE);
    markStage(null);
  };
  transition.finished.then(settle, settle);
  // It is rejected where the movement is left out, and the page drawn anyway.
  transition.ready.catch(() => undefined);
};
