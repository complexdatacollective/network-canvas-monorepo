import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testTypeId, testVariableId } from '../../../../__tests__/testIds';
import { TestProtocolLocalization } from '../../../__tests__/TestProtocolLocalization';
import BinSummary from '../BinSummary';

// Label resolution is `useNodeLabeller`'s and `useNodeLabel`'s job and needs
// the whole session store to exercise (BinSummary.encryption.test.tsx does).
// What BinSummary owns is which node it names, and how that label and the
// count of everything else are laid out relative to each other.
vi.mock('../../../Anonymisation/useNodeLabel', async () => {
  const { entityAttributesProperty: attributes } =
    await import('@codaco/shared-consts');
  const { testVariableId: variableId } =
    await import('../../../../__tests__/testIds');
  const labelNode = (node: NcNode) =>
    (node[attributes][variableId('name')] as string | undefined) ?? '';
  return {
    useNodeLabeller: () => labelNode,
    useNodeLabel: (node: NcNode | undefined) =>
      node === undefined ? undefined : labelNode(node),
    useNodeLabelEncryption: () => () => [],
  };
});

vi.mock('../../../Anonymisation/useDecryptionScope', () => ({
  useDecryptedOutcomes: () => () => undefined,
}));

const LONG_LABEL =
  'Aleksandra Konstantina Kowalczyk-Nowakowska de la Fuente y Villanueva';

const makeNode = (name: string, index: number): NcNode => ({
  [entityPrimaryKeyProperty]: `node-${index}`,
  [entityAttributesProperty]: { [testVariableId('name')]: name },
  type: testTypeId('person'),
});

const makeNodes = (count: number, firstLabel = LONG_LABEL) =>
  Array.from({ length: count }, (_, index) =>
    makeNode(index === 0 ? firstLabel : `Person ${index}`, index),
  );

describe('BinSummary', () => {
  it('keeps the count of the remaining nodes outside the label element', () => {
    render(<BinSummary nodes={makeNodes(4)} />);

    // The count is its own element, so clamping the label to a couple of lines
    // cannot take the count with it. Concatenating the two into one string
    // puts the count past the clamp, and the bin then reads as holding a
    // single person.
    const count = screen.getByText('+3');
    expect(count.textContent).toBe('+3');

    const label = screen.getByText(LONG_LABEL);
    expect(label).not.toBe(count);
    expect(label).not.toContainElement(count);
    expect(label.textContent).toBe(LONG_LABEL);
  });

  it('separates the label from the count in the text content', () => {
    render(<BinSummary nodes={makeNodes(4)} />);

    // Both spans are block-level, so the line break between them is layout
    // only. A space keeps a screen reader from running the name into the count.
    const paragraph = screen.getByText('+3').closest('p');
    expect(paragraph?.textContent).toBe(`${LONG_LABEL} +3`);
  });

  it('shows the count as a bare number for a single remaining node', () => {
    render(<BinSummary nodes={makeNodes(2)} />);

    expect(screen.getByText('+1')).toBeInTheDocument();
    expect(screen.queryByText(/other/)).not.toBeInTheDocument();
  });

  it('shows no count when the bin holds one node', () => {
    render(<BinSummary nodes={makeNodes(1)} />);

    expect(screen.getByText(LONG_LABEL)).toBeInTheDocument();
    expect(screen.queryByText(/^\+/)).not.toBeInTheDocument();
  });

  it('counts the others in the digits of the language the protocol is read in', () => {
    render(
      <TestProtocolLocalization
        localization={{ defaultLocale: 'ar-EG', locales: ['ar-EG'] }}
      >
        <BinSummary nodes={makeNodes(4, 'أمل')} />
      </TestProtocolLocalization>,
    );

    const count = screen.getByText('أمل').nextElementSibling;
    expect(count?.textContent).toMatch(/\+٣$/);
  });

  it('names the first node whose label is not blank and counts every other node', () => {
    render(
      <BinSummary
        nodes={[makeNode('', 0), makeNode('Ada', 1), makeNode('Bea', 2)]}
      />,
    );

    // Three people: one is named, so the other two are counted. Naming no one
    // and showing "+2" would read as a bin of two.
    const paragraph = screen.getByText('Ada').closest('p');
    expect(paragraph?.textContent).toBe('Ada +2');
  });

  it('shows the total with no sign when no node in the bin has a label', () => {
    render(<BinSummary nodes={[makeNode('', 0), makeNode('  ', 1)]} />);

    const count = screen.getByText('2');
    expect(count.closest('p')?.textContent).toBe('2');
    expect(screen.queryByText(/\+/)).not.toBeInTheDocument();
  });
});
