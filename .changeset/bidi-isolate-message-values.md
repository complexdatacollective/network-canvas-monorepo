---
'@codaco/app-i18n': minor
'@codaco/shared-consts': minor
'@codaco/interview': patch
'@codaco/architect': patch
'@codaco/interviewer': patch
'fresco': patch
---

Names and other text placed inside a sentence now keep their place in it when
the two run in different directions. In Arabic, a Latin name that ends in
punctuation or a number ("team-b!", "Wave 2") no longer has its punctuation
moved to the wrong end or swaps places with a nearby number; in English, an
Arabic or Hebrew name no longer pulls the words beside it out of order. This
covers the interface's own messages in every app and the protocol's messages
in the interview. Each name in a list also keeps its own direction: in
English, an Arabic name in a list doesn't pull the commas and "and" of the
list into right-to-left order, and in Arabic, an English name in a list keeps
its punctuation at its own end. Lists in Spanish still use "e" and "u" before
the names that need them, as in "Ana e Isabel". English text with English
names is unchanged.

`createAppIntl` and `AppI18nProvider` wrap each text value in Unicode
directional isolates when the sentence is right to left, or when the value
contains right-to-left text; numbers, dates and rich-text values are left
alone. A value that has no character with a direction of its own (a number
written as text, or a message made only of other values) is isolated in the
direction of the sentence, with a right-to-left isolate (U+2067) or a
left-to-right isolate (U+2066), because a first-strong isolate (U+2068) would
show it from left to right whatever the direction of the sentence. Text that
is already isolated is not isolated again. `formatList` and
`formatListToParts` isolate each string item in the same way, and so do the
lists in an encoded message error. The words that join a list are chosen from
the items as they are read, without their isolates, so Spanish still writes
"e" before "Isabel". `formatListItems` (in `@codaco/app-i18n/messages`) and
`formatListNodes` (in `@codaco/app-i18n/react`) format a list of strings and
then draw each item in its own way, such as in quotation marks or as an
element, and `formatListParts` returns the parts for other uses.
`listPartsByItem` gives the parts of any formatted list with the index of the
item that each element part stands for. All of these keep an empty item in its
own place, although `Intl.ListFormat` gives it no part. An item of a
list in an encoded message error may be `{ messageError, words }`, where
`words` are the words that the item is read as when the list is formatted. `createAppIntl` takes an optional `direction`, which
defaults to the locale's own, and the formatter that it makes has a
`direction`, which the exported `IntlShape` type includes.
`@codaco/app-i18n/messages` exports the isolation helpers
(`isolateArguments`, `isolatedArgumentNames`, which returns each name with the
isolate that opens its value, `withoutIsolates`, `isolatedText`,
`isolatedInPlaceOf`, which gives a stand-in, such as a marker, the isolate that
the text that it stands for would be given, `LEFT_TO_RIGHT_ISOLATE` and `RIGHT_TO_LEFT_ISOLATE`), and
`isolateDirection(value, direction)`, which gives the `dir` (`auto`, `rtl` or
`ltr`) for an element that shows a value or a list item inside a sentence, so
that the element is laid out in the same direction as the isolate that
`isolatedText` would open. `@codaco/shared-consts` exports `textDirectionOf`,
the direction a language tag is written in.
