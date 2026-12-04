'use client';

import { createContext, useContext } from 'react';

/**
 * Today's date as the shown stage reads it: when the stage was shown
 * (`StageDynamicValues`), or undefined outside a stage. Kept apart from the
 * stage's dynamic values, which change with the network, so that a node's
 * label can read the date without being read again each time they change.
 */
export const StageDateContext = createContext<Date | undefined>(undefined);

export const useStageDate = (): Date | undefined =>
  useContext(StageDateContext);
