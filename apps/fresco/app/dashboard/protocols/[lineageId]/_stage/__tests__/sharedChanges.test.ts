import { describe, expect, it } from 'vitest';

import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { fixtureProtocol } from '@codaco/protocol-builder/testing/protocolFixture';

import { isSharedChangedTwice } from '../sharedChanges';

const protocol = fixtureProtocol();
const [typeId = '', person] =
  Object.entries(protocol.codebook.node ?? {})[0] ?? [];
if (person === undefined) throw new Error('The fixture has no node type');

const renamedByMe = {
  interfaceText: [],
  codebook: {
    [sectionId({ kind: 'codebookNode', typeId })]: {
      base: person,
      edited: { ...person, name: 'Mine' },
    },
  },
};
const withType = (changes: Partial<typeof person>) => ({
  ...protocol,
  codebook: {
    ...protocol.codebook,
    node: { ...protocol.codebook.node, [typeId]: { ...person, ...changes } },
  },
});

describe('changes to a node type in an unsaved stage', () => {
  it.each([
    ['nobody else changed the type', {}, false],
    [
      'another person changed something else',
      { color: 'node-color-seq-8' },
      false,
    ],
    ['another person made the same change', { name: 'Mine' }, false],
    ['another person changed the same thing', { name: 'Theirs' }, true],
  ] as const)('when %s', (_case, theirs, expected) => {
    expect(
      isSharedChangedTwice(
        renamedByMe,
        withType(theirs),
        protocol.interfaceText,
      ),
    ).toBe(expected);
  });
});
