'use client';

import { parseAsStringLiteral, useQueryState } from 'nuqs';

const dialogs = ['publish', 'upgrade'] as const;

/** The dialog that the address opens, so that other pages can link to it. */
export const useProtocolDialog = () =>
  useQueryState('dialog', parseAsStringLiteral(dialogs));
