---
'@codaco/interview': minor
'@codaco/architect': patch
'@codaco/interviewer': patch
'fresco': patch
---

The new `@codaco/interview/stage-availability` entry point exports `buildStageAvailabilityMap`, which tells a host which stages are passed over during an interview with a given network, without loading the interview's React code. `buildStageAvailabilityMap(protocol, network, today)` takes the protocol's `stages` and `codebook`, and today's date in the interview, which `interviewDate` gives. The entry point also exports `interviewDate` and `getLastAvailableAuthoredStageIndex`.
