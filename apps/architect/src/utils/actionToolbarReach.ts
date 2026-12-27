/**
 * How far up from the bottom of the window the action toolbar reaches, as a
 * CSS custom property on the document root: the part of a page it covers,
 * the space it is held off the bottom included. Nothing about it is a
 * constant: the toolbar is drawn smaller below the tablet-landscape
 * breakpoint, and its controls change from page to page. So it is measured
 * where it is drawn (`ActionToolbar`), and set only while a toolbar is; read
 * by the stage editor, whose settings over the page keep clear of it, and by
 * the start screen, whose templates end above it.
 */
export const ACTION_TOOLBAR_REACH_VARIABLE = '--architect-action-toolbar-reach';

/**
 * How wide the toolbar with the actions is, published in the same way. The
 * label of a control changes with the language, so this is measured too. The
 * start screen reads it to place a note beside the toolbar.
 */
export const ACTION_TOOLBAR_WIDTH_VARIABLE = '--architect-action-toolbar-width';
