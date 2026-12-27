---
'@codaco/interview': minor
'@codaco/architect': minor
'@codaco/interviewer': minor
'fresco': minor
---

A question on a Family Pedigree stage's person form can be worded for the
participant when it is about them: "Are you still living?" for the
participant, and "Is this person still living?" for everyone else in their
family.

A rule that the stage's participant marker attribute is true chooses the
version for the participant.

**Interview runtime (`@codaco/interview`)**

- When the participant leaves a Family Pedigree stage, "You" is saved as the
  name of their own node, in the participant's language, unless the node
  already has a name. It is saved and encrypted in the same way as the
  labels of unnamed relatives.

**Architect**

- The CEGRM template's living-status and birth-year questions have one version
  for the participant and another for each relative.
