import { builtInStageWording } from '../localized-string.ts';
import { NODE_TYPE_BINDING } from '../stage-wording/subject.ts';

/**
 * The words a bin stage shows about its completion gate, which Network Canvas
 * supplies (`stage-wording/bins.ts`). Shown only while the gate is on; a
 * stage that omits it shows Network Canvas's wording. It may show the name of
 * the stage's node type.
 */
export const binWording = {
  unplacedNodesNotice: builtInStageWording(NODE_TYPE_BINDING),
};
