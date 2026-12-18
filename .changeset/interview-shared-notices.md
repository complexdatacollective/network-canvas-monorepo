---
'@codaco/interview': minor
'@codaco/architect': minor
'@codaco/interviewer': minor
'fresco': minor
---

Messages to the participant during an interview have one look: a rounded panel with a coloured icon, the message and a close button. A message about the whole screen appears at the top of the screen. When there are several, the newest is in front of the others. It can be closed with its close button, or swiped away up, left or right. A message about moving on, such as asking the participant to name more people or to place everyone before they continue, appears next to the Next button and points at it. It closes when its reason has gone, or with its close button.

- The request to enter the passphrase is one of these messages. Clicking it opens the passphrase dialog. Closing it shows the key button next to Exit, and moves focus to that button. The request appears again only when the participant tries to see or change an answer that the passphrase protects.
- On the Anonymisation stage, the message that the passphrase was accepted appears at the top of the screen instead of in place of the form. Architect's walkthrough of the stage shows it there too.
- While the passphrase has not been entered, a stage does not let the participant do anything that would save a protected answer. For example, a Categorical Bin whose "other" answer is protected does not take anyone into its "other" bin, and a stage whose people are named by a protected answer does not let them be placed. Before, the stage refused the action with a message.
- If an answer cannot be saved, or the interview cannot be finished, a dialog says so. This replaces the messages that said that an answer could not be saved.
