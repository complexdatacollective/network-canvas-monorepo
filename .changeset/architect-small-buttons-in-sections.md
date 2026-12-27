---
'@codaco/architect': patch
'@codaco/fresco-ui': minor
---

Buttons in Architect now have a consistent size. Every button in a section or a popover is small, and the buttons of dialogs, toolbars and the top bar keep their normal size. A button beside a text box or a select box is as tall as the box.

When you edit the options of the gender identity attribute, the choice of kinship words is now labelled "Kinship words" on every option.

`@codaco/fresco-ui` adds `ButtonSizeByContainer` and `ContainerButtonSize`, exported from `@codaco/fresco-ui/ContainerButtonSize`. An app that wraps its root in `ButtonSizeByContainer` gives a button without a `size` prop the size of its nearest container: small in a `Section`, a popover, a compact `ArrayField` or the settings of a rich text block, and medium in a dialog. Apps that do not use it are unchanged.

`ContainerButtonSize` also exports `ButtonSizeByAction`. In an app that wraps its root in it, a dialog's buttons without a `size` prop are medium if their color is `primary` or `destructive`, and small otherwise. Icon buttons are always small. Buttons that this option or their container makes small, and the Add button of an `ArrayField`, are drawn in the default color instead of the primary color, so that they do not compete with the main action of the screen. The titles of sortable columns in `DataTableColumnHeader` and the close button of `DataTableFloatingBar` are now small, and the button that applies a column filter no longer has the primary color.
