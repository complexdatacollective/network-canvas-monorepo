import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react';

import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { useFormMeta } from '@codaco/fresco-ui/form/hooks/useFormState';
import {
  FormStoreContext,
  selectIsFormDirty,
} from '@codaco/fresco-ui/form/store/formStoreProvider';

import { confirmDiscardNestedDraft } from './confirmDiscardNestedDraft.ts';
import { useNestedDraftRegistry } from './nestedDrafts.ts';

type NestedDraftDialogOptions = Readonly<{
  open: boolean;
  /** Closes the dialog, once the researcher agrees to lose any changes. */
  onClose: () => void;
}>;

/**
 * What a dialog with a form owes the researcher: while it is open, every guard
 * that could discard its unsaved values can ask about them
 * (`NestedDraftRegistry`), and `requestClose` asks before it discards them.
 *
 * Call it under the `FormStoreProvider`, above the dialog: the ways to close
 * a dialog are outside its `<form>`. Close the dialog directly after a save,
 * when nothing is left to lose.
 */
export const useNestedDraftDialog = ({
  open,
  onClose,
}: NestedDraftDialogOptions) => {
  const formStore = useContext(FormStoreContext);
  const registry = useNestedDraftRegistry();
  const { openDialog } = useDialog();
  const { isSubmitting } = useFormMeta();

  const isDirty = useCallback(
    () => (formStore ? selectIsFormDirty(formStore.getState()) : false),
    [formStore],
  );
  const latestIsDirty = useRef(isDirty);
  useLayoutEffect(() => {
    latestIsDirty.current = isDirty;
  });

  useEffect(
    () => (open ? registry.register(() => latestIsDirty.current()) : undefined),
    [open, registry],
  );

  const requestClose = useCallback(() => {
    if (isSubmitting) return;
    if (!isDirty()) {
      onClose();
      return;
    }
    const confirmThenClose = async () => {
      if (await confirmDiscardNestedDraft(openDialog)) onClose();
    };
    void confirmThenClose();
  }, [isDirty, isSubmitting, onClose, openDialog]);

  return { isSubmitting, requestClose };
};
