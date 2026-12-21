---
'@codaco/shared-consts': major
---

**Breaking:** the input control definitions are removed. `inputControls`, the `InputControlDefinition` type and the twelve objects that `inputControls` contained (`textInput`, `textArea`, `numberInput`, `checkboxGroup`, `toggle`, `radioGroup`, `toggleButtonGroup`, `likertScale`, `visualAnalogScale`, `datePicker`, `relativeDatePicker` and `booleanChoice`) are no longer exported. Nothing in Network Canvas used them. Architect has its own names and descriptions for the input controls, which can be translated.
