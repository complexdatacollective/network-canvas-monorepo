import { act, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  type CodebookDynamicAttribute,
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
import { ContentDocument } from '../../content/ContentDocument';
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
 * A node type's Text dynamic attribute may take its value from one of the
 * node's encrypted answers, and the stage's text shows it wherever the node is
 * on screen. The text decrypts the answer itself, and only where the words it
 * shows need its plaintext: an encrypted answer is an answer before it is
 * decrypted, so choosing a value or a version by whether there is one, and
 * reading one in a version that is not shown, never asks for the passphrase.
 */
const NICK = testId('dynamic attribute/nick');
const FINDS_NICK = testId('condition/finds nickname');
const HAS_NICK = testId('condition/has nickname');
const FIND_NICK = testId('function/find nickname');
const NICK_INITIALS = testId('function/nickname initials');
const STAGE_FIND_NICK = testId('function/stage finds nickname');
const PASSPHRASE = 'pw';

const nickOf = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'node',
  id: NICK,
});
const nickname = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: NICKNAME_VARIABLE,
});
const stageFoundNick = dynamicValueNameFor({
  kind: 'function',
  id: STAGE_FIND_NICK,
});
const nickInitials = dynamicValueNameFor({
  kind: 'function',
  id: NICK_INITIALS,
});

/** The nickname itself. */
const THE_NICKNAME: CodebookDynamicAttribute = {
  name: 'Nick',
  type: 'text',
  value: { value: nickname },
};

/** Whether the person has a nickname, as `conditionId` finds. */
const hasNickname = (conditionId: string): CodebookDynamicAttribute => ({
  name: 'Nick',
  type: 'boolean',
  conditionId,
});

const CHOSEN_BY_NICK = `Ask {${nickOf}, select, true {the one with a nickname} other {no one}} about it.`;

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

/**
 * The stage's text `text` about the person, whose type's dynamic attribute
 * `Nick` is `nick`, as one line, or as a document whose conditional sections
 * the stage's logic chooses (`ContentDocument`). The type can also ask whether
 * there is a nickname, directly or by Find attribute, and take its initials;
 * the stage has a Find attribute of its own.
 */
async function renderText(
  nick = THE_NICKNAME,
  text = `Ask {${nickOf}} about it.`,
  as: 'line' | 'document' = 'line',
) {
  const node = await personWithNickname();
  const stages = alterFormStages.map((stage) => ({
    ...stage,
    functions: {
      [STAGE_FIND_NICK]: {
        function: 'findAttribute' as const,
        about: 'node' as const,
        search: { text: 'nickname' },
      },
    },
  }));
  const store = createEncryptionStore([node], stages, undefined, {
    personType: {
      dynamicAttributes: { [NICK]: nick },
      conditions: {
        [HAS_NICK]: {
          about: 'node',
          rules: [
            {
              type: 'node',
              id: testId('rule/has nickname'),
              options: {
                type: NODE_TYPE,
                attribute: asEntityAttributeReference(NICKNAME_VARIABLE),
                operator: 'EXISTS',
              },
            },
          ],
        },
        [FINDS_NICK]: {
          about: 'node',
          rules: [
            {
              type: 'function',
              id: testId('rule/finds nickname'),
              options: { function: FIND_NICK, operator: 'EXISTS' },
            },
          ],
        },
      },
      functions: {
        [FIND_NICK]: {
          function: 'findAttribute',
          about: 'node',
          search: { text: 'nickname' },
        },
        [NICK_INITIALS]: {
          function: 'initials',
          from: { value: nickname },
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
              {as === 'line' ? (
                <Text value={{ en: text }} />
              ) : (
                <div data-testid="text">
                  <ContentDocument value={{ en: text }} />
                </div>
              )}
            </DynamicValueEntity>
          </StageDynamicValues>
        </DecryptLockedAnswers>
      </TestProtocolLocalization>
    </Provider>,
  );
  return store;
}

/**
 * That the text asked for no passphrase. Text tells of an answer it needs
 * while it renders, and `DecryptLockedAnswers` asks after a microtask and an
 * effect; nothing marks that it decided not to ask, so this flushes both and
 * then reads the prompt. Each caller first checks the version shown, so the
 * text was resolved with the encrypted answer present.
 */
async function expectNoPassphraseRequest(
  store: Awaited<ReturnType<typeof renderText>>,
) {
  for (let flush = 0; flush < 3; flush += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
  expect(store.getState().ui.showPassphrasePrompter).toBe(false);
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

  it('asks for the passphrase for an answer that its rules choose', async () => {
    const store = await renderText(
      {
        name: 'Nick',
        type: 'text',
        value: {
          cases: [
            { conditionId: HAS_NICK, when: 'met', value: { value: nickname } },
          ],
        },
      },
      `Ask “{${nickOf}}” about it.`,
    );

    expect(screen.getByTestId('text')).toHaveTextContent('Ask “🔒” about it.');
    await waitFor(() =>
      expect(store.getState().ui.showPassphrasePrompter).toBe(true),
    );
    await act(async () => {
      await unlockWith(store, PASSPHRASE);
    });
    await waitFor(() =>
      expect(screen.getByTestId('text')).toHaveTextContent(
        'Ask “Ali” about it.',
      ),
    );
  });

  it('asks for the passphrase for initials taken from the answer', async () => {
    const store = await renderText({
      ...THE_NICKNAME,
      value: { value: nickInitials },
    });

    expect(screen.getByTestId('text')).toHaveTextContent('Ask 🔒 about it.');
    await waitFor(() =>
      expect(store.getState().ui.showPassphrasePrompter).toBe(true),
    );
  });

  it.each([
    ['a rule', HAS_NICK],
    ['a function', FINDS_NICK],
  ])(
    'does not ask for the passphrase to choose a version by whether %s finds an answer',
    async (_, conditionId) => {
      const store = await renderText(hasNickname(conditionId), CHOSEN_BY_NICK);

      expect(screen.getByTestId('text')).toHaveTextContent(
        'Ask the one with a nickname about it.',
      );
      await expectNoPassphraseRequest(store);
    },
  );

  it('does not ask for the passphrase for an answer only in a version that is not shown', async () => {
    const store = await renderText(
      THE_NICKNAME,
      `Ask {${nickOf}, select, missing {{${nickOf}}} other {the one with a nickname}} about it.`,
    );

    expect(screen.getByTestId('text')).toHaveTextContent(
      'Ask the one with a nickname about it.',
    );
    await expectNoPassphraseRequest(store);
  });

  it('does not ask for the passphrase where the stage’s logic chooses a version of a document by whether there is an answer', async () => {
    const store = await renderText(
      THE_NICKNAME,
      [
        `{${stageFoundNick}, select, missing {No nickname.} other {Has a nickname.}}`,
        `{${stageFoundNick}, select, missing {Ask {${nickOf}} about it.} other {Nothing to ask.}}`,
      ].join('\n\n'),
      'document',
    );

    expect(screen.getByTestId('text')).toHaveTextContent(
      'Has a nickname.Nothing to ask.',
    );
    await expectNoPassphraseRequest(store);
  });

  it('asks for the passphrase for an answer in the version of a document that the stage’s logic chooses', async () => {
    const store = await renderText(
      THE_NICKNAME,
      `{${stageFoundNick}, select, missing {Nothing to ask.} other {Ask {${nickOf}} about it.}}`,
      'document',
    );

    expect(screen.getByTestId('text')).toHaveTextContent('Ask 🔒 about it.');
    await waitFor(() =>
      expect(store.getState().ui.showPassphrasePrompter).toBe(true),
    );
  });
});
