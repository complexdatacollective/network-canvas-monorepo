import { configureStore } from '@reduxjs/toolkit';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { isValidElement, type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import { createMessageError } from '@codaco/app-i18n/messages';
import Form from '@codaco/fresco-ui/form/Form';
import {
  asEntityAttributeReference,
  type Codebook,
  type FormField,
  type Variable,
  VARIABLE_REFERENCE_VALIDATIONS,
  type NodeDefinition,
} from '@codaco/protocol-validation';
import {
  formOf,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  entitySecureAttributesMeta,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import { CurrentStepProvider } from '../../contexts/CurrentStepContext';
import type { ProtocolPayload } from '../../contract/types';
import { runtimeMessages } from '../../i18n/runtimeMessages';
import { TestProtocolLocalization } from '../../interfaces/__tests__/TestProtocolLocalization';
import {
  encryptionFor,
  unlockWith,
} from '../../interfaces/Anonymisation/__tests__/encryptionFixtures';
import { generateSecureAttributes } from '../../interfaces/Anonymisation/utils';
import protocol from '../../store/modules/protocol';
import session, {
  restoreNode,
  type SessionState,
} from '../../store/modules/session';
import ui from '../../store/modules/ui';
import useProtocolForm from '../useProtocolForm';

const NODE_TYPE = testTypeId('person');
const NAME_VAR = testVariableId('name');
const NICKNAME_VAR = testVariableId('nickname');
const NOTES_VAR = testVariableId('notes');
const AGE_VAR = testVariableId('age');
const CODE_VAR = testVariableId('code');
const NODE_ID = 'node-1';
const PASSPHRASE = 'protocol form passphrase';

const nameReference = asEntityAttributeReference(NAME_VAR);

// The variable whose validation uses each rule to name the encrypted name. A
// valid protocol can only name it with `sameAs` or `differentFrom` (the others
// need a number, date or scalar), but every rule that names a variable reads
// that variable's stored value, so each is covered.
const variableNamingNameBy: Record<
  (typeof VARIABLE_REFERENCE_VALIDATIONS)[number],
  string
> = {
  sameAs: 'confirm-name',
  differentFrom: NICKNAME_VAR,
  greaterThanVariable: 'greater',
  lessThanVariable: 'less',
  greaterThanOrEqualToVariable: 'at-least',
  lessThanOrEqualToVariable: 'at-most',
};

const variables: Record<string, Variable> = {
  [variableNamingNameBy.sameAs]: {
    name: 'confirm_name',
    type: 'text',
    component: 'Text',
    validation: { sameAs: nameReference },
  },
  [variableNamingNameBy.greaterThanVariable]: {
    name: 'greater',
    type: 'number',
    component: 'Number',
    validation: { greaterThanVariable: nameReference },
  },
  [variableNamingNameBy.lessThanVariable]: {
    name: 'less',
    type: 'number',
    component: 'Number',
    validation: { lessThanVariable: nameReference },
  },
  [variableNamingNameBy.greaterThanOrEqualToVariable]: {
    name: 'at_least',
    type: 'number',
    component: 'Number',
    validation: { greaterThanOrEqualToVariable: nameReference },
  },
  [variableNamingNameBy.lessThanOrEqualToVariable]: {
    name: 'at_most',
    type: 'number',
    component: 'Number',
    validation: { lessThanOrEqualToVariable: nameReference },
  },
  [NAME_VAR]: {
    name: 'name',
    type: 'text',
    component: 'Text',
    encrypted: true,
    validation: { unique: true },
  },
  [NICKNAME_VAR]: {
    name: 'nickname',
    type: 'text',
    component: 'Text',
    validation: { differentFrom: nameReference },
  },
  [NOTES_VAR]: {
    name: 'notes',
    type: 'text',
    component: 'Text',
  },
  [AGE_VAR]: {
    name: 'age',
    type: 'number',
    component: 'Number',
  },
  [CODE_VAR]: {
    name: 'code',
    type: 'text',
    component: 'Text',
    validation: { unique: true },
  },
};

// The variables as a protocol re-imported without its encryption declares
// them: the name the interview stored encrypted is no longer marked.
const unmarkedVariables: Record<string, Variable> = {
  ...variables,
  [NAME_VAR]: {
    name: 'name',
    type: 'text',
    component: 'Text',
    validation: { unique: true },
  },
};

const codebookWith = (nodeVariables: Record<string, Variable>): Codebook => ({
  node: {
    [NODE_TYPE]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: nodeVariables,
    }),
  },
  edge: {},
  ego: { variables: {} },
});

