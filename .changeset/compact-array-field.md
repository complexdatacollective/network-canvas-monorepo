---
'@codaco/fresco-ui': minor
'@codaco/architect': patch
---

`ArrayField` in `@codaco/fresco-ui` has a `density` prop. With `density="compact"`, the rows have less padding and sit closer together, and each drag handle is a 24 px wide target, so that it stays large enough to use when the rows are close together. A compact list has no frame of its own, so its rows sit directly on the surface behind the list. Each row has a neutral background and no shadow. The message that is shown when the list is empty has only a little padding. The component that draws an item also receives `onDiscard`, which removes the item at once, without a confirmation, and moves focus to the add button. `Section` and `Surface` have a `depth` prop, which fixes the level of the surface scale that they are drawn at, so that they look the same wherever they are nested.

In Architect, the list that puts the values of an attribute in order in a sort rule now uses the compact rows, so a sort rule takes up much less space.

The options of a categorical or ordinal attribute are now listed and edited in the same "Options" section everywhere: in the settings of a form field, in a prompt, and in the attribute editor of the codebook. Each option is shown on one compact row, and options can also be put in another order in the attribute editor. The button that deletes an option is on its row. While an option is being edited, the buttons that cancel or finish the change are below its fields. Cancelling, or pressing Escape, restores the option as it was. If the option has just been added, it is removed.
