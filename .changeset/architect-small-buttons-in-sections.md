---
'@codaco/architect': patch
'@codaco/fresco-ui': minor
---

Buttons in Architect now have a consistent size. Every button in a section or a popover is small, and the buttons of dialogs, toolbars and the top bar keep their normal size. A button beside a text box or a select box is as tall as the box.

When you edit the options of the gender identity attribute, the choice of kinship words is now labelled "Kinship words" on every option.

`@codaco/fresco-ui` adds `ButtonSizeByContainer` and `ContainerButtonSize`, exported from `@codaco/fresco-ui/ContainerButtonSize`. An app that wraps its root in `ButtonSizeByContainer` gives a button without a `size` prop the size of its nearest container: small in a `Section`, a popover, a compact `ArrayField` or the settings of a rich text block, and medium in a dialog. Apps that do not use it are unchanged.
