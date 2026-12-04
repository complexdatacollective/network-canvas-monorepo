---
'@codaco/protocol-review-worker': patch
---

The protocol reference given to the reviewing model lists the validation rules that schema 9 now accepts. The minimum and maximum value of a number attribute can be decimal numbers. A text attribute can require an email address (`email`) or require the answer to match a regular expression (`pattern`, with a hint and an error message that the participant reads). The reference says that Network Canvas reads the expression in Unicode mode, so that the model does not suggest an expression that is valid only outside Unicode mode, which would make the protocol invalid.
