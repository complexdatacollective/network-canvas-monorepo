---
'@codaco/fresco-ui': minor
'@codaco/architect': patch
---

- `@codaco/fresco-ui`: `ToolbarButton` takes `collapsible`. While the controls of a horizontal `SegmentedToolbar`, drawn with their labels, are wider than the room that the toolbar has, each collapsible control that has an `icon` is drawn as its icon alone. Its label is then its accessible name and is shown in a tooltip. The labels are drawn again when the toolbar has room for them. `ToolbarButton` also takes `badge`, which is drawn after the label and stays beside the icon while the control is collapsed.
- `@codaco/architect`: when the controls at the bottom of the window do not fit on one line, **Review protocol**, **Cancel**, **Print**, **Save to source** and **Return to Start Screen** (or **Return to Stages**) are shown as icons, and the name of each is shown when you point at it. The number of problems that are still to be decided stays beside the icon of **Review protocol**. Previously, the first control was cut off at the start of the toolbar, for example in the editor of a stage while the protocol review experiment is on.
