---
'@codaco/interview': patch
'@codaco/architect': patch
'@codaco/interviewer': patch
'fresco': patch
---

The usage analytics for the Narrative interface now count a change to a preset only when someone makes one. Previously, the `narrative_preset_updated` event was also sent each time that a Narrative stage was opened, and again when switching to another preset restored the highlight, groups or links that had been changed. As a result, earlier totals for this event are too high.
