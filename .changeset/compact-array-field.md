---
'@codaco/fresco-ui': minor
'@codaco/architect': patch
---

`ArrayField` in `@codaco/fresco-ui` has a `density` prop. With `density="compact"`, the rows have less padding and sit closer together, and each drag handle is a 24 px wide target, so that it stays large enough to use when the rows are close together. A compact list has no frame of its own, so its rows sit directly on the surface behind the list. Each row has the same accent background as the rows of any other list, but no shadow. The message that is shown when the list is empty has only a little padding. The component that draws an item also receives `onDiscard`, which removes the item at once, without a confirmation, and moves focus to the add button.

In Architect, the list that puts the values of an attribute in order in a sort rule now uses the compact rows, so a sort rule takes up much less space.

The options of a categorical or ordinal attribute are now listed and edited in the same "Options" section everywhere: in the settings of a form field, in a prompt, and in the attribute editor of the codebook. Each option is shown on one compact row, and options can also be put in another order in the attribute editor. The button that deletes an option is on its row. While an option is being edited, its fields and the buttons that cancel or finish the change are on one line where the option has enough room for them, and the buttons are below the fields where it does not. Cancelling, or pressing Escape, restores the option as it was. If the option has just been added, it is removed.
