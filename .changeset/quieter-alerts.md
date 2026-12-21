---
'@codaco/fresco-ui': major
'@codaco/tailwind-config': minor
'@codaco/architect': minor
'@codaco/interviewer': minor
'fresco': minor
---

Alerts in Architect, in the Interviewer and Fresco dashboards, and on the documentation site are quieter. An alert now has a light tint of its colour, a slightly darker line along its bottom edge, a smaller icon and a title in sentence case. The icons keep their illustrations in new colours. Each kind of alert has its own short animation that plays when the alert first comes into view, in Architect and during an interview alike. Nothing moves when reduced motion is turned on. Alerts during an interview keep their solid colours and their titles in capital letters, with slightly smaller icons. In Interviewer, the notice that appears while you review a finished interview now has the same solid look as the other alerts during an interview. Warnings during an interview now have white text. Links in an alert take the alert's colour in Architect and the dashboards, and the alert's own text colour during an interview.

The banners across the top of Architect and Interviewer, such as the install banner and the notice that a protocol is open in another tab, now run the full width of the window with no border, and their text is kept to a readable line length. The notice that a protocol is open in another tab is now a warning. The smaller alerts in Architect's editors, in protocol review and in preview now have the same size as the other alerts.

Breaking: `Alert` no longer accepts the `appearance` prop. The tinted look that `appearance="soft"` gave is now the look of every alert outside the interview theme, so remove the prop. The default theme defines a new `--alert-tint` variable for the strength of the tint.

Breaking: `Alert` no longer accepts the `density` prop, and the compact density is gone. A banner across the full width of an app uses the new `fullWidth` prop, which removes the rounded corners, the border and the margins. The new `dismissible` prop adds a close button, which hides the alert and calls `onDismissed`; `dismissLabel` sets the button's accessible name. `StorageRiskBanner` now takes `onDismissed` in place of `onDismiss`.
