import type { ComponentProps } from 'react';

import InterfaceIllustration, {
  isIllustratedInterface,
} from '@codaco/interface-images/InterfaceIllustration';

type StageTypeImageProps = Pick<
  ComponentProps<typeof InterfaceIllustration>,
  'colors' | 'background' | 'className'
> & {
  /** The stage's type as its protocol gives it. */
  type: string;
};

/**
 * The illustration of a stage's interface, hidden from assistive technology:
 * the name of the stage or of its interface is always written beside it.
 *
 * An imported protocol can name an interface from a later version of Network
 * Canvas. There is no illustration of that one, and nothing is drawn.
 */
const StageTypeImage = ({ type, ...presentation }: StageTypeImageProps) =>
  isIllustratedInterface(type) ? (
    <InterfaceIllustration type={type} {...presentation} />
  ) : null;

export default StageTypeImage;
