'use client';

import { Toast, type ToastObject } from '@base-ui/react/toast';
import { motion, type MotionProps } from 'motion/react';
import {
  createContext,
  type CSSProperties,
  type ReactNode,
  useContext,
  useMemo,
  useState,
} from 'react';

import { exitTween, springs } from '@codaco/fresco-ui/motion';
import { usePortalContainer } from '@codaco/fresco-ui/PortalContainer';
import { cx } from '@codaco/fresco-ui/utils/cva';

import {
  InterviewNotice,
  type InterviewNoticeContent,
  type InterviewNoticeVariant,
} from './InterviewNotice';
import { interviewToastManager } from './interviewToastManager';
import {
  createNavigationHintStore,
  type NavigationHintStore,
} from './navigationHints';

type InterviewToastContextValue = {
  toastManager: ReturnType<typeof Toast.createToastManager>;
  hintStore: NavigationHintStore;
};

const InterviewToastContext = createContext<InterviewToastContextValue | null>(
  null,
);

export function useInterviewToastContext() {
  return useContext(InterviewToastContext);
}

/** What a toast carries besides its words and its variant. */
export type InterviewToastData = Pick<
  InterviewNoticeContent,
  'icon' | 'onClick' | 'testId'
>;

function toVariant(type: string | undefined): InterviewNoticeVariant {
  // Only `useInterviewToast` adds toasts here, and it sets `type` to a variant.
  return type === 'success' || type === 'warning' || type === 'destructive'
    ? type
    : 'info';
}

// The exit tween's easing, by its name in Motion and in CSS. Typed by the
// preset's own easing, so that changing the preset fails here until its CSS
// name is given.
const EXIT_EASING: Record<typeof exitTween.ease, string> = {
  easeIn: 'ease-in',
};

/**
 * The timings of a toast's movement within the stack and of its leaving, as
 * CSS transitions: Base UI moves the toasts of a stack, and follows a swipe,
 * through CSS variables, and keeps a closing toast until its CSS transitions
 * have finished. A toast moves within the stack over the `settle` spring's
 * visual duration, and leaves on the exit tween. It arrives with Motion.
 */
const toastMotionStyle: CSSProperties &
  Record<'--toast-move' | '--toast-exit', string> = {
  '--toast-move': `${springs.settle.visualDuration}s ease-out`,
  '--toast-exit': `${exitTween.duration}s ${EXIT_EASING[exitTween.ease]}`,
};

/**
 * A new toast drops in from above on the `heavy` spring as it fades in. When
 * the participant prefers reduced motion, Motion only fades it in.
 */
const toastArrival = {
  initial: { y: '-150%', opacity: 0 },
  animate: { y: 0, opacity: 1 },
  transition: springs.heavy,
} satisfies MotionProps;

