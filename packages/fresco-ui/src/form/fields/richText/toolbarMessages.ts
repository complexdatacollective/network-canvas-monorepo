import { defineMessages } from '@codaco/app-i18n/messages';

/** The names of the toolbar's controls, and why one of them is off. */
export const toolbarMessages = defineMessages({
  bold: {
    id: 'frescoUi.richTextEditor.bold',
    defaultMessage: 'Bold',
    description:
      'Name and tooltip of the rich text editor toolbar button that makes the selected text bold.',
  },
  italic: {
    id: 'frescoUi.richTextEditor.italic',
    defaultMessage: 'Italic',
    description:
      'Name and tooltip of the rich text editor toolbar button that makes the selected text italic.',
  },
  undo: {
    id: 'frescoUi.richTextEditor.undo',
    defaultMessage: 'Undo',
    description: 'Name and tooltip of the rich text editor’s Undo button.',
  },
  redo: {
    id: 'frescoUi.richTextEditor.redo',
    defaultMessage: 'Redo',
    description: 'Name and tooltip of the rich text editor’s Redo button.',
  },
  addLink: {
    id: 'frescoUi.richTextEditor.addLink',
    defaultMessage: 'Add link',
    description:
      'Name and tooltip of the rich text editor toolbar button that makes the selected text a link.',
  },
  editLink: {
    id: 'frescoUi.richTextEditor.editLink',
    defaultMessage: 'Edit link',
    description:
      'Name and tooltip of the rich text editor’s link button while the caret is in a link.',
  },
  list: {
    id: 'frescoUi.richTextEditor.list',
    defaultMessage: 'List',
    description:
      'Name and tooltip of the rich text editor toolbar button that opens a menu of the kinds of list: a bullet list or a numbered list.',
  },
  bulletList: {
    id: 'frescoUi.richTextEditor.bulletList',
    defaultMessage: 'Bullet list',
    description: 'Item of the rich text editor’s menu of lists.',
  },
  numberedList: {
    id: 'frescoUi.richTextEditor.numberedList',
    defaultMessage: 'Numbered list',
    description: 'Item of the rich text editor’s menu of lists.',
  },
  textStyle: {
    id: 'frescoUi.richTextEditor.textStyle',
    defaultMessage: 'Text style',
    description:
      'Tooltip of the rich text editor toolbar control that chooses whether the line is a paragraph or a heading.',
  },
  insert: {
    id: 'frescoUi.richTextEditor.insert',
    defaultMessage: 'Insert',
    description:
      'Label and tooltip of the rich text editor toolbar button that opens a menu of what can be added to the text, such as a question, an image or an emoji.',
  },
  more: {
    id: 'frescoUi.richTextEditor.more',
    defaultMessage: 'More',
    description:
      'Name and tooltip of the rich text editor toolbar button that opens a menu of the controls that do not fit in a narrow toolbar.',
  },
  nothingToUndo: {
    id: 'frescoUi.richTextEditor.nothingToUndo',
    defaultMessage: 'There is nothing to undo.',
    description: 'Reason in the tooltip of the Undo button while it is off.',
  },
  nothingToRedo: {
    id: 'frescoUi.richTextEditor.nothingToRedo',
    defaultMessage: 'There is nothing to redo.',
    description: 'Reason in the tooltip of the Redo button while it is off.',
  },
  notHere: {
    id: 'frescoUi.richTextEditor.notHere',
    defaultMessage:
      'This is not available at the current position in the text.',
    description:
      'Reason in the tooltip of a rich text editor toolbar button that cannot be used where the caret is.',
  },
  textStyleNotHere: {
    id: 'frescoUi.richTextEditor.textStyleNotHere',
    defaultMessage:
      '{place, select, question {The text style of a question cannot be changed.} hint {The text style of a hint cannot be changed.} other {The text style cannot be changed at the current position in the text.}}',
    description:
      'Reason in the tooltip of the text style control while it is off. {place} is where the caret is: the question of a form field, its hint, or anywhere else.',
  },
  listNotHere: {
    id: 'frescoUi.richTextEditor.listNotHere',
    defaultMessage:
      '{place, select, question {A question cannot contain a list.} hint {A hint cannot contain a list.} other {A list cannot be added at the current position in the text.}}',
    description:
      'Reason in the tooltip of the list button while it is off. {place} is where the caret is: the question of a form field, its hint, or anywhere else.',
  },
  linkNotHere: {
    id: 'frescoUi.richTextEditor.linkNotHere',
    defaultMessage:
      '{place, select, question {A question cannot contain a link.} hint {A hint cannot contain a link.} other {A link cannot be added at the current position in the text.}}',
    description:
      'Reason in the tooltip of the link button while it is off. {place} is where the caret is: the question of a form field, its hint, or anywhere else.',
  },
  ownLineNotHere: {
    id: 'frescoUi.richTextEditor.ownLineNotHere',
    defaultMessage:
      '{place, select, question {These cannot be added to a question. Move the caret outside the field first.} hint {These cannot be added to a hint. Move the caret outside the field first.} list {These cannot be added to a list. Move the caret outside the list first.} lines {These cannot be added while more than one line is selected.} other {These cannot be added at the current position in the text.}}',
    description:
      'Shown in the rich text editor’s Insert menu under the heading “On a line of its own”, when none of the items under it (such as a field, a horizontal line or an image) can be added where the caret is. {place} is where the caret is: the question of a form field, its hint, a list, a selection of more than one line, or anywhere else.',
  },
});
