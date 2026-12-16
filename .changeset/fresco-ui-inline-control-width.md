---
'@codaco/fresco-ui': minor
---

`Field` and `UnconnectedField` have a new `inlineControlWidth` prop, which sets how an `inline` field divides the row between its label and its control. With `'content'` (the default), the control is as wide as it is drawn, as before, which suits a switch. With `'half'`, the label and the control each take half of the row, which suits a control that fills the width that it is given, such as a text box, a list of options or a scale. The new `@codaco/fresco-ui/form/Field/fieldLayout` module exports the classes that lay out a field, so that a field drawn in other markup can be laid out in the same way.
