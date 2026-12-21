---
'@codaco/app-i18n': minor
---

`checkFullLocale` and `checkOverrideLocale` in `@codaco/app-i18n/catalog-guards` now return a `LocaleCheck`, `{ problems, pending }`, instead of a list of strings. `problems` are defects in a committed catalog: a blank translation, ICU that does not parse, a current translation whose arguments do not match its English, or a record for a message that has no translation. `pending` is translation work that has not been done yet: a missing translation, a translation of older English, a translation with no record of its English, or a translation of a message that no longer exists.

Pass the result to the new `blockingIssues` to get the list that a test asserts is empty. It contains the problems, and also the pending work when the environment variable `REQUIRE_COMPLETE_TRANSLATIONS` is `true` (`completeTranslationsRequired`). A project can then accept English-only changes on ordinary pull requests and require complete translations before a release.
