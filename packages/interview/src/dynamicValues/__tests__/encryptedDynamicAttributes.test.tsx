import { act, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';

import {
  dynamicValueNameFor,
  type LocalizedString,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  entitySecureAttributesMeta,
  type NcNode,
} from '@codaco/shared-consts';

import { testId } from '../../__tests__/testIds';
import { TestProtocolLocalization } from '../../interfaces/__tests__/TestProtocolLocalization';
import {
  alterFormStages,
  createEncryptionStore,
  encryptedVariables,
  encryptionFor,
  NAME_VARIABLE,
  NICKNAME_VARIABLE,
  NODE_TYPE,
  unlockWith,
} from '../../interfaces/Anonymisation/__tests__/encryptionFixtures';
import { generateSecureAttributes } from '../../interfaces/Anonymisation/utils';
import { useResolveLocalizedString } from '../../localization/ProtocolLocalizationProvider';
import { DecryptLockedAnswers } from '../DecryptLockedAnswers';
import { DynamicValueEntity, StageDynamicValues } from '../DynamicValueScope';

/**
 * A node type's dynamic attribute may show the node's encrypted answers, as
 * its Label may, and the stage's text shows it wherever the node is on
 * screen. The text decrypts them itself: here the Label reads the name, and
 * the dynamic attribute reads only the nickname, which nothing else on
 * screen decrypts.
 */
const NICK = testId('dynamic attribute/nick');
const PASSPHRASE = 'pw';

const nickOf = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'node',
  id: NICK,
});

async function personWithNickname(): Promise<NcNode> {
  const { key } = await encryptionFor(PASSPHRASE);
  const { encryptedAttributes, secureAttributes } =
    await generateSecureAttributes(
      { [NAME_VARIABLE]: 'Alice', [NICKNAME_VARIABLE]: 'Ali' },
      encryptedVariables,
      key,
      'n1',
    );
  return {
    [entityPrimaryKeyProperty]: 'n1',
    type: NODE_TYPE,
    [entityAttributesProperty]: encryptedAttributes,
    [entitySecureAttributesMeta]: secureAttributes,
  };
}

function Text({ value }: { value: LocalizedString }) {
  const resolve = useResolveLocalizedString();
  return <p data-testid="text">{resolve(value).text}</p>;
}

async function renderText() {
  const node = await personWithNickname();
  const store = createEncryptionStore([node], alterFormStages, undefined, {
    personType: {
      dynamicAttributes: {
        [NICK]: {
          name: 'Nick',
          text: {
            en: `{${dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId: NICKNAME_VARIABLE })}}`,
          },
        },
      },
    },
  });
  const stage = store.getState().protocol.stages[0];
  render(
    <Provider store={store}>
      <TestProtocolLocalization>
        <DecryptLockedAnswers>
          <StageDynamicValues stage={stage}>
            <DynamicValueEntity
              attributes={{ node: node[entityAttributesProperty] }}
              ids={{ node: 'n1' }}
              types={{ node: NODE_TYPE }}
            >
              <Text value={{ en: `Ask {${nickOf}} about it.` }} />
            </DynamicValueEntity>
          </StageDynamicValues>
        </DecryptLockedAnswers>
      </TestProtocolLocalization>
    </Provider>,
  );
  return store;
}

describe('a dynamic attribute that shows an encrypted answer, in a stage’s text', () => {
  it('shows the answer once it is decrypted with the key in force', async () => {
    const store = await renderText();
    await act(async () => {
      await unlockWith(store, PASSPHRASE);
    });

    await waitFor(() =>
      expect(screen.getByTestId('text')).toHaveTextContent('Ask Ali about it.'),
    );
  });

  it('asks for the passphrase while no key is in force', async () => {
    const store = await renderText();

    expect(screen.getByTestId('text')).not.toHaveTextContent('Ali');
    await waitFor(() =>
      expect(store.getState().ui.showPassphrasePrompter).toBe(true),
    );
  });
});
