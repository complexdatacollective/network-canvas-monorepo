import { createContext } from 'react';

/** 1 when a page is laid on the one before it, and -1 when it is taken off. */
export type Turn = 1 | -1;

/** Which way the page around a part arrived. */
export const StartTurnContext = createContext<Turn>(1);
