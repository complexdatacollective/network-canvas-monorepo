---
'@codaco/protocol-validation': minor
'@codaco/protocol-utilities': minor
'@codaco/interview': minor
'@codaco/architect': minor
'@codaco/interviewer': minor
'fresco': minor
'@codaco/sample-protocol': patch
'@codaco/development-protocol': patch
---

A Name Generator for Roster Data stage now has a required panel title, the
heading above the people a participant can add, which the interview used to
show as built-in "Available to add" text. Researchers can change and translate
it like any other protocol text, in the **Roster configuration** section of the
stage editor, and Architect's protocol summary lists it. A new roster stage starts
with "Available to add" in each of the protocol's languages that Network Canvas
has wording for, and in English in a default language it has none for.
Architect fills it into a language added later, even where the researcher has
changed it in another language, and into a language the protocol's text is
corrected to where it is still Network Canvas's title. Upgrading a protocol from schema 8 gives each roster stage the
heading that participants have always seen, and the bundled sample and development
protocols carry it.
