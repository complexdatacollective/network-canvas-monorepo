---
'@codaco/fresco-ui': patch
'@codaco/architect': patch
'@codaco/background-creator': patch
---

Only one tooltip is shown at a time. Previously, when the pointer moved quickly along a toolbar, the tooltips of the controls that it had left stayed on the screen for a moment beside the new one.

In `@codaco/fresco-ui`, `RichTextEditor` and `AppUpdateIndicator` no longer render a `TooltipProvider` of their own. Render one `TooltipProvider` at the root of your app, so that a tooltip that opens closes any other tooltip on the page.
