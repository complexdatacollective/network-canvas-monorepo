---
'@codaco/protocol-validation': major
'@codaco/network-query': minor
'@codaco/interview': minor
'@codaco/protocol-utilities': minor
'@codaco/architect': minor
'@codaco/interviewer': minor
'fresco': minor
---

In schema 9, sort rules can sort nodes by dynamic attributes and functions, and the `*` option is now the contextual attribute **Existing order**.

**Sorting in Architect.** Each sort rule has a **Sort by** control. Under **All node types**, it lists the contextual attributes **Node type** (where a stage shows several node types), **Existing order** and **Node number**. It then lists the attributes and dynamic attributes of each node type, and then the functions. **Existing order** sorts nodes by the order in which they were added to the interview, and the cards of a roster by the order of the rows in the data file. It replaces the `*` option and **Order of nomination**. The cards of a roster can be sorted by an attribute that a column of the data file is mapped to, or by **Existing order**. A dynamic attribute or a function that reads the answer to an encrypted attribute cannot be used to sort. The printable summary shows the sort rules of each prompt, including rules by functions and dynamic attributes. Protocols that are upgraded from schema 8 keep their sort rules, and each rule by `*` becomes a rule by **Existing order**.

**Corrections to the order of nodes.** Two orders that participants see can change:

- When several nodes have no answer to the text, date or ordinal attribute that a sort rule uses, the next sort rule now decides their order. Before, the next rule could be ignored for these nodes.
- On a stage whose filter matches nodes that meet any one of its rules, **Existing order** now gives the order in which the nodes were added. The `*` option gave the order in which the filter found them.

**Reviews by your own model.** The reference that Architect gives to a model that you provide for a protocol review describes sort rules by dynamic attributes and functions.

- `@codaco/protocol-validation`: **Breaking:** the constant `NOMINATION_ORDER_SORT_KEY` is removed, and a schema 9 sort rule with `property: '*'` is refused. A sort rule can instead be `{ id, function, direction }`, where `function` is the id of an entry in the stage's `functions`, or `{ id, contextual, direction }`, where `contextual` is `existingOrder` or `nodeNumber`, or `{ id, contextual: 'nodeType', order }`, where `order` lists node types. `SORT_SITES` says what the sort rules in each place can use, and `sortSiteAllowsFunction` applies it to one function. `stageSortRulesOf` lists every sort rule of a stage, `isStoredFunctionSortRule` recognizes a sort rule by a function, and `functionNamesInSortRules` lists the functions that sort rules name.
- `@codaco/network-query`: `functionReading` gives the result of a function for one node, and `dynamicAttributeReading` is now also exported from the root entry point.
- `@codaco/protocol-utilities`: a sort rule given to `SyntheticInterview` can name a function, as `{ function, direction }`, or a contextual attribute, as `{ contextual, direction }`. It no longer accepts `*`.
