import { adjacencyMatrixBytes } from '../formatters/csv/adjacencyMatrix';
import { attributeListBytes } from '../formatters/csv/attributeList';
import { edgeListBytes } from '../formatters/csv/edgeList';
import { egoListBytes } from '../formatters/csv/egoList';
import { graphmlBytes } from '../formatters/graphml/graphmlReadable';
import type { ProtocolExportInput, ExportCodebook } from '../input';
import type { ExportFormat, ExportOptions } from '../options';
import type { ExportWarning } from '../output';
import type { ExportFileNetwork } from '../session/exportFile';

type FormatterBytes = (
  network: ExportFileNetwork,
  protocol: ProtocolExportInput,
  options: ExportOptions,
  reportWarning: (warning: ExportWarning) => void,
) => AsyncIterable<Uint8Array>;

/**
 * The codebook as the formatters read it: with each layout's node types, so
 * that a node type has columns for every layout a stage sets for it.
 */
const exportCodebook = (protocol: ProtocolExportInput): ExportCodebook => ({
  ...protocol.codebook,
  layoutNodeTypes: protocol.layoutNodeTypes,
});

export function getFormatter(format: ExportFormat): FormatterBytes {
  switch (format) {
    case 'graphml':
      return (network, protocol, options, reportWarning) =>
        graphmlBytes(
          network,
          { ...protocol, codebook: exportCodebook(protocol) },
          options,
          reportWarning,
        );
    case 'attributeList':
      return (network, protocol, options, reportWarning) =>
        attributeListBytes(
          network,
          exportCodebook(protocol),
          options,
          reportWarning,
        );
    case 'edgeList':
      return (network, protocol, options, reportWarning) =>
        edgeListBytes(
          network,
          exportCodebook(protocol),
          options,
          reportWarning,
        );
    case 'ego':
      return (network, protocol, options, reportWarning) =>
        egoListBytes(network, exportCodebook(protocol), options, reportWarning);
    case 'adjacencyMatrix':
      return (network, protocol, options) =>
        adjacencyMatrixBytes(network, exportCodebook(protocol), options);
    default: {
      const unhandled: never = format;
      throw new Error('Unhandled export format', { cause: unhandled });
    }
  }
}
