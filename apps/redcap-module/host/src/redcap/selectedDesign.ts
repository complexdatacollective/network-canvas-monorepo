// The storage design this build uses. Swap the import to change how networks
// are laid out in REDCap; nothing else refers to a concrete design.
import { perTypeInstruments } from './perTypeInstruments.ts';

export const storageDesign = perTypeInstruments;
