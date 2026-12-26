import type { InterviewValues } from '@codaco/network-query/label-reading';
import { protocolName, sessionProperty } from '@codaco/shared-consts';

import type { SessionVariables } from '../input';

/**
 * The interview's ID and the protocol's name, as a dynamic attribute or a Label
 * reads them in an export. The language of the interview is left out: it can
 * change during the interview and is not saved, and no definition in the codebook
 * can read it.
 */
export const exportedInterviewValues = (
  variables: Pick<
    SessionVariables,
    typeof sessionProperty | typeof protocolName
  >,
): InterviewValues => ({
  interviewId: variables[sessionProperty],
  protocolName: variables[protocolName],
});
