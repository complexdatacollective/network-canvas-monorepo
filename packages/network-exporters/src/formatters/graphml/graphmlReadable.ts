import type { ExportOptions } from '../../options';
import type { ExportWarning } from '../../output';
import type { ExportFileNetwork } from '../../session/exportFile';
import GraphMLFormatter from './GraphMLFormatter';
import type { LabelledProtocol } from './nodeLabel';

const encoder = new TextEncoder();

export async function* graphmlBytes(
  network: ExportFileNetwork,
  protocol: LabelledProtocol,
  exportOptions: ExportOptions,
  reportWarning: (warning: ExportWarning) => void,
): AsyncIterable<Uint8Array> {
  const formatter = new GraphMLFormatter(
    network,
    protocol,
    exportOptions,
    reportWarning,
  );
  const xml = await formatter.writeToString();
  yield encoder.encode(xml);
}
