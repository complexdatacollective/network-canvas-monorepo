'use client';

import { useDirection } from '@base-ui/react/direction-provider';
import { Drawer } from '@base-ui/react/drawer';
import { useRef, type ReactNode, type Ref } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { useAppIntl } from '@codaco/app-i18n/react';
import CloseButton from '@codaco/fresco-ui/CloseButton';
import FormStoreProvider from '@codaco/fresco-ui/form/store/formStoreProvider';
import { usePortalContainer } from '@codaco/fresco-ui/PortalContainer';
import { EnclosingHeadingLevel } from '@codaco/fresco-ui/typography/EnclosingHeadingLevel';

type PersonDrawerProps = {
  open: boolean;
  /** Changes for every opening, so each starts with an empty form. */
  formKey: string;
  onClose: () => void;
  /** Called once the closing animation has finished. */
  onClosed?: () => void;
  /** Where focus returns when the panel closes. */
  returnFocus: () => HTMLElement | null;
  title: ReactNode;
  children: ReactNode;
  footer: ReactNode;
  /** The panel itself, to measure how much of the screen it covers. */
  popupRef?: Ref<HTMLDivElement>;
};

/**
 * The side panel a family member is added or described in. A modal Base UI
 * drawer from the inline end of the screen: focus moves into it, is trapped
 * there, and returns to the family tree when it closes.
 */
export default function PersonDrawer({
  open,
  formKey,
  onClose,
  onClosed,
  returnFocus,
  title,
  children,
  footer,
  popupRef,
}: PersonDrawerProps) {
  const intl = useAppIntl();
  const portalContainer = usePortalContainer();
  const initialFocusRef = useRef<HTMLDivElement>(null);
  // The panel is on the end edge, which is the left in a right-to-left
  // interview, and is swiped away towards the edge it came from.
  const isRtl = useDirection() === 'rtl';

  return (
    <Drawer.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      onOpenChangeComplete={(nextOpen) => {
        if (!nextOpen) onClosed?.();
      }}
      swipeDirection={isRtl ? 'left' : 'right'}
    >
      <Drawer.Portal container={portalContainer ?? undefined}>
        <Drawer.Viewport className="pointer-events-none fixed inset-y-0 inset-e-0 w-full max-w-md">
          <Drawer.Popup
            ref={popupRef}
            // A control the form marks takes focus as the panel opens; any
            // other panel starts at its first control.
            initialFocus={() =>
              initialFocusRef.current?.querySelector<HTMLElement>(
                '[data-initial-focus]',
              ) ?? true
            }
            finalFocus={() => returnFocus()}
            // The shared elevations fall downward, which barely shows along
            // the edge of a full-height panel; this one falls towards the
            // family tree, darkened from the background behind the panel.
            className={[
              'bg-surface-1 publish-colors text-text pointer-events-auto absolute inset-0 flex flex-col',
              'shadow-[-2px_0_6px_oklch(from_var(--background)_0.05_c_h/0.4),-16px_0_48px_oklch(from_var(--background)_0.05_c_h/0.6)]',
              'rtl:shadow-[2px_0_6px_oklch(from_var(--background)_0.05_c_h/0.4),16px_0_48px_oklch(from_var(--background)_0.05_c_h/0.6)]',
              'transition-transform duration-300 ease-out',
              '[transform:translateX(var(--drawer-swipe-movement-x,0px))]',
              // A transform has no logical form: the panel leaves towards
              // the right edge, or the left in a right-to-left interview.
              'data-[starting-style]:[transform:translateX(100%)]',
              'data-[ending-style]:[transform:translateX(100%)]',
              'rtl:data-[starting-style]:[transform:translateX(-100%)]',
              'rtl:data-[ending-style]:[transform:translateX(-100%)]',
            ].join(' ')}
            data-testid="pedigree-person-panel"
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-current/10 p-4 ps-6">
              <Drawer.Title className="text-lg font-semibold">
                {title}
              </Drawer.Title>
              <Drawer.Close
                render={
                  <CloseButton
                    aria-label={intl.formatMessage(commonMessages.close)}
                  />
                }
              />
            </div>
            {/* The form's store is keyed per opening, inside the drawer: the
                drawer itself stays mounted, so opening it is a change it can
                animate. The footer's submit button sits within the store. */}
            <FormStoreProvider key={formKey}>
              {/* Steps slide sideways as they change; clipping the sideways
                  overflow keeps that slide from showing a scrollbar. */}
              <div
                ref={initialFocusRef}
                data-testid="pedigree-person-panel-body"
                className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-6"
              >
                {/* The title above is an `h2`, so a heading in the panel,
                    such as one in the researcher's text, sits below it. */}
                <EnclosingHeadingLevel level="h2">
                  {children}
                </EnclosingHeadingLevel>
              </div>
              <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-current/10 p-4">
                {footer}
              </div>
            </FormStoreProvider>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
