'use client';

import { useRef, type ReactNode, type Ref } from 'react';

import FormStoreProvider from '@codaco/fresco-ui/form/store/formStoreProvider';

import EdgeSheet from '../../../components/EdgeSheet';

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
 * The panel a family member is added or described in, on the end edge of the
 * screen. It is modal: focus moves into it, is trapped there, and returns to
 * the family tree when it closes.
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
  const initialFocusRef = useRef<HTMLDivElement>(null);

  return (
    <EdgeSheet
      open={open}
      onClose={onClose}
      onClosed={onClosed}
      title={title}
      modal
      popupRef={popupRef}
      // A control the form marks takes focus as the panel opens; any other
      // panel starts at its first control.
      initialFocus={() =>
        initialFocusRef.current?.querySelector<HTMLElement>(
          '[data-initial-focus]',
        ) ?? true
      }
      finalFocus={returnFocus}
      data-testid="pedigree-person-panel"
    >
      {/* The form's store is keyed per opening, inside the drawer: the drawer
          itself stays mounted, so opening it is a change it can animate. The
          footer's submit button sits within the store. */}
      <FormStoreProvider key={formKey}>
        {/* Steps slide sideways as they change; clipping the sideways
            overflow keeps that slide from showing a scrollbar. */}
        <div
          ref={initialFocusRef}
          data-testid="pedigree-person-panel-body"
          className="min-h-0 overflow-x-hidden overflow-y-auto p-6"
        >
          {children}
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-current/10 p-4">
          {footer}
        </div>
      </FormStoreProvider>
    </EdgeSheet>
  );
}
