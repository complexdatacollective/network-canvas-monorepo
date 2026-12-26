import {
  type CurrentProtocol,
  CurrentProtocolSchema,
} from '@codaco/protocol-validation';
import development from '@codaco/protocols/development';

/** The Development protocol, which uses every type of stage. */
export const developmentProtocol = (): CurrentProtocol =>
  CurrentProtocolSchema.parse(development);
