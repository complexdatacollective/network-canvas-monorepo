'use client';

import { Toast, type ToastObject } from '@base-ui/react/toast';
import {
  createContext,
  type FocusEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useRef,
} from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { useAppIntl } from '@codaco/app-i18n/react';
import CloseButton from '@codaco/fresco-ui/CloseButton';
import { usePortalContainer } from '@codaco/fresco-ui/PortalContainer';
import {
  type ToastVariant,
  toastVariants,
  variantIcons,
} from '@codaco/fresco-ui/Toast';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { cva, cx } from '@codaco/fresco-ui/utils/cva';

import { interviewToastManager } from './interviewToastManager';

type InterviewToastContextValue = {
  toastManager: ReturnType<typeof Toast.createToastManager>;
  forwardButtonRef: RefObject<HTMLButtonElement | null>;
  backButtonRef: RefObject<HTMLButtonElement | null>;
};

const InterviewToastContext = createContext<InterviewToastContextValue | null>(
  null,
);

export function useInterviewToastContext() {
  return useContext(InterviewToastContext);
}

// oxlint-disable-next-line tailwindcss/enforce-logical -- Base UI reports the physical side the toast ended up on
const ARROW_PLACEMENT =
  'animate-shake size-3.5 data-[side=bottom]:top-[-6px] data-[side=left]:right-[-6px] data-[side=right]:left-[-6px] data-[side=top]:bottom-[-6px]';

const arrowVariants = cva({
  // oxlint-disable-next-line tailwindcss/enforce-logical -- the point is one corner of a square turned 45°
  base: 'block size-full rotate-45 rounded-br-[2px]',
  variants: {
    variant: {
      default: 'bg-surface',
      info: 'bg-info',
      success: 'bg-success',
      destructive: 'bg-destructive',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

const TOAST_GAP = 14;

// The toast points at a button inside the toolbar's pill, so it is offset past
// the pill's edge rather than the button's, which would put it under the pill.
function offsetPastToolbar(
  side: string,
  anchor: Element | null | undefined,
): number {
  const toolbar = anchor?.closest('[data-interview-toolbar]');
  if (side !== 'top' || !anchor || !toolbar) return TOAST_GAP;
  return (
    TOAST_GAP +
    anchor.getBoundingClientRect().top -
    toolbar.getBoundingClientRect().top
  );
}

type InterviewToastData = {
  icon?: ReactNode;
};

function InterviewToastIcon({
  toast,
  variant,
}: {
  toast: ToastObject<InterviewToastData>;
  variant: ToastVariant;
}) {
  const customIcon = toast.data?.icon;
  if (customIcon) {
    return (
      <span className="mt-[0.1em] size-5 shrink-0" aria-hidden="true">
        {customIcon}
      </span>
    );
  }

  const IconComponent = variantIcons[variant];
  if (!IconComponent) return null;

  return (
    <IconComponent className="mt-[0.1em] size-5 shrink-0" aria-hidden="true" />
  );
}

function InterviewToastItem({
  toast,
}: {
  toast: ToastObject<InterviewToastData>;
}) {
  const intl = useAppIntl();
  const { close } = Toast.useToastManager<InterviewToastData>();
  // Only `useInterviewToast` adds toasts here, and it sets `type` to a variant.
  const variant: ToastVariant =
    toast.type === 'info' ||
    toast.type === 'success' ||
    toast.type === 'destructive'
      ? toast.type
      : 'default';

  const hasFocusedRef = useRef(false);

  const focusRef = useCallback((node: HTMLElement | null) => {
    if (node) {
      node.focus();
    }
  }, []);

  const handleFocus = useCallback(() => {
    hasFocusedRef.current = true;
  }, []);

  const handleBlur = useCallback(
    (e: FocusEvent<HTMLElement>) => {
      if (hasFocusedRef.current && !e.currentTarget.contains(e.relatedTarget)) {
        close(toast.id);
      }
    },
    [close, toast.id],
  );

  const variantClasses = cx(
    toastVariants({ variant }),
    'rounded p-4 shadow-lg',
  );

  return (
    <Toast.Root
      toast={toast}
      ref={focusRef}
      onFocus={handleFocus}
      onBlur={handleBlur}
    >
      <Toast.Positioner
        toast={toast}
        {...toast.positionerProps}
        sideOffset={({ side }) =>
          offsetPastToolbar(
            side,
            toast.positionerProps?.anchor instanceof Element
              ? toast.positionerProps.anchor
              : null,
          )
        }
        collisionPadding={24}
        // Keeps the arrow on the straight part of the edge, clear of the
        // toast's rounded corner, where it would sit apart from the toast.
        arrowPadding={36}
      >
        <Toast.Content
          className={cx(
            variantClasses,
            'animate-shake pointer-events-auto flex max-w-72 items-start gap-3',
          )}
        >
          <InterviewToastIcon toast={toast} variant={variant} />
          <Toast.Description
            render={<Paragraph margin="none" className="flex-1" />}
          />
          <Toast.Close
            render={<CloseButton size="sm" />}
            aria-label={intl.formatMessage(commonMessages.close)}
            nativeButton
          />
        </Toast.Content>
        {/* The shake moves the arrow's unturned box, so that it travels with
            the toast; on the turned square itself it would run diagonally. */}
        <Toast.Arrow className={ARROW_PLACEMENT}>
          <span className={arrowVariants({ variant })} />
        </Toast.Arrow>
      </Toast.Positioner>
    </Toast.Root>
  );
}

export function InterviewToastViewport() {
  const { toasts } = Toast.useToastManager();
  const portalContainer = usePortalContainer();

  return (
    <Toast.Portal container={portalContainer ?? undefined}>
      <Toast.Viewport
        aria-label={'Interview notifications'}
        className="pointer-events-none fixed inset-0 z-3001"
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
  forwardButtonRef: RefObject<HTMLButtonElement | null>;
  backButtonRef: RefObject<HTMLButtonElement | null>;
};

/**
 * Shares the Shell's manager and positioning refs with its stage hooks.
 * The matching Base UI provider wraps the sibling viewport. The module manager
 * remains the fallback for standalone controls assembled outside a Shell.
 */
export function InterviewToastProvider({
  children,
  toastManager = interviewToastManager,
  forwardButtonRef,
  backButtonRef,
}: InterviewToastProviderProps) {
  return (
    <InterviewToastContext.Provider
      value={{ toastManager, forwardButtonRef, backButtonRef }}
    >
      {children}
    </InterviewToastContext.Provider>
  );
}
