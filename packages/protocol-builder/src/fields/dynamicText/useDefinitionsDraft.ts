import { useCallback, useLayoutEffect, useRef } from 'react';

import type { TextDefinitions } from './editorEnvironment.ts';

/**
 * The draft of a field that has the conditions and functions of its rules, and
 * what changes it. One action can write twice before it is drawn: a rule, and
 * the function that the rule compares.
 */
export const useDefinitionsDraft = <Draft extends TextDefinitions>(
  draft: Draft,
  onChange: (draft: Draft) => void,
) => {
  const latest = useRef(draft);
  useLayoutEffect(() => {
    latest.current = draft;
  }, [draft]);
  const write = useCallback(
    (change: (current: Draft) => Draft) => {
      latest.current = change(latest.current);
      onChange(latest.current);
    },
    [onChange],
  );
  const writeDefinitions = useCallback(
    (update: (current: TextDefinitions) => TextDefinitions) =>
      write((current) => {
        const { conditions, functions } = update(current);
        return { ...current, conditions, functions };
      }),
    [write],
  );
  return { write, writeDefinitions };
};
