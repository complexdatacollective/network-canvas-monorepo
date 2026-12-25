/** The id of a use of the function Existing order, by which sort rules name it. */
export const EXISTING_ORDER = '3f6a1c52-7d0b-4e8f-a1c9-5b2e8d7f4a60';

/** The `functions` of a stage whose sort rules use `EXISTING_ORDER`. */
export const EXISTING_ORDER_FUNCTIONS = {
  [EXISTING_ORDER]: { function: 'existingOrder', about: 'node' },
} as const;
