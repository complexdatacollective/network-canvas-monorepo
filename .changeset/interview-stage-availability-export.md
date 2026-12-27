---
'@codaco/interview': minor
'@codaco/architect': patch
'@codaco/interviewer': patch
'fresco': patch
---

The new `@codaco/interview/stage-availability` entry point exports `buildStageAvailabilityMap`, which tells a host which stages are passed over during an interview with a given network, without loading the interview's React code. `buildStageAvailabilityMap(protocol, network, today, interviewValues)` takes the protocol's `stages` and `codebook`, today's date in the interview, which `interviewDate` gives, and the interview's ID, protocol name and language. The main entry point exports `interviewLanguageAtOpening`, which gives the language in which an interview opens in the same tab. The entry point also exports `interviewDate` and `getLastAvailableAuthoredStageIndex`.
