import { describe, expect, it } from 'vitest';

import { functionMessages } from '../messages.ts';
import {
  FUNCTION_DEFINITIONS,
  FUNCTION_KINDS,
  type FunctionDefinition,
} from '../schemas/9/functions.ts';

describe('the names of functions and their parameters', () => {
  it.each(FUNCTION_KINDS)(
    'gives %s and each of its parameters the English of its definition',
    (kind) => {
      const definition: FunctionDefinition = FUNCTION_DEFINITIONS[kind];
      const messages = functionMessages[kind];
      expect(messages.name.defaultMessage).toBe(definition.name);
      const parameters: Readonly<
        Record<string, Readonly<{ label: { defaultMessage?: unknown } }>>
      > = messages.parameters;
      expect(Object.keys(parameters)).toEqual(
        definition.parameters.map(({ key }) => key),
      );
      for (const parameter of definition.parameters) {
        expect(parameters[parameter.key]?.label.defaultMessage).toBe(
          parameter.label,
        );
      }
    },
  );
});
