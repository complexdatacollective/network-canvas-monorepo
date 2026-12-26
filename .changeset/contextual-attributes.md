---
'@codaco/protocol-validation': minor
'@codaco/network-query': minor
'@codaco/interview': minor
'@codaco/network-exporters': minor
'@codaco/protocol-utilities': minor
'@codaco/architect': minor
'@codaco/interviewer': minor
'fresco': minor
---

In schema 9, a protocol can use contextual attributes: values that Network Canvas supplies, which you do not define. They are **Node type**, **Node number**, **Existing order**, **Interview ID**, **Protocol name**, **Interview language** and **Today’s date**. A contextual attribute has a type and no parameters, it is not in the codebook, and no answer can be recorded in it.

- **In text.** Strings can show the contextual attributes of the interview and, where they refer to a node, its node type and node number. Conditional text can have a case for each node type.
- **In rules.** Skip logic can test the contextual attributes of the interview. For example, a stage can be shown only when the interview is in Spanish. The filter of a stage or of a Narrative preset can test **Node number**, and the filter of a side panel that shows people already in the interview can test all of these. The rules of conditional text can also test **Node type**.
- **In sort rules.** Nodes can be sorted by **Node type**, **Existing order** and **Node number**, and the cards of a roster by **Existing order**.
- **In dynamic attributes and Labels.** These can use **Interview ID**, **Protocol name** and **Today’s date**, and those of a node type can use **Node number**. They cannot use **Interview language**, because it can change during the interview and is not saved with it.

In Architect's lists, contextual attributes come after the ordinary and dynamic attributes of the node or of the interview, and their pills have a small frame around a dot. A contextual attribute that cannot be used in a place is dimmed, and choosing it shows the reason. In built-in wording, the values that belong to that wording are listed first, under **This wording**, and the name of the stage's node type is now called **Stage’s node type**.

- `@codaco/protocol-validation`: `CONTEXTUAL_ATTRIBUTES` lists the contextual attributes. Text names them as `interviewId`, `protocolName`, `interviewLanguage`, `today`, `<role>_type` and `<role>_number`. A rule about one is `{ id, type: 'contextual', options: { attribute, operator, value } }`, where `attribute` is that name. `contextualRuleRefusal`, `contextualSortRefusal` and `definitionContextualRefusal` say why one cannot be used in a place.
- `@codaco/network-query`: `contextualAttributeReading` gives the value of a contextual attribute.
- `@codaco/interview`: skip logic, filters, sorting and text read the interview's ID, the name of the protocol and the language of the interview. The host does not need to pass anything new to `Shell`.
- `@codaco/network-exporters`: dynamic attributes and Labels in an export can use the interview ID and the protocol name.
- `@codaco/protocol-utilities`: `generateNetwork` accepts `interviewId` and `protocolName`, and `SyntheticInterview` accepts rules and sort rules about contextual attributes.