function fieldFor(variable: string): FormField[] {
  return [
    {
      id: testId('field-L142'),
      variable: asEntityAttributeReference(variable),
      prompt: { en: 'Answer' },
    },
  ];
}

/** One field per variable, each captioned with the variable's name. */
function fieldsFor(formVariables: readonly string[]): FormField[] {
  return formVariables.map((variable) => ({
    id: testId(`field-${variable}`),
    variable: asEntityAttributeReference(variable),
    prompt: { en: variables[variable]?.name ?? variable },
  }));
}

/**
 * The stored person, with their name encrypted for `boundTo`: their own id
 * unless the ciphertext was written for someone else.
 */
async function encryptedNode(
  boundTo = NODE_ID,
  { id = NODE_ID, name = 'Alice' } = {},
): Promise<NcNode> {
  const { encryptedAttributes, secureAttributes } =
    await generateSecureAttributes(
      { [NAME_VAR]: name },
      variables,
      (await encryptionFor(PASSPHRASE)).key,
      boundTo,
    );
  return {
    [entityPrimaryKeyProperty]: id,
    type: NODE_TYPE,
    [entityAttributesProperty]: encryptedAttributes,
    [entitySecureAttributesMeta]: secureAttributes,
  };
}

async function makeStore(
  nodes: NcNode[],
  unlocked: boolean,
  nodeVariables = variables,
) {
  const sessionState: SessionState = {
    id: 'session',
    startTime: '2026-01-01T00:00:00.000Z',
    finishTime: null,
    exportTime: null,
    lastUpdated: '2026-01-01T00:00:00.000Z',
    promptIndex: 0,
    network: {
      ego: {
        [entityPrimaryKeyProperty]: 'ego',
        [entityAttributesProperty]: {},
      },
      nodes,
      edges: [],
    },
  };
  const protocolState: ProtocolPayload = {
    id: 'protocol',
    hash: 'hash',
    importedAt: '2026-01-01T00:00:00.000Z',
    assets: [],
    name: 'Encrypted form protocol',
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
    codebook: codebookWith(nodeVariables),
    stages: [
      {
        id: testId('stage-1'),
        type: 'NameGenerator',
        label: { en: 'Name the people you know' },
        subject: { entity: 'node', types: [NODE_TYPE] },
        form: { title: { en: 'Add a person' }, ...formOf(fieldFor(NOTES_VAR)) },
        prompts: [
          { id: testId('prompt-1'), text: { en: 'Name the people you know' } },
        ],
      },
    ],
  };
  const store = configureStore({
    reducer: { session, protocol, ui },
    preloadedState: { session: sessionState, protocol: protocolState },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }),
  });
  if (unlocked) await unlockWith(store, PASSPHRASE);
  return store;
}

function renderForm(
  store: Awaited<ReturnType<typeof makeStore>>,
  variable: string,
  currentEntityId?: string,
) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <Provider store={store}>
        <TestProtocolLocalization>
          <CurrentStepProvider currentStep={0} onStepChange={() => undefined}>
            {children}
          </CurrentStepProvider>
        </TestProtocolLocalization>
      </Provider>
    );
  }
  return renderHook(
    () =>
      useProtocolForm({ form: formOf(fieldFor(variable)), currentEntityId }),
    { wrapper: Wrapper },
  );
}

