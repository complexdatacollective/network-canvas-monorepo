// What the page finds an element by: ids, what refers to them, and the names
// of fields and sections.
const IDENTITY =
  /^(?:id|for|name|form|aria-(?:label|labelledby|describedby|controls|owns|details|errormessage|activedescendant)|data-(?:field|owned|section)-.*)$/;

/**
 * A copy of `element` as it is drawn now, for showing what has already been
 * taken off the page while it animates out. It has no ids or names, so nothing
 * on the page finds it in place of the element itself. Draw it `inert`.
 */
export function pictureOf(element: Element): Node {
  const picture = element.cloneNode(true);
  if (!(picture instanceof Element)) return picture;

  // The browser copies what was typed or ticked, except in a select.
  const selects = element.querySelectorAll('select');
  picture.querySelectorAll('select').forEach((select, index) => {
    select.selectedIndex = selects[index]?.selectedIndex ?? -1;
  });

  for (const part of [picture, ...picture.querySelectorAll('*')]) {
    for (const name of part.getAttributeNames()) {
      if (IDENTITY.test(name)) part.removeAttribute(name);
    }
  }
  return picture;
}
