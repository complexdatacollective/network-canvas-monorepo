---
'@codaco/interview': major
'@codaco/architect': minor
'@codaco/interviewer': minor
'fresco': minor
---

Encrypted attributes are no longer an experimental feature. The Anonymisation
interface, which asks a participant for a passphrase and encrypts the
attributes you choose so that researchers can't read them, is now always
available when you add a stage in Architect. It no longer has to be switched
on for each protocol from Architect's Experimental features page.

In interviews, an attribute marked as encrypted is now always encrypted.
Migrating a protocol to schema 9 keeps each attribute working as it did: if a
protocol marked attributes as encrypted but had the experimental feature
switched off, the migration unmarks them, so they go on being collected
without encryption.

Encrypted answers are now protected in a new way:

- Each interview has one encryption key, made from the participant's
  passphrase with PBKDF2-SHA256 (600,000 iterations, with a salt derived from
  the interview's id) and used with AES-256-GCM. The key is made once when the
  passphrase is chosen and once each time it is entered again, and is only
  ever held in memory: it is never saved, synced or exported. Nothing else
  about the key is stored either: no salt, and no value for checking a
  passphrase against.
- A passphrase entered again is accepted only if its key decrypts an answer
  the interview has already encrypted, so a mistyped passphrase is turned
  away at once instead of failing later. Until an answer has been encrypted,
  there is nothing a passphrase could be wrong about, and the passphrase
  entered becomes the interview's.
- Each answer is bound to the person and the question it belongs to, so an
  encrypted answer copied anywhere else can't be read, and it is padded so
  that its length reveals less about it.
- A participant now confirms the passphrase when choosing it. Entering it
  again only checks it. A minimum length set on the Anonymisation stage
  applies even if it is shorter than 8. Without one, the passphrase must be
  at least 8 characters long, or as long as the stage's maximum when that is
  shorter. Architect shows the minimum that applies where you set the lengths.
- The passphrase stage now says whether the passphrase was set, accepted, or
  had already been entered. Password managers are asked not to fill in or
  save it, and when a passphrase is turned away the cursor goes back to the
  field so it can be typed again.
- While a passphrase is being checked, the interview says so and the button
  can't be pressed twice.
- The passphrase prompt now says that a forgotten passphrase can't be
  recovered, instead of suggesting someone can help.
- The passphrase prompt now also appears when the navigation runs along the
  bottom of the screen, and a notice that answers are protected brings it
  up. Password managers are asked to stay out of it too, and it can't be
  closed while it checks a passphrase. It starts empty each time it opens,
  even when it is opened again as it closes.
- Before the passphrase is entered, every form still opens, including the
  forms for editing a person in a name generator, the Network Composer and a
  family pedigree. Each protected answer is shown as a disabled password
  field: it shows dots when the question has been answered, and is empty when
  it has not. The participant can change the other answers, and saving the
  form never changes or clears a protected answer. A form shown over the
  screen offers the passphrase itself while it shows a protected answer.
  Adding a person still waits for the passphrase.
- Next and Back still work on a form that shows protected answers, and a
  screen on which every question is protected can be passed. When a
  question's rule compares its answer with a protected answer, the answer is
  shown as not valid until the passphrase is entered, unless the question is
  left empty. The other questions on the same form are checked as usual.
- The passphrase prompt explains how to keep a passphrase safe only while a
  new one is being chosen. When a passphrase chosen earlier is entered, it
  says that some answers are protected by it.
- Back can't be pressed at the start of the interview, even after moving
  forwards and back again within the first stage.
- An answer that can't be read is shown as "Answer unavailable" rather than
  asking for the passphrase again. Saving a form keeps such an answer instead
  of clearing it, and the participant can replace it with a new one.
- Whether an answer is read as encrypted follows how it was saved, not the
  protocol's current setting.
- A validation rule that compares an answer with protected ones, such as
  "must be different from" or "must be unique", uses the decrypted answers.
  While the passphrase hasn't been entered, the check asks for it instead of
  passing or comparing with encrypted text. When that keeps the answers in a
  form, or in the Network Composer's side panel, from being saved, the
  warning before discarding them says to enter the passphrase rather than
  that they are invalid. A check that waits for the answers to be decrypted
  compares with them as they are once it is done, so someone added or
  changed meanwhile, such as a person put back by an undo, is compared too.
- A form shown over the screen, such as the add-a-person form, the "Other"
  question of a categorical bin, or a family pedigree's person forms, now
  offers the passphrase itself when one of its rules needs it, because the
  prompt in the navigation can't be reached while the form is open. A rule
  asks for the passphrase only when it reads a protected answer: a new
  person's form no longer asks for it to check the new person's own answers,
  which aren't saved yet.
- A protected name is shown decrypted in a person's label and in the "Other"
  prompt of a categorical bin. While it is still being decrypted, the label
  shows the lock, as it does before the passphrase is entered.
- A list sorted by a protected answer, such as a name, is sorted by the
  decrypted answers once the passphrase has been entered. Until then, and
  when an answer can't be read, the list ignores that sort rule and keeps the
  order its other rules give it, so the order never hints at what the answers
  say. A one-to-many dyad census, which shows people one at a time, keeps the
  order each prompt began with until the stage is left, so entering the
  passphrase part-way never skips or repeats anyone. When the passphrase has
  already been entered, it waits for the decrypted answers before showing
  anyone.
- Typing a letter to move through a list of people finds them by their
  decrypted names once the passphrase has been entered. Until then, typing
  never finds anyone by a protected name. A name that can't be read is found
  by "Answer unavailable", and a person without a name by the name of their
  type, as each is shown.
- The add-a-person form can't be closed or submitted twice while it saves.
  A family pedigree is saved all at once or not at all, and a relationship
  that can't be saved is reported rather than skipped. Choosing to keep
  editing while it is being saved saves none of it, so finalizing it again
  saves each relative once.
- Going back from the first person or relationship in a form now saves the
  answers, or asks before discarding answers that can't be saved, as going
  back from any other person does. Leaving a Network Composer stage saves a
  change in its side panel that hadn't been saved yet, and asks before
  discarding one that is invalid or couldn't be saved. Closing the side panel,
  tapping another person, relationship or the background, choosing another
  tool or selecting with the lasso now does the same, so a change made just
  before is no longer lost, and keeping a change keeps the panel open on it.
  Deleting the person or relationship discards its change without asking, and
  closing the panel after an undo keeps the answer the undo put back.
- Leaving a stage, moving to the next or previous question on a stage (or to
  the next person on the map), finishing or closing the interview waits for
  answers still being encrypted, so they are kept and the next stage is
  chosen with them. When one of them can't be saved, the participant stays
  where they are and the interview isn't finished or closed, so they see why
  and can try again. The confirmations to finish and to close the interview
  stay open while they wait, and cancelling either one keeps the interview
  open.
- A name entered in the quick-add field of a name generator or the Network
  Composer counts as being saved from the moment Enter is pressed, while it is
  still being checked, so leaving the stage waits for it too. The field stays
  open, with the name in it, until the person is added or the name is refused,
  so a refusal is shown where the name was entered.
- An area picked on the map is highlighted once it is saved, so a pick that
  couldn't be saved, such as a protected location picked before the
  passphrase was entered, no longer looks chosen. The map highlights only the
  location saved for the person shown, even when moving on while it is still
  loading.
- Answers changed one after another in the Network Composer's side panel, and
  locations picked one after another on the map, are saved in the order they
  were made, so an earlier answer that takes longer to encrypt can't be saved
  last and replace a later one.
- The summary of the family that a family pedigree saves alongside the
  interview names a relative whose name is protected by their relationship
  alone, so a protected name never reaches it, even inside another
  relative's label, such as "Rosa's Parent".

Skip logic and filters are checked without the participant's passphrase, so a
rule that compared the answers to an encrypted attribute only ever compared
its encrypted text. A rule that only checks whether an encrypted attribute is
answered still works. When you build skip logic, a stage filter or a panel
filter, Architect offers an encrypted attribute only with "exists" and "does
not exist". A stored rule that compares one is marked, and
can't be saved until it is changed. Architect won't let you encrypt an
attribute while one of these rules compares its answers. Migrating a protocol
to schema 9 removes the comparing rules from skip logic, stage filters and
the filters of panels that list people already in the interview's network,
and keeps the other rules and the way in which they are combined. In a panel
that lists people from an external data file, it removes every rule about an
encrypted attribute, including rules that check whether it is answered,
because no column of the file can be stored in an encrypted attribute. A
filter left with no rules is removed, so it no longer limits whom its stage or
panel shows. Skip logic left with no rules is removed, so its stage is always
shown, and a stage shown only when a removed rule matched may never have
appeared before.

The `@codaco/interview` package can't read answers that the experimental
feature encrypted in schema 8, and a forgotten passphrase still can't be
recovered. An interview with such answers still opens, syncs and exports in
it: its old encrypted answers show as "Answer unavailable" and export as
`ENCRYPTED`, and if the participant continues, they choose a new passphrase
that protects the answers they give from then on. Fresco and Interviewer run
schema 8 protocols and their interviews as schema 8, where these answers can
still be read with the right passphrase.

In a one-to-many dyad census that takes people out of the list once they have
been considered, going back to an earlier prompt now resumes on the last
person that prompt showed, rather than on one it never shows on the way
forward.

For hosts of `@codaco/interview`: `ProtocolPayload.experiments` no longer has
`encryptedVariables`, because an attribute marked as encrypted is always
encrypted. The interview's key is derived from the passphrase and the
session's `id`, so a host must keep a session's id unchanged for as long as it
stores the session: under another id, its encrypted answers can no longer be
read. Encrypted values' metadata is now `{ iv }`, and schema 8's
`{ iv, salt }` is still accepted. Redux DevTools and
the interview's action logger now connect only when the host passes
`flags.isDevelopment`, and both show encrypted answers redacted.
