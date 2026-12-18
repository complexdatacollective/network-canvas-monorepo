// The network file that the module saves into the record (nc_network) at
// each save point and when the interview finishes: the interview's session,
// as the export page and the reference export script read it. `finish` is
// null while the interview is in progress.
import type { InterviewExportInput } from '@codaco/network-exporters/input';

export type NetworkFile = {
  finish?: { outcome?: string } | null;
  /** The hash of the protocol version that the interview used (absent in files of earlier versions of the module). */
  progress?: { protocolHash?: string } | null;
  session: {
    id: string;
    startTime: string;
    finishTime: string | null;
    network: InterviewExportInput['network'];
  };
};

type FinishOutcome = NonNullable<InterviewExportInput['finishOutcome']>;
// The finish outcomes of the interview's Finish stage (protocol-validation
// does not export its list); typed so that a value it drops fails to compile.
const FINISH_OUTCOMES: readonly FinishOutcome[] = [
  'completed',
  'ineligible',
  'terminated',
];
export const isFinishOutcome = (
  value: string | null | undefined,
): value is FinishOutcome =>
  FINISH_OUTCOMES.some((outcome) => outcome === value);

/**
 * Network files saved before the module stored the session verbatim went
 * through PHP's json_decode/json_encode, which writes an empty object ({}) as
 * an empty array ([]). Only `attributes` can be an empty object in a network.
 */
const fix = <E extends { attributes: unknown }>(e: E): E =>
  Array.isArray(e.attributes) && e.attributes.length === 0
    ? { ...e, attributes: {} }
    : e;

export function repairEmptyObjects<N extends InterviewExportInput['network']>(
  network: N,
): N {
  return {
    ...network,
    ego: network.ego ? fix(network.ego) : network.ego,
    nodes: network.nodes.map(fix),
    edges: network.edges.map(fix),
  };
}
