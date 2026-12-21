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

- A condition can have a participant rule (`{ type: 'participant', id, options: { is } }`), which asks whether the node that it is about is the participant. It is allowed only in the text, questions and hints of a Family Pedigree person form, and it chooses wording without being shown.
- Exports `dynamicValueParticipantRolesAt`.

**Interview runtime (`@codaco/interview`)**

- The Family Pedigree person form tells its questions whether the person is
  the participant, so the right version shows. `useProtocolForm` takes
  `isParticipant` for this.
- When the participant leaves a Family Pedigree stage, "You" is saved as the
  name of their own node, in the participant's language, unless the node
  already has a name. It is saved and encrypted in the same way as the
  labels of unnamed relatives.

**Architect**

- In a Family Pedigree person form, the rules of inline logic or of a logic
  block can include a rule about the node with the rule type
  **Participant**. Depending on its setting, the rule matches the
  participant, or everyone else. A rule with the rule type **Attribute** can
  still use the participant marker attribute.
- The CEGRM template's living-status and birth-year questions use a
  **Participant** rule in place of the participant marker attribute.
