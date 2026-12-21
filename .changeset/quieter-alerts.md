---
'@codaco/fresco-ui': major
'@codaco/tailwind-config': minor
'@codaco/architect': minor
'@codaco/interviewer': minor
'fresco': minor
---

Alerts in Architect, in the Interviewer and Fresco dashboards, and on the documentation site are quieter. An alert now has a light tint of its colour, a slightly darker line along its bottom edge, a smaller icon and a title in sentence case. The icons keep their illustrations in new colours. Each kind of alert has its own short animation that plays when the alert first comes into view, in Architect and during an interview alike. Nothing moves when reduced motion is turned on. Alerts during an interview keep their solid colours and their titles in capital letters. In Interviewer, the notice that appears while you review a finished interview now has the same solid look as the other alerts during an interview.

Breaking: `Alert` no longer accepts the `appearance` prop. The tinted look that `appearance="soft"` gave is now the look of every alert outside the interview theme, so remove the prop. The default theme defines a new `--alert-tint` variable for the strength of the tint.
