---
'@codaco/shared-consts': minor
'@codaco/interview': patch
'fresco': patch
'@codaco/interviewer': patch
'@codaco/architect': patch
---

Usage and error reports from interviews in Fresco and Interviewer, and from the analytics client that `@codaco/interview` creates, no longer include the time zone of the device, because it shows roughly where a participant is. `@codaco/shared-consts` exports `POSTHOG_LOCATION_PROPERTIES` and `POSTHOG_RESEARCHER_PAGE_HEADER` for this. Architect's own reports have not changed.
