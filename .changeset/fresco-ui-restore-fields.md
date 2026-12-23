---
'@codaco/fresco-ui': minor
---

A form store can restore the values that its fields had earlier. `restoreFields(snapshot, document)` puts back every field of a `FormFieldsSnapshot` (the store's `fields` and `dormantValues` at one moment) in one update. `formValuesOf(fields)` returns the values of the fields in a snapshot. Both are for hosts that keep an undo history of a form.
