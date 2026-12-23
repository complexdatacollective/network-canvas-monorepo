---
'@codaco/fresco-ui': minor
'@codaco/architect': patch
---

`ArrayField` in `@codaco/fresco-ui` has a `density` prop. With `density="compact"`, the rows have less padding and sit closer together, and each drag handle is a 24 px wide target, so that it stays large enough to use when the rows are close together. A compact list has no frame of its own, so its rows sit directly on the surface behind the list. Each row has a neutral background and no shadow. The message that is shown when the list is empty has only a little padding, and the add button is small and uses the default colour instead of the primary colour, like the other buttons in the settings around the list.

In Architect, the list that puts the values of an attribute in order in a sort rule now uses the compact rows, so a sort rule takes up much less space. The list of options of a categorical or ordinal attribute uses the compact rows wherever the options are edited.
