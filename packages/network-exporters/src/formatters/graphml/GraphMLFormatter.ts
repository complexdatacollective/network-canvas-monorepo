import type { ExportOptions } from '../../options';
import type { ExportWarning } from '../../output';
import type { ExportFileNetwork } from '../../session/exportFile';
import graphMLGenerator from './createGraphML';
import type { LabelledProtocol } from './nodeLabel';

class GraphMLFormatter {
  network: ExportFileNetwork;
  protocol: LabelledProtocol;
  exportOptions: ExportOptions;
  reportWarning: (warning: ExportWarning) => void;

  constructor(
    network: ExportFileNetwork,
    protocol: LabelledProtocol,
    exportOptions: ExportOptions,
    reportWarning: (warning: ExportWarning) => void,
  ) {
    this.network = network;
    this.protocol = protocol;
    this.exportOptions = exportOptions;
    this.reportWarning = reportWarning;
  }

  writeToString(): Promise<string> {
    return graphMLGenerator(
      this.network,
      this.protocol,
      this.exportOptions,
      this.reportWarning,
    );
  }
}

export default GraphMLFormatter;
