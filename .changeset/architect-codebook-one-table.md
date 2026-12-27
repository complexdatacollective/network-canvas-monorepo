---
'@codaco/architect': minor
---

The Codebook page has a new layout. The ego, the node types, the edge types, the interview and the layouts are sections of one table, which shows the validation rules and the uses of every attribute. The color and the icon beside the name of an attribute show its type. The attributes of each section are in alphabetical order, and the table can no longer be sorted by another column. The layouts are the rows of one section, and each row says which node types the layout is applied to. **Add layout** creates a layout before any stage uses it. The heading of each type says how many stages use it, and lists them when you click those words or hold the pointer over them. A list of the sections beside the table moves to a section when you click it, and creates node types and edge types. The search now finds the options of attributes as well as names, and shows the option that it found, and both the search and **Show unused only** are kept when you open a stage and come back.

You now edit an attribute in its own row. Clicking a row opens its name, type, options and other settings, together with its validation rules and links to the stages that use it. Architect asks "Discard your changes?" before it closes a row that has unsaved changes. The type of an attribute can be changed only while nothing uses the attribute.

The Label of a node type is the first row of its section, and dynamic attributes are rows of the table like other attributes. An unused dynamic attribute counts as unused on the page and in the warning in the navigation bar.

When something is in use, the page now says what to remove before it can be deleted. For a node type or an edge type, hold the pointer over its delete button. Network files are no longer listed on the Codebook page. They are on the Resources page, where you can preview and download them.
