import { configureStore } from '@reduxjs/toolkit';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';

import {
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';

import VariableRoleConflictsAlert from '../VariableRoleConflictsAlert';

// `category` is written by both a form field (validated) and a bin prompt
// (unvalidated) on the same node type — the conflict shape
// `findVariableRoleConflicts` flags. Mirrors the fixture stages in
// `packages/protocol-validation/src/utils/__tests__/findVariableRoleConflicts.test.ts`.
const PERSON = testTypeId('person');
const CATEGORY = testVariableId('category');

const codebook = {
  node: {
    [PERSON]: withDefaultNodeLabel({
      name: 'Person',
      color: 'node-color-seq-1',
      variables: {
        [CATEGORY]: {
          name: 'Category',
          type: 'categorical',
          options: [
            { label: { en: 'Friend' }, value: 'friend' },
            { label: { en: 'Family' }, value: 'family' },
          ],
        },
      },
    }),
  },
};

const alterFormStage = {
  id: 'af1',
  type: 'AlterForm',
  label: { en: 'Alter form' },
  subject: { entity: 'node', types: [PERSON] },
  form: {
    fields: [{ id: 'field-1', variable: CATEGORY, prompt: { en: 'Answer' } }],
  },
};

const categoricalBinStage = {
  id: 'cb1',
  type: 'CategoricalBin',
  label: { en: 'Sort into bins' },
  subject: { entity: 'node', types: [PERSON] },
  prompts: [{ id: 'p1', text: { en: 'Sort' }, variable: CATEGORY }],
};

const localization = { defaultLocale: 'en', locales: ['en'] };

const conflictProtocol = {
  name: 'Test protocol',
  localization,
  codebook,
  stages: [alterFormStage, categoricalBinStage],
};

const cleanProtocol = {
  name: 'Test protocol',
  localization,
  codebook,
  stages: [alterFormStage],
};

const createTestStore = (present: unknown) =>
  configureStore({
    reducer: {
      activeProtocol: (state = { present }) => state,
    },
  });

type TestStore = ReturnType<typeof createTestStore>;

const wrap = (store: TestStore) => {
  return ({ children }: { children: ReactNode }) => (
    <Provider store={store}>{children}</Provider>
  );
};

describe('<VariableRoleConflictsAlert />', () => {
  it('renders nothing when the protocol has no variable role conflicts', () => {
    const store = createTestStore(cleanProtocol);
    const { container } = render(<VariableRoleConflictsAlert />, {
      wrapper: wrap(store),
    });

    expect(container).toBeEmptyDOMElement();
  });

  it('lists a conflicting variable with its validated and unvalidated stage labels', () => {
    const store = createTestStore(conflictProtocol);
    render(<VariableRoleConflictsAlert />, { wrapper: wrap(store) });

    expect(screen.getByText('Category')).toBeInTheDocument();
    const item = screen.getByText('Category').closest('li');
    expect(item).not.toBeNull();
    expect(item).toHaveTextContent('Alter form');
    expect(item).toHaveTextContent('Sort into bins');
  });

  it('lists a stage once even when it writes the variable from several prompts', () => {
    const twoPromptBinStage = {
      ...categoricalBinStage,
      prompts: [
        { id: 'p1', text: { en: 'Sort' }, variable: CATEGORY },
        { id: 'p2', text: { en: 'Sort again' }, variable: CATEGORY },
      ],
    };
    const store = createTestStore({
      ...conflictProtocol,
      stages: [alterFormStage, twoPromptBinStage],
    });
    render(<VariableRoleConflictsAlert />, { wrapper: wrap(store) });

    const item = screen.getByText('Category').closest('li');
    expect(item).not.toBeNull();
    expect(item?.textContent?.match(/Sort into bins/g)).toHaveLength(1);
  });
});
