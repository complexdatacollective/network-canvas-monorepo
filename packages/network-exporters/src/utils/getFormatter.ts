import { adjacencyMatrixBytes } from '../formatters/csv/adjacencyMatrix';
import { attributeListBytes } from '../formatters/csv/attributeList';
import { edgeListBytes } from '../formatters/csv/edgeList';
import { egoListBytes } from '../formatters/csv/egoList';
import { graphmlBytes } from '../formatters/graphml/graphmlReadable';
import type { ProtocolExportInput } from '../input';
import type { ExportFormat, ExportOptions } from '../options';
import type { ExportWarning } from '../output';
import type { ExportFileNetwork } from '../session/exportFile';

type FormatterBytes = (
  network: ExportFileNetwork,
  protocol: ProtocolExportInput,
  options: ExportOptions,
  reportWarning: (warning: ExportWarning) => void,
) => AsyncIterable<Uint8Array>;

export function getFormatter(format: ExportFormat): FormatterBytes {
  switch (format) {
    case 'graphml':
      return graphmlBytes;
    case 'attributeList':
      return (network, protocol, options, reportWarning) =>
        attributeListBytes(network, protocol.codebook, options, reportWarning);
    case 'edgeList':
      return (network, protocol, options, reportWarning) =>
        edgeListBytes(network, protocol.codebook, options, reportWarning);
    case 'ego':
      return (network, protocol, options, reportWarning) =>
        egoListBytes(network, protocol.codebook, options, reportWarning);
    case 'adjacencyMatrix':
      return (network, protocol, options) =>
        adjacencyMatrixBytes(network, protocol.codebook, options);
    default: {
      const unhandled: never = format;
      throw new Error('Unhandled export format', { cause: unhandled });
    }
  }
}
