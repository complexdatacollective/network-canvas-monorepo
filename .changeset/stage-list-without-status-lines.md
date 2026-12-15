---
'@codaco/fresco-ui': minor
'@codaco/interview': patch
'@codaco/protocol-validation': minor
'@codaco/architect': patch
'@codaco/interviewer': patch
fresco: patch
---

The list of screens in the interview no longer shows "Hidden by answers" or "Outside current path" under the name of a screen. The badge on the screen's picture still marks a screen that is hidden by the answers or outside the current path, and screen readers still read out the reason. The schema 9 interface text entries `hiddenScreen` and `outsidePath` are removed, because nothing shows that wording any more, and Architect no longer lists them in the protocol's translations.

In `@codaco/fresco-ui`:

- `RadioGroupField` and `CheckboxGroupField` create a size container (`@container`) only when `useColumns` is set. A popover that contains one of them is now as wide as its content.
- While its segments fit, `SegmentedToolbar` does not clip them, so a segment's focus ring or glow can extend past the edge of the toolbar. While the segments scroll, the toolbar still clips them.
- `motionItemProps`, exported from `./motion`, gives the motion props for a control in a row of controls that grows in and shrinks out as it appears and leaves. `toolbarBorderVariants`, exported from `./styles/controlVariants`, gives the width and style of the border of `SegmentedToolbar`.