/** The form a stage shows, for the stored person `currentEntityId` names. */
function renderSubmittableForm(
  store: Awaited<ReturnType<typeof makeStore>>,
  formVariables: readonly string[],
  currentEntityId: string,
) {
  const onSubmit = vi.fn(() => ({ success: true as const }));
  function Harness() {
    const { formContent } = useProtocolForm({
      form: formOf(fieldsFor(formVariables)),
      currentEntityId,
    });
    return (
      <Form aria-label="Person" onSubmit={onSubmit}>
        {formContent}
      </Form>
    );
  }
  render(
    <Provider store={store}>
      <TestProtocolLocalization>
        <CurrentStepProvider currentStep={0} onStepChange={() => undefined}>
          <Harness />
        </CurrentStepProvider>
      </TestProtocolLocalization>
    </Provider>,
  );
  return {
    onSubmit,
    submit: () =>
      fireEvent.submit(screen.getByRole('form', { name: 'Person' })),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** A stored person as they are in a network the validators compare with. */
function nodeIn(network: unknown, nodeId = NODE_ID) {
  if (!isRecord(network)) return undefined;
  const { nodes } = network;
  if (!Array.isArray(nodes)) return undefined;
  const node: unknown = nodes.find(
    (candidate: unknown) =>
      isRecord(candidate) && candidate[entityPrimaryKeyProperty] === nodeId,
  );
  if (!isRecord(node) || !isRecord(node[entityAttributesProperty])) {
    return undefined;
  }
  return { [entityAttributesProperty]: node[entityAttributesProperty] };
}

/** The network the first field's validators are given. */
function firstFieldNetwork(formContent: ReactNode) {
  const element = Array.isArray(formContent) ? formContent[0] : formContent;
  if (!isValidElement(element) || !isRecord(element.props)) {
    throw new Error('Expected the form’s fields');
  }
  const { fields, validationNetworkFor } = element.props;
  const first: unknown = Array.isArray(fields) ? fields[0] : undefined;
  if (
    !isRecord(first) ||
    typeof first.variable !== 'string' ||
    typeof validationNetworkFor !== 'function'
  ) {
    throw new Error('Expected a field and the network for each field');
  }
  const network: unknown = validationNetworkFor(first.variable);
  if (!isRecord(network)) throw new Error('Expected a network for the field');
  return network;
}

/** The stored person as the first field's validators see them. */
function validatedNode(formContent: ReactNode) {
  return nodeIn(firstFieldNetwork(formContent).network);
}

/** Waits for the network the first field's validators would compare with. */
async function resolveValidatedNetwork(formContent: ReactNode) {
  const { resolveNetwork } = firstFieldNetwork(formContent);
  if (typeof resolveNetwork !== 'function') {
    throw new Error('Expected the validation to resolve its network');
  }
  return resolveNetwork();
}

/** The value the first field's validators see for the stored person. */
function validatedValue(formContent: ReactNode, variable: string) {
  return validatedNode(formContent)?.[entityAttributesProperty][variable];
}

const comparisons: [string, string, string | undefined][] = [
  ['`unique` on an encrypted variable', NAME_VAR, undefined],
  ...VARIABLE_REFERENCE_VALIDATIONS.map((rule): [string, string, string] => [
    `\`${rule}\` naming an encrypted variable`,
    variableNamingNameBy[rule],
    NODE_ID,
  ]),
];

describe('useProtocolForm validating against encrypted values', () => {
  it.each(comparisons)(
    'compares %s with the plaintext of the stored value',
    async (_rule, variable, currentEntityId) => {
      const store = await makeStore([await encryptedNode()], true);
      const { result } = renderForm(store, variable, currentEntityId);

      await waitFor(() => {
        expect(validatedValue(result.current.formContent, NAME_VAR)).toBe(
          'Alice',
        );
      });
    },
  );

  it('compares with a person added while the comparison waited for decryption', async () => {
    const store = await makeStore([await encryptedNode()], true);
    const bob = await encryptedNode('node-2', { id: 'node-2', name: 'Bob' });
    const { result } = renderForm(store, NAME_VAR);

    const resolving = resolveValidatedNetwork(result.current.formContent);
    act(() => {
      store.dispatch(restoreNode(bob));
    });
    const resolved = await resolving;

    expect(nodeIn(resolved, 'node-2')?.[entityAttributesProperty]).toEqual({
      [NAME_VAR]: 'Bob',
    });
  });

  it('leaves out a stored value its key cannot read, rather than comparing with its ciphertext', async () => {
    const store = await makeStore([await encryptedNode('elsewhere')], true);
    const { result } = renderForm(store, NAME_VAR);

    await waitFor(() => {
      expect(
        validatedNode(result.current.formContent)?.[entityAttributesProperty],
      ).toEqual({});
    });
    expect(store.getState().ui.showPassphrasePrompter).toBe(false);
  });

  it.each(comparisons)(
    'fails %s, asking for the passphrase, while the key is not in force, never using its ciphertext',
    async (_rule, variable, currentEntityId) => {
      const store = await makeStore([await encryptedNode()], false);
      const { result } = renderForm(store, variable, currentEntityId);

      expect(
        validatedNode(result.current.formContent)?.[entityAttributesProperty],
      ).toEqual({});
      await expect(
        resolveValidatedNetwork(result.current.formContent),
      ).rejects.toThrow(
        createMessageError(runtimeMessages.protectedAnswersNotSaved),
      );
      expect(result.current.passphraseNeeded).toBe(true);
      expect(store.getState().ui.showPassphrasePrompter).toBe(true);
    },
  );

  // The stored answers each rule reads: `unique` reads the others', and a rule
  // naming another variable reads the edited person's, so a new person's reads
  // none.
  const comparisonsReadingNoEncryptedValue: [
    string,
    string,
    string | undefined,
  ][] = [
    ...VARIABLE_REFERENCE_VALIDATIONS.map(
      (rule): [string, string, undefined] => [
        `\`${rule}\` for a new person, though someone else’s value is encrypted`,
        variableNamingNameBy[rule],
        undefined,
      ],
    ),
    ...VARIABLE_REFERENCE_VALIDATIONS.map((rule): [string, string, string] => [
      `\`${rule}\` for a person whose value is not encrypted, though someone else’s is`,
      variableNamingNameBy[rule],
      'node-2',
    ]),
  ];

  it.each(comparisonsReadingNoEncryptedValue)(
    'needs no passphrase for %s',
    async (_rule, variable, currentEntityId) => {
      const node = await encryptedNode();
      const store = await makeStore(
        [
          node,
          {
            [entityPrimaryKeyProperty]: 'node-2',
            type: NODE_TYPE,
            [entityAttributesProperty]: { [NAME_VAR]: 'Bob' },
          },
        ],
        false,
      );
      const { result } = renderForm(store, variable, currentEntityId);

      expect(result.current.passphraseNeeded).toBe(false);
      expect(validatedValue(result.current.formContent, NAME_VAR)).toBe(
        node[entityAttributesProperty][NAME_VAR],
      );
      await expect(
        resolveValidatedNetwork(result.current.formContent),
      ).rejects.toThrow('Expected the validation to resolve its network');
      expect(store.getState().ui.showPassphrasePrompter).toBe(false);
    },
  );

  it.each(comparisons)(
    'compares %s with the plaintext of a value its record says is encrypted, though the codebook no longer marks it',
    async (_rule, variable, currentEntityId) => {
      const store = await makeStore(
        [await encryptedNode()],
        true,
        unmarkedVariables,
      );
      const { result } = renderForm(store, variable, currentEntityId);

      await waitFor(() => {
        expect(validatedValue(result.current.formContent, NAME_VAR)).toBe(
          'Alice',
        );
      });
    },
  );

  it.each(comparisons)(
    'fails %s, asking for the passphrase, while the key is not in force, though the codebook no longer marks the value encrypted',
    async (_rule, variable, currentEntityId) => {
      const store = await makeStore(
        [await encryptedNode()],
        false,
        unmarkedVariables,
      );
      const { result } = renderForm(store, variable, currentEntityId);

      expect(
        validatedNode(result.current.formContent)?.[entityAttributesProperty],
      ).toEqual({});
      await expect(
        resolveValidatedNetwork(result.current.formContent),
      ).rejects.toThrow(
        createMessageError(runtimeMessages.protectedAnswersNotSaved),
      );
      expect(store.getState().ui.showPassphrasePrompter).toBe(true);
    },
  );

  it('locks the edited person’s own encrypted answer, without the host saying so, and checks nothing against it', async () => {
    const store = await makeStore([await encryptedNode()], false);
    const { result } = renderForm(store, NAME_VAR, NODE_ID);

    expect(result.current.locked).toEqual({ [NAME_VAR]: 'answered' });
    expect(result.current.lockedForPassphrase).toBe(true);
    expect(result.current.passphraseNeeded).toBe(false);
    await expect(
      resolveValidatedNetwork(result.current.formContent),
    ).rejects.toThrow('Expected the validation to resolve its network');
    expect(store.getState().ui.showPassphrasePrompter).toBe(true);

    await act(() => unlockWith(store, PASSPHRASE));
    await waitFor(() => expect(result.current.locked).toEqual({}));
    expect(result.current.lockedForPassphrase).toBe(false);
  });

  it('leaves a form that compares with no encrypted value on the stored network', async () => {
    const node = await encryptedNode();
    const store = await makeStore([node], false);
    const { result } = renderForm(store, NOTES_VAR, NODE_ID);

    expect(validatedValue(result.current.formContent, NAME_VAR)).toBe(
      node[entityAttributesProperty][NAME_VAR],
    );
    expect(store.getState().ui.showPassphrasePrompter).toBe(false);
  });

  describe('a form whose locked answer only some of its questions compare with', () => {
    // The passphrase is not in force, so the stored name is locked, and
    // `differentFrom` on the nickname compares with it.
    const PASSPHRASE_ERROR = /Enter your passphrase, then try again/;

    async function lockedStore() {
      const node = await encryptedNode();
      const otherNode: NcNode = {
        [entityPrimaryKeyProperty]: 'node-2',
        type: NODE_TYPE,
        [entityAttributesProperty]: { [AGE_VAR]: 41, [CODE_VAR]: 'B2' },
      };
      const store = await makeStore(
        [
          {
            ...node,
            [entityAttributesProperty]: {
              ...node[entityAttributesProperty],
              [AGE_VAR]: 30,
              [CODE_VAR]: 'A1',
            },
          },
          otherNode,
        ],
        false,
      );
      return store;
    }

    it('submits an answered question with no rule, and an empty one that compares with the locked answer', async () => {
      const store = await lockedStore();
      const { onSubmit, submit } = renderSubmittableForm(
        store,
        [NAME_VAR, NICKNAME_VAR, AGE_VAR],
        NODE_ID,
      );
      expect(screen.getByLabelText('name')).toBeDisabled();
      expect(screen.getByLabelText(/nickname/)).toHaveValue('');
      const age = screen.getByLabelText(/age/);
      expect(age).toHaveValue(30);

      submit();

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(age).not.toHaveAccessibleDescription(PASSPHRASE_ERROR);
      expect(screen.queryByText(PASSPHRASE_ERROR)).toBeNull();
    });

    it('submits an answered question whose `unique` rule reads only answers stored in the clear', async () => {
      const store = await lockedStore();
      const { onSubmit, submit } = renderSubmittableForm(
        store,
        [NAME_VAR, NICKNAME_VAR, CODE_VAR],
        NODE_ID,
      );
      const code = screen.getByLabelText(/code/);
      expect(code).toHaveValue('A1');

      submit();

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(code).not.toHaveAccessibleDescription(PASSPHRASE_ERROR);
      expect(screen.queryByText(PASSPHRASE_ERROR)).toBeNull();
    });

    it('asks for the passphrase when the question that compares with the locked answer is answered', async () => {
      const store = await lockedStore();
      const { onSubmit, submit } = renderSubmittableForm(
        store,
        [NAME_VAR, NICKNAME_VAR, AGE_VAR],
        NODE_ID,
      );
      const nickname = screen.getByLabelText(/nickname/);
      fireEvent.change(nickname, { target: { value: 'Al' } });

      submit();

      await waitFor(() =>
        expect(nickname).toHaveAccessibleDescription(PASSPHRASE_ERROR),
      );
      expect(onSubmit).not.toHaveBeenCalled();
    });
  });
});
