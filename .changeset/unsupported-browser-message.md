---
'@codaco/architect': patch
'@codaco/interviewer': patch
'@codaco/background-creator': patch
'fresco': patch
'@codaco/shared-consts': minor
---

Architect, Interviewer, Background Creator and Fresco now show a short message asking you to update your browser when it is too old to run them, instead of failing partway through loading. They work in Chrome and Edge 119 or later, Firefox 128 or later, and Safari 16.4 or later (iOS and iPadOS 16.4 or later on an iPhone or iPad). The message appears in your browser's language when Network Canvas has a translation for it.

`@codaco/shared-consts` exports `UNSUPPORTED_BROWSER_SCRIPT`, the browser check and message as the source of a classic script, along with the messages it shows (`UNSUPPORTED_BROWSER_MESSAGES`), the id of the element that shows them, and the attribute that makes it prefer the page's own language.
