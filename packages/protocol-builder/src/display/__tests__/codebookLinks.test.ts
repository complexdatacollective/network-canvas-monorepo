import { expect, it } from 'vitest';

import {
  type CodebookLink,
  codebookLinkParams,
  readCodebookLink,
} from '../codebookLinks.ts';

it.each<CodebookLink>([
  { entity: 'ego' },
  { entity: 'ego', attribute: 'a1' },
  { entity: 'node', type: 'n1' },
  { entity: 'edge', type: 'e1', attribute: 'a2' },
])('reads back the link that it wrote: %o', (link) => {
  expect(readCodebookLink(codebookLinkParams(link))).toEqual(link);
});

it('reads no link from a type without its id, or from an unknown entity', () => {
  expect(readCodebookLink(new URLSearchParams('entity=node'))).toBeUndefined();
  expect(
    readCodebookLink(new URLSearchParams('entity=layout&type=x')),
  ).toBeUndefined();
});
