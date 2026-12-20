---
'@codaco/app-i18n': minor
'@codaco/fresco-ui': patch
'@codaco/architect': patch
---

In Architect's stage editor, a change to the rules of a logic block or of inline logic in a text editor is now a step in that editor's undo history. Undo and Redo in the text's toolbar, and Ctrl+Z and Ctrl+Shift+Z (Cmd+Z and Cmd+Shift+Z on a Mac) in the text, take the change back and make it again. Because Undo takes back a deleted rule, deleting a rule from the logic of a text no longer asks for confirmation. Rule lists outside a text editor still ask first.

The heading of a logic block, the labels of its versions and the sentences that describe its rules now show each name in the direction in which its language is written. When the names are written in a right-to-left language and Architect is in a left-to-right one, or the other way round, the colon after the name of the logic, and punctuation at the end of an attribute name or an option label, are no longer shown at the wrong end. The same applies to the names of the rows of the translation table, to the headings of the protocol review's dialog for correcting a problem, and to the name of an option in the **Data file columns** section, where the parts of a name are joined with "›". The label of a version that is an option of an attribute is now marked with the protocol's language, not Architect's.

`@codaco/app-i18n/messages` exports `isolateValue`, which isolates one string in the same way as the values of a message, and `joinNameSteps`, which isolates each step of a name and joins the steps with " › ".

In `@codaco/fresco-ui`, when a row of an `ArrayField` is deleted without a confirmation while its Delete button has focus, focus moves to the next row's Delete button, or to the Add button when the list is empty, as it does after a confirmed deletion.
