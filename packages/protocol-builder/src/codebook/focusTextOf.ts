/**
 * Returns the keyboard to the text that the pill `anchor` is in, as the dialog
 * that the pill opened closes.
 */
export const focusTextOf =
  (anchor: Element | null) => (): HTMLElement | null => {
    const text = anchor?.closest('[contenteditable="true"]') ?? anchor;
    return text instanceof HTMLElement && text.isConnected ? text : null;
  };
