'use client';
import { type Ref, useMemo } from 'react';

import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { NcNode } from '@codaco/shared-consts';

import { useContentFormat } from '../../../localization/useContentFormat';
import { useDecryptedOutcomes } from '../../Anonymisation/useDecryptionScope';
import {
  useNodeLabel,
  useNodeLabelEncryption,
  useNodeLabeller,
} from '../../Anonymisation/useNodeLabel';

type BinSummaryProps = {
  nodes: NcNode[];
  /**
   * The text element itself, which lays out at its natural height even while
   * the bin is holding its container at zero. Callers measuring how much room
   * the summary needs have to read it here.
   */
  ref?: Ref<HTMLParagraphElement>;
};

/**
 * The first node in the bin whose label is not blank. A Label can come out
 * blank (§7.7), and a count shown beside no name reads as the bin's total, so
 * the summary names the first node that has a label and counts the rest.
 *
 * Choosing reads every node's label but never asks for the passphrase; the
 * label shown is then read with `useNodeLabel`, which does ask, and reports an
 * answer that can never be read.
 */
function useFirstLabelledNode(nodes: NcNode[]): NcNode | undefined {
  const labelEncryption = useNodeLabelEncryption();
  const encryptedLabels = useMemo(
    () => nodes.flatMap((node) => labelEncryption(node)),
    [nodes, labelEncryption],
  );
  const labelNode = useNodeLabeller(useDecryptedOutcomes(encryptedLabels));
  return nodes.find((node) => labelNode(node).trim() !== '');
}

const BinSummary = ({ nodes, ref }: BinSummaryProps) => {
  // Shown beside a participant's name, so in the protocol's digits.
  const contentFormat = useContentFormat();
  const labelledNode = useFirstLabelledNode(nodes);
  const label = useNodeLabel(labelledNode);

  // With no name to show, the count is the bin's total rather than how many
  // more there are than the person shown.
  if (label === undefined) {
    return (
      <Paragraph ref={ref} margin="none" className="catbin-summary-text">
        <span className="rounded-full bg-current/15 px-1.5">
          {contentFormat.formatNumber(nodes.length)}
        </span>
      </Paragraph>
    );
  }

  const otherCount = nodes.length - 1;

  return (
    <Paragraph ref={ref} margin="none" className="catbin-summary-text">
      {/* The separate spans keep a long authored name from hiding the count. */}
      <span className="line-clamp-2">{label}</span>
      {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- A space, so the name and the count read as two words. */}{' '}
      {otherCount > 0 && (
        <span className="rounded-full bg-current/15 px-1.5">
          {contentFormat.formatSigned(otherCount)}
        </span>
      )}
    </Paragraph>
  );
};

export default BinSummary;
