---
'@codaco/protocol-validation': minor
'@codaco/interview': minor
'@codaco/architect': minor
'@codaco/interviewer': minor
'fresco': minor
---

A question on a Family Pedigree stage's person form can be worded for the
participant when it is about them: "Are you still living?" for the
participant, and "Is this person still living?" for everyone else in their
family.

**Protocols (`@codaco/protocol-validation`)**

- A condition can have a participant rule (`{ type: 'participant', id, options: { is } }`), which asks whether the node that it is about is the participant. It is allowed in the questions of a Family Pedigree person form and in a node type's Label and dynamic attributes, and it chooses wording without being shown.
- Exports `dynamicValueParticipantRolesAt`.

**Interview runtime (`@codaco/interview`)**

- The Family Pedigree person form tells its questions whether the person is
  the participant, so the right version shows. `useProtocolForm` takes
  `isParticipant` for this.

**Architect**

- In the rules of inline logic or a logic block in a Family Pedigree person
  form question, a rule about the node can have the rule type
  **Participant**, which matches the participant or everyone else. The
  participant marker attribute stays in the menu too.
- The CEGRM template's living-status and birth-year questions use it in
  place of the participant marker attribute.