function InterviewToastItem({
  toast,
}: {
  toast: ToastObject<InterviewToastData>;
}) {
  return (
    <Toast.Root
      toast={toast}
      swipeDirection={['up', 'left', 'right']}
      // Marks the toast as one of the interview's notices.
      data-interview-notice=""
      style={toastMotionStyle}
      className={cx(
        'pointer-events-auto absolute inset-x-0 top-0 mx-auto w-fit max-w-2xl select-none',
        // The stack, from Base UI's index of each toast (0 for the newest,
        // in front). Behind the newest, each older toast sits a little lower
        // and further back, so that it is smaller, and is fainter. While the
        // stack is expanded, by the pointer or the keyboard, the toasts are
        // laid out one below another instead.
        'z-[calc(1000-var(--toast-index))] [--toast-gap:--spacing(2)]',
        '[--stack-opacity:calc(1-var(--toast-index)*0.3)] [--stack-y:calc(var(--toast-index)*--spacing(4))] [--stack-z:calc(var(--toast-index)*-3rem)]',
        'data-expanded:[--stack-opacity:1] data-expanded:[--stack-y:calc(var(--toast-offset-y)+var(--toast-index)*var(--toast-gap))] data-expanded:[--stack-z:0rem]',
        // Where the toast is in the stack, where the participant's swipe has
        // taken it, and where it is going as it leaves.
        '[--move-scale:1] [--move-x:0px] [--move-y:0px]',
        'transform-[translate3d(calc(var(--toast-swipe-movement-x)+var(--move-x)),calc(var(--stack-y)+var(--toast-swipe-movement-y)+var(--move-y)),var(--stack-z))_scale(var(--move-scale))] opacity-(--stack-opacity)',
        // Keeps the pointer over the stack while it crosses the gap between
        // two expanded toasts.
        'after:absolute after:inset-x-0 after:top-full after:h-[calc(var(--toast-gap)+1px)]',
        'data-limited:opacity-0',
        '[transition:transform_var(--toast-move),opacity_var(--toast-move)]',
        // A toast that is closed, or whose time is up, shrinks as it fades
        // out. A toast that is swiped away carries on in the direction of
        // the swipe as it fades out.
        'data-ending-style:opacity-0 data-ending-style:[transition:transform_var(--toast-exit),opacity_var(--toast-exit)]',
        'motion-safe:[&[data-ending-style]:not([data-swipe-direction])]:[--move-scale:0.9]',
        'motion-safe:data-ending-style:data-swipe-direction-left:[--move-x:-100%] motion-safe:data-ending-style:data-swipe-direction-right:[--move-x:100%] motion-safe:data-ending-style:data-swipe-direction-up:[--move-y:-100%]',
        // When the participant prefers reduced motion, a toast only fades
        // out, as popovers and tooltips do. That needs its fade to win over
        // the global rule that stops every transition then.
        'motion-reduce:[transition:opacity_var(--toast-exit)]!',
      )}
    >
      <motion.div {...toastArrival}>
        <InterviewNotice
          variant={toVariant(toast.type)}
          icon={toast.data?.icon}
          onClick={toast.data?.onClick}
          testId={toast.data?.testId}
          Message={Toast.Title}
          description={toast.description}
          Close={Toast.Close}
        />
      </motion.div>
    </Toast.Root>
  );
}

/**
 * The Shell's one stack of toasts, at the top centre over the stage. The
 * newest toast is in front, and older ones are stacked behind it; pointing
 * at the stack or moving into it with the keyboard spreads it out. A toast
 * can be swiped away up, left or right. It does not take focus when it
 * appears: the viewport's live region announces it.
 */
export function InterviewToastViewport() {
  const { toasts } = Toast.useToastManager<InterviewToastData>();
  const portalContainer = usePortalContainer();

  return (
    <Toast.Portal container={portalContainer ?? undefined}>
      <Toast.Viewport
        // oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English
        aria-label="Interview notifications"
        className={cx(
          'pointer-events-none fixed z-3001 perspective-[60rem] perspective-origin-top',
          // In portrait there is too little room beside the session controls
          // at the top start, so the stack has the width of the screen and
          // sits below the row of controls, whose own padding is the gap.
          // Without that row it sits at the top of the screen.
          'inset-x-[calc(--spacing(4)+max(env(safe-area-inset-left),env(safe-area-inset-right)))] top-[max(var(--interview-top-row,0px),calc(--spacing(4)+env(safe-area-inset-top)))]',
          // In landscape it sits at the top, clear of the session controls on
          // both sides, so it stays centred, as the stage's heading does.
          'landscape:inset-x-[max(var(--interview-top-start,0px),--spacing(4))] landscape:top-[calc(--spacing(4)+env(safe-area-inset-top))]',
        )}
      >
        {toasts.map((toast) => (
          <InterviewToastItem key={toast.id} toast={toast} />
        ))}
      </Toast.Viewport>
    </Toast.Portal>
  );
}

type InterviewToastProviderProps = {
  children: ReactNode;
  toastManager?: ReturnType<typeof Toast.createToastManager>;
};

/**
 * Shares the Shell's toast manager and its store of navigation hints with
 * everything in the Shell: the stage and the navigation. The matching Base UI
 * provider wraps the sibling viewport. The module manager remains the
 * fallback for standalone controls assembled outside a Shell.
 */
export function InterviewToastProvider({
  children,
  toastManager = interviewToastManager,
}: InterviewToastProviderProps) {
  const [hintStore] = useState(createNavigationHintStore);
  const value = useMemo(
    () => ({ toastManager, hintStore }),
    [toastManager, hintStore],
  );
  return (
    <InterviewToastContext.Provider value={value}>
      {children}
    </InterviewToastContext.Provider>
  );
}
