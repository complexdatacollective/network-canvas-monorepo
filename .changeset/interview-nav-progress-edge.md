---
'@codaco/interview': minor
'@codaco/fresco-ui': minor
'@codaco/architect': minor
'@codaco/interviewer': minor
'fresco': minor
---

The interview's navigation has a new layout. Progress is shown as a green strip across the top of the screen, which fills from left to right, or from right to left in a right-to-left language. The buttons are in a floating toolbar in the bottom-right corner of the screen, or in the bottom-left corner in a right-to-left language. The stage fills the rest of the screen. The interview no longer switches between a bar at the bottom of the screen and a rail along its side.

The toolbar has two groups of buttons. Back, the button that opens the list of screens, and Next are always at its end, and Next turns green when the participant can continue. The optional buttons (exit, text size, language and the passphrase key) are in a separate group before them. When a screen is too narrow for every button, the toolbar scrolls and keeps Next in view. In Interviewer, the hint under **Allow stage navigation** in Settings says that the list button between the arrows opens the list of stages.

In `@codaco/interview`, the `Shell` no longer accepts the `navigationOrientation` and `navigationClassnames` props, and the `NavigationOrientation` type is no longer exported. In `@codaco/fresco-ui`, `ProgressBar` accepts `tone="success"`.
