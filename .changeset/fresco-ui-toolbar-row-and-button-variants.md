---
'@codaco/fresco-ui': minor
---

- `Button` has two new variants. `soft` draws dark text on a pale tint of the button's color, for a status such as a number of warnings. `gradient-outline` draws a gradient border around the button, to draw attention to a feature.
- `ToolbarButton` takes `trailingIcon`, which is drawn after the label, and `tooltip`, which says more about the control, such as why it is unavailable. `ToolbarGroup` takes `joined`, which draws its buttons as the parts of one button.
- `FeedbackDialog`'s `renderTrigger` can be a function that receives the icon and the label.
- `ProgressRing` takes `tone="current"`, which draws the ring in the color of the text around it.
