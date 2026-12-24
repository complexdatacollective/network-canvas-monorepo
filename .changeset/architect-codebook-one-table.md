---
'@codaco/architect': minor
---

The Codebook page has a new layout. The participant, the node types, the edge types and the layouts are sections of one table, which shows the type, the options, the validation rules and the uses of every attribute. A list of the sections beside the table moves to a section when you click it, and creates node types and edge types. The search now finds the options of attributes as well as names, and both the search and **Show unused only** are kept when you open a stage and come back.

You now edit an attribute in its own row. Clicking a row opens its name, type, options and other settings, together with its validation rules and links to the stages that use it. Architect asks "Discard your changes?" before it closes a row that has unsaved changes. The type of an attribute can be changed only while nothing uses the attribute.

Dynamic attributes, including the label of each node type, are now rows of the table like other attributes. An unused dynamic attribute counts as unused on the page and in the warning in the navigation bar.

When something is in use, the page now says what to remove before it can be deleted, instead of showing a delete button that cannot be used. Network files are no longer listed on the Codebook page. They are on the Resources page, where you can preview and download them.
