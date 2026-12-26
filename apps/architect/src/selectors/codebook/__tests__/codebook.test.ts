import { afterEach, describe, expect, it } from 'vitest';

import type { CurrentProtocol, Stage } from '@codaco/protocol-validation';
import { testProtocol } from '~/__tests__/helpers';
import type { RootState } from '~/ducks/modules/root';
import { closeStageDraft, publishStageDraft } from '~/test/editorDrafts';

import { getVariableOptionsForSubject } from '..';

// Ids that a person can read, which the types of the schema do not accept.
const testState = {
  activeProtocol: {
    present: testProtocol({
      codebook: {
        node: {
          bar: {
            name: 'bar',
            color: 'blue',
            variables: {
              'alpha': { name: 'ALPHA', component: 'Text', type: 'text' },
              'bravo': { name: 'BRAVO', type: 'text' },
              'charlie': { name: 'CHARLIE', type: 'location' },
              '1234-1234-4': { name: '1234-1234-4', type: 'text' },
              '1234-1234-5': { name: '1234-1234-5', type: 'text' },
            },
          },
        },
        edge: {},
        ego: {
          variables: {
            sierra: { name: 'SIERRA', type: 'text' },
            tango: { name: 'TANGO', type: 'text' },
          },
        },
      },
      stages: [
        {
          id: 'form',
          type: 'AlterForm',
          subject: { entity: 'node', type: 'bar' },
          form: {
            fields: [
              { variable: 'alpha' },
              { variable: '1234-1234-4' },
              { variable: 'bravo' },
              { variable: '1234-1234-5' },
            ],
          },
        },
      ],
    } as unknown as Partial<CurrentProtocol>),
  },
} as unknown as RootState;

describe('codebook selectors', () => {
  describe('getVariableOptionsForSubject()', () => {
    it('extracts variables for nodeType into options list for node entity', () => {
      const subject = {
        type: 'bar',
        entity: 'node' as const,
      };

      const result = getVariableOptionsForSubject(testState, subject);

      expect(result).toMatchSnapshot();
    });

    it('extracts variables for nodeType into options list for ego entity', () => {
      const subject = {
        type: undefined,
        entity: 'ego' as const,
      };

      const result = getVariableOptionsForSubject(testState, subject);

      expect(result).toMatchSnapshot();
    });

    // The stage editor publishes its whole document on every change to its
    // form, and every mounted consumer of variable options selects through
    // this selector — so its identity must hold across the publications that
    // change nothing relevant, or each keystroke re-renders every picker and
    // prompt editor.
    describe('identity across published stage drafts', () => {
      const subject = { type: 'bar', entity: 'node' as const };
      const publish = (fields: Record<string, unknown>) => {
        publishStageDraft({
          stage: {
            id: 'stage-1',
            type: 'Information',
            ...fields,
          } as unknown as Stage,
          unsaved: true,
          editing: true,
        });
      };

      afterEach(() => {
        closeStageDraft();
      });

      it('returns the identical array and elements when only the published draft identity changes', () => {
        publish({ draftPromptText: 'still typing' });
        const resultA = getVariableOptionsForSubject(testState, subject);
        // The same document again: a keystroke that changed nothing about
        // which variables are named.
        publish({ draftPromptText: 'still typing' });
        const resultB = getVariableOptionsForSubject(testState, subject);

        expect(resultB).toBe(resultA);
        expect(resultB[0]).toBe(resultA[0]);
      });

      it('still recomputes when a live value starts referencing a variable', () => {
        // 'charlie' is defined on node/bar but referenced by no stage, so a
        // live value naming it must flip its isUsed — the intentional
        // live-stage reactivity the identity fix must not break.
        publish({ draftPromptText: 'still typing' });
        const resultBefore = getVariableOptionsForSubject(testState, subject);
        publish({ someField: 'charlie' });
        const resultAfter = getVariableOptionsForSubject(testState, subject);

        expect(resultAfter).not.toBe(resultBefore);
        expect(
          resultBefore.find((option) => option.value === 'charlie')?.isUsed,
        ).toBe(false);
        expect(
          resultAfter.find((option) => option.value === 'charlie')?.isUsed,
        ).toBe(true);
      });
    });
  });
});
