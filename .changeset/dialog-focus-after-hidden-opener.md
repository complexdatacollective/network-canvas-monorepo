---
'@codaco/fresco-ui': patch
---

When a dialog closes, the keyboard focus no longer goes to an element inside a `hidden` element, which cannot take it. The focus was lost when a dialog was opened by a choice from the list of a combobox, because the closed list stays in the document. The focus now goes to the `finalFocus` of the dialog.
