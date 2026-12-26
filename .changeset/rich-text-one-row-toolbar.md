---
'@codaco/fresco-ui': minor
'@codaco/architect': minor
---

The toolbar of the rich text editor is simpler, and always fits on one row.

- One list offers the style of the line: a paragraph, or each level of heading. It replaces a button for each heading. Bullet lists and numbered lists also share one button.
- **Insert** opens a menu of what can be added to the text, in three groups: an attribute, conditional text, a conditional section or a form field; an image, audio, video or a horizontal line; and an emoji. Each item has a description of what it is for. The menu lists only what the text can contain. Typing `{` still opens the list of attributes at the cursor.
- Type `/` at the start of a line or after a space to open the same menu at the cursor. Type part of a name to filter the menu, and press Enter to add the highlighted item.
- In a narrow editor, a **More** button opens a menu of the controls that do not fit.
- The toolbar stays in view while you scroll through a long page or form.
- Every control has a tooltip that shows its name and its keyboard shortcut. When a control cannot be used, the tooltip gives the reason.
- An image or another block is added after the line that contains the cursor. If the cursor is in the question or hint of a field, a new field or another block is added below that field.
- The Tab key reaches the toolbar before the text, and screen readers announce the name of the field that each toolbar belongs to.

In `@codaco/fresco-ui`, the toolbar of `RichTextEditor` is now the first child of the field, before the text. Update any style that selects the text as the first child. While a list is open at the cursor, the field has the attribute that is exported as `RICH_TEXT_CARET_LIST`, so that a host with its own use for Enter, Tab, Escape or the arrow keys can leave those keys to the list.
