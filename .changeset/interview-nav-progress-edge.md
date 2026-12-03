---
'@codaco/interview': minor
'@codaco/fresco-ui': minor
'@codaco/architect': minor
'@codaco/interviewer': minor
'fresco': minor
---

The interview's navigation bar has a new layout. Progress is now a green line along the edge of the bar that faces the screen, instead of a track between the buttons. Back and Next sit together in one pill at the end of the bar, and Next is a filled button until it turns green. Where the list of screens can be opened, as in Architect's preview, a list button between Back and Next opens it, instead of the progress bar. The optional buttons (exit, text size, language and the passphrase key) sit together at the start of the bar as smaller filled buttons. On a screen too short or too narrow to fit every button at full size, such as a phone on its side, the buttons get smaller, down to the minimum target size of WCAG 2.2 AA, instead of running off the screen. In Interviewer, the hint under **Allow stage navigation** in Settings now says that the list button between the arrows opens the list of stages. The text size choice no longer opens against the edge of the screen, and the glow on Next when the participant can continue stays inside the bar. In `@codaco/fresco-ui`, `ProgressBar` accepts `tone="success"`.
