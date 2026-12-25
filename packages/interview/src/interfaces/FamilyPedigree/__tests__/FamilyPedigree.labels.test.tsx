import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { SuperJSON } from 'superjson';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { AnimationProvider } from '@codaco/fresco-ui/AnimationProvider';
import {
  buildConnectivityIndex,
  createNetworkIndex,
  evaluateNodeLabel,
} from '@codaco/network-query';
import { SyntheticInterview } from '@codaco/protocol-utilities';
import {
  createProtocolObjectId,
  dynamicValueNameFor,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  entitySecureAttributesMeta,
  type NcNode,
} from '@codaco/shared-consts';

import type { SessionSnapshot, SyncHandler } from '../../../contract/types';
import StoryInterviewShell from '../../../storybook-support/StoryInterviewShell';
import {
  decryptValue,
  deriveInterviewKey,
  encryptValue,
} from '../../Anonymisation/encryptionFormat';
import { withoutSoftHyphens } from '../generatedLabels';
import { formattersIn } from './pedigreeWords';

vi.mock('../../../hooks/useMediaQuery', () => ({ default: () => false }));

class ObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

// The off-screen measurement of a symbol has to come to a size for the
// family to be laid out, which jsdom never gives it.
const MEASURED_SIZE = 96;
class MeasuringResizeObserver {
  callback: ResizeObserverCallback;
  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
  }
  observe(target: Element) {
    this.callback(
      [
        {
          target,
          contentRect: { width: MEASURED_SIZE, height: MEASURED_SIZE },
          borderBoxSize: [
            { inlineSize: MEASURED_SIZE, blockSize: MEASURED_SIZE },
          ],
        } as unknown as ResizeObserverEntry,
      ],
      this,
    );
  }
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', MeasuringResizeObserver);
  vi.stubGlobal('IntersectionObserver', ObserverStub);
  globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  // jsdom lacks pointer capture, which the canvas's drag-to-pan takes.
  Element.prototype.setPointerCapture = () => undefined;
  Element.prototype.releasePointerCapture = () => undefined;
  Element.prototype.hasPointerCapture = () => false;
});

beforeEach(() => {
  lastSynced = undefined;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
    DOMRect.fromRect({ width: MEASURED_SIZE, height: MEASURED_SIZE }),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

const PASSPHRASE = 'correct horse battery staple';
const LOCK = '🔒';
const TODAY = '2026-12-24';

/** The session as the interview last wrote it; undefined before any write. */
let lastSynced: SessionSnapshot | undefined;
const recordSession: SyncHandler = (_interviewId, written) => {
  lastSynced = written;
  return Promise.resolve();
};

/** What a Label can be built from: the names of the values it shows. */
type LabelParts = Readonly<{
  si: SyntheticInterview;
  personType: string;
  edgeType: string;
  kind: string;
  /** `{name}` and `{relationship}`, as text shows them. */
  nameValue: string;
  relationshipValue: string;
}>;

type FamilyOptions = {
  /** The person type's Label; the starting Label by default. */
  label?: (parts: LabelParts) => string;
  /** The names people have, by id; by default only the father, Tom. */
  names?: Readonly<Record<string, string>>;
  /** The study encrypts names: those of `names` are stored encrypted. */
  encrypted?: boolean;
  /** Two sisters of the participant, children of both parents. */
  sisters?: boolean;
  /** The protocol is in English and Spanish. */
  spanish?: boolean;
  /** The participant chooses the words, and has not yet. */
  wordingNotChosen?: boolean;
  /**
   * A question of the person form: one that shows the Label, or its text, which
   * starts "How old is".
   */
  question?: boolean | (() => string);
};

const QUESTION_START = /^How old is/;

type Payload = ReturnType<SyntheticInterview['getInterviewPayload']>;

/** The person type in the codebook of `payload`, to change. */
const personDefinitionOf = (payload: Payload) => {
  const [definition] = Object.values(payload.protocol.codebook.node ?? {});
  if (definition === undefined) throw new Error('No person type');
  return definition as {
    label?: unknown;
    variables: Record<string, Record<string, unknown>>;
  };
};

type Family = Readonly<{
  payload: Payload;
  name: string;
  relationship: string;
}>;

/**
 * The participant and their parents, on a pedigree stage between two
 * information screens, which records each relative's relationship to the
 * participant. The stage does not ask about gender identity, so each unnamed
 * relative's words follow their sex at birth.
 */
async function family({
  label,
  names = { dad: 'Tom' },
  encrypted = false,
  sisters = false,
  spanish = false,
  wordingNotChosen = false,
  question = false,
}: FamilyOptions = {}): Promise<Family> {
  const si = new SyntheticInterview(1);
  si.setLocalization({
    defaultLocale: 'en',
    locales: spanish ? ['en', 'es'] : ['en'],
  });
  const people = si.addNodeType({ name: 'Person' });
  si.addInformationStage({ title: 'Before the pedigree', text: 'Start.' });
  const stage = si.addStage('FamilyPedigree', {
    subject: { entity: 'node', types: [people.id] },
    prompt: 'Add the members of your family.',
    askGenderIdentity: false,
    recordRelationshipToParticipant: true,
    ...(wordingNotChosen ? { framing: 'participantPreference' } : {}),
  });
  const relationship = stage.relationshipToParticipant ?? '';
  const valueOf = (variableId: string) =>
    `{${dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId })}}`;
  if (label !== undefined) {
    people.setLabel({
      text: {
        en: label({
          si,
          personType: stage.personType,
          edgeType: stage.edgeType,
          kind: stage.kind,
          nameValue: valueOf(stage.name),
          relationshipValue: valueOf(relationship),
        }),
      },
    });
  }
  if (question) {
    const shown = dynamicValueNameFor({ kind: 'label', role: 'node' });
    stage.addFormField({
      component: 'Number',
      prompt: {
        en: question === true ? `How old is {${shown}}?` : question(),
      },
    });
  }
  const add = (id: string, sex: 'female' | 'male', isEgo = false) =>
    si.addManualNode(stage.id, stage.personType, id, {
      [stage.ego]: isEgo,
      [stage.sexAssignedAtBirth]: [sex],
      ...(names[id] !== undefined && { [stage.name]: names[id] }),
    });
  add('ego', 'female', true);
  add('mum', 'female');
  add('dad', 'male');
  for (const child of ['ego', ...(sisters ? ['sis1', 'sis2'] : [])]) {
    if (child !== 'ego') add(child, 'female');
    si.addManualEdge(stage.edgeType, `mum-${child}`, 'mum', child, {
      [stage.kind]: ['biological'],
      [stage.gestationalCarrier]: true,
    });
    si.addManualEdge(stage.edgeType, `dad-${child}`, 'dad', child, {
      [stage.kind]: ['biological'],
    });
  }
  si.addInformationStage({ title: 'After the pedigree', text: 'Done.' });
  const payload = si.getInterviewPayload({ currentStep: 1 });

  if (encrypted) {
    const { variables } = personDefinitionOf(payload);
    variables[stage.name] = { ...variables[stage.name], encrypted: true };
    const key = await deriveInterviewKey(PASSPHRASE, payload.id);
    for (const node of payload.network.nodes) {
      const nodeId = node[entityPrimaryKeyProperty];
      const typed = names[nodeId];
      if (typed === undefined) continue;
      const stored = await encryptValue(key, typed, {
        nodeId,
        variableId: stage.name,
      });
      node[entityAttributesProperty][stage.name] = stored.data;
      node[entitySecureAttributesMeta] = { [stage.name]: { iv: stored.iv } };
    }
  }
  return { payload, name: stage.name, relationship };
}

function WithoutMotion({ children }: { children: ReactNode }) {
  return (
    <AnimationProvider disableAnimations reducedMotion="always">
      {children}
    </AnimationProvider>
  );
}

async function renderFamily(options?: FamilyOptions): Promise<Family> {
  const drawn = await family(options);
  render(
    <StoryInterviewShell
      rawPayload={SuperJSON.stringify(drawn.payload)}
      onSync={recordSession}
      allowUserScaling
    />,
    { wrapper: WithoutMotion },
  );
  await screen.findAllByTestId('pedigree-person');
  return drawn;
}

const drawnIds = () =>
  screen
    .getAllByTestId('pedigree-person')
    .map((node) => node.dataset.personId ?? '');

const symbolOf = (id: string) => {
  const node = document.querySelector(`[data-person-id="${id}"]`);
  if (!(node instanceof HTMLElement)) throw new Error(`No ${id} drawn`);
  // The canvas is hidden from assistive technology while the panel is open.
  return within(node).getAllByRole('button', { hidden: true })[0]!;
};

/** What a symbol shows, without the soft hyphens a long word may break at. */
const shownOn = (id: string) =>
  withoutSoftHyphens(symbolOf(id).textContent ?? '').trim();

const shownOnEveryone = () =>
  Object.fromEntries(drawnIds().map((id) => [id, shownOn(id)]));

const panel = () => screen.getByTestId('pedigree-person-panel');

/** The id of the relative being added. */
const addedId = () => {
  const added = drawnIds().find(
    (id) => !['ego', 'mum', 'dad', 'sis1', 'sis2'].includes(id),
  );
  if (added === undefined) throw new Error('No relative being added is drawn');
  return added;
};

type User = ReturnType<typeof userEvent.setup>;

async function openAdding(
  user: User,
  id: string,
  relation: 'parent' | 'sibling' | 'partner' | 'child',
) {
  await user.hover(symbolOf(id));
  await user.click(await screen.findByTestId(`pedigree-menu-${relation}`));
  await screen.findByTestId('pedigree-person-panel');
}

const leave = async (user: User, direction: 'Next' | 'Previous') => {
  await user.click(screen.getByRole('button', { name: `${direction} Step` }));
  await screen.findByText(
    direction === 'Next' ? 'After the pedigree' : 'Before the pedigree',
    undefined,
    { timeout: 10_000 },
  );
};

async function enterPassphrase(user: User) {
  await user.click(screen.getByTestId('passphrase-banner'));
  const dialog = await screen.findByRole('dialog', { name: 'Passphrase' });
  await user.type(
    within(dialog).getByLabelText(/^Passphrase/, { selector: 'input' }),
    PASSPHRASE,
  );
  await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
  // Deriving the key takes a moment.
  await waitFor(
    () =>
      expect(screen.queryByTestId('passphrase-banner')).not.toBeInTheDocument(),
    { timeout: 30_000 },
  );
}

/** The network as the interview last wrote it. */
const storedNetwork = () => {
  if (lastSynced === undefined) throw new Error('Nothing was written');
  return lastSynced.network;
};

const storedValue = (id: string, attribute: string) =>
  storedNetwork().nodes.find((node) => node[entityPrimaryKeyProperty] === id)?.[
    entityAttributesProperty
  ][attribute];

/**
 * The Label of every person, read from the network as it was stored, as any
 * later stage reads it; encrypted names are decrypted first.
 */
async function labelsAsStored({ payload, name }: Family) {
  const { nodes, edges } = storedNetwork();
  const key = await deriveInterviewKey(PASSPHRASE, payload.id);
  const readable = await Promise.all(
    nodes.map(async (node): Promise<NcNode> => {
      const nodeId = node[entityPrimaryKeyProperty];
      const data = node[entityAttributesProperty][name];
      const iv = node[entitySecureAttributesMeta]?.[name]?.iv;
      if (!Array.isArray(data) || iv === undefined) return node;
      return {
        [entityPrimaryKeyProperty]: nodeId,
        type: node.type,
        [entityAttributesProperty]: {
          ...node[entityAttributesProperty],
          [name]: await decryptValue(
            key,
            { iv, data: data as number[] },
            { nodeId, variableId: name },
          ),
        },
      };
    }),
  );
  const codebook = payload.protocol.codebook as Parameters<
    typeof evaluateNodeLabel
  >[0]['codebook'];
  return Object.fromEntries(
    readable.map((node) => [
      node[entityPrimaryKeyProperty],
      evaluateNodeLabel({
        node,
        codebook,
        locale: 'en',
        formatters: formattersIn('en'),
        network: createNetworkIndex(readable),
        connectivity: buildConnectivityIndex(readable, edges),
        today: TODAY,
      }).text,
    ]),
  );
}

const nameAndRelationship = ({
  nameValue,
  relationshipValue,
}: LabelParts): string => `${nameValue} (${relationshipValue})`;

/** A Label with the number of people in the interview, counted by a dynamic
 * attribute of the interview, and whether the person has a partner, a
 * Boolean of the node that asks about its edges. */
const countAndPartner = ({
  si,
  personType,
  edgeType,
  kind,
  nameValue,
}: LabelParts): string => {
  const interview = { entity: 'interview' } as const;
  const owner = { entity: 'node', type: personType } as const;
  const count = si.addDynamicAttribute(interview, {
    name: 'people',
    type: 'number',
    value: {
      value: dynamicValueNameFor({
        kind: 'function',
        id: si.addFunction(interview, {
          function: 'numberOfNodes',
          nodeType: personType,
        }).id,
      }),
    },
  });
  const isPartnered = si.addDynamicAttribute(owner, {
    name: 'is partnered',
    type: 'boolean',
    conditionId: si.addCondition(owner, {
      about: 'node',
      rules: [
        {
          id: createProtocolObjectId(),
          type: 'edge',
          options: {
            type: edgeType,
            attribute: kind,
            operator: 'INCLUDES',
            value: ['partner'],
          },
        },
      ],
    }).id,
  });
  const countValue = dynamicValueNameFor({
    kind: 'interviewDynamicAttribute',
    id: count.id,
  });
  const partnered = dynamicValueNameFor({
    kind: 'dynamicAttribute',
    role: 'node',
    id: isPartnered.id,
  });
  return `${nameValue}, 1 of {${countValue}}{${partnered}, select, true {, partnered} other {}}`;
};

describe('the Label on the Family Pedigree', () => {
  it('shows the words and the relationship of someone unnamed before either is saved', async () => {
    const { payload, name, relationship } = await renderFamily({
      label: nameAndRelationship,
      question: true,
    });

    expect(shownOn('mum')).toBe('Mother (parent)');
    expect(symbolOf('mum')).toHaveAccessibleName('Mother (parent)');
    expect(shownOn('dad')).toBe('Tom (parent)');

    const user = userEvent.setup();
    await user.click(symbolOf('mum'));
    await screen.findByTestId('pedigree-person-panel');
    // The researcher's question shows the same Label.
    expect(
      within(panel()).getByText(QUESTION_START).closest('label'),
    ).toHaveTextContent('How old is Mother (parent)?');

    // The interview was given neither, and nothing was written since.
    expect(lastSynced).toBeUndefined();
    const mum = payload.network.nodes.find(
      (node) => node[entityPrimaryKeyProperty] === 'mum',
    );
    // A blank name is no name.
    expect(mum?.[entityAttributesProperty][name]).toBe('');
    expect(mum?.[entityAttributesProperty][relationship]).toEqual([]);
  });

  it.each(['Next', 'Previous'] as const)(
    'shows what is stored when the participant leaves with %s',
    async (direction) => {
      const drawn = await renderFamily({
        label: nameAndRelationship,
        sisters: true,
      });
      const shown = shownOnEveryone();
      expect(shown).toMatchObject({
        mum: 'Mother (parent)',
        sis1: 'Sister 1 (sibling)',
      });

      await leave(userEvent.setup(), direction);

      expect(await labelsAsStored(drawn)).toEqual({
        ...shown,
        // The participant has no relationship to themselves.
        ego: 'You ()',
      });
      expect(shown.ego).toBe('You ()');
      expect(storedValue('mum', drawn.name)).toBe('Mother');
    },
  );

  it('shows what is stored when names are encrypted, once the passphrase is entered', async () => {
    const drawn = await renderFamily({
      label: nameAndRelationship,
      encrypted: true,
    });
    const user = userEvent.setup();
    // A name that is locked is shown by the person's words, not by a lock.
    expect(shownOn('dad')).toBe('Father (parent)');
    await enterPassphrase(user);
    await waitFor(() => expect(shownOn('dad')).toBe('Tom (parent)'));
    const shown = shownOnEveryone();
    expect(shown.mum).toBe('Mother (parent)');

    await leave(user, 'Next');

    await waitFor(() =>
      expect(Array.isArray(storedValue('mum', drawn.name))).toBe(true),
    );
    expect(await labelsAsStored(drawn)).toEqual(shown);
  }, 60_000);

  it('saves no words on going back while names are locked', async () => {
    const { name, relationship } = await renderFamily({
      label: nameAndRelationship,
      encrypted: true,
    });
    expect(shownOn('mum')).toBe('Mother (parent)');

    await leave(userEvent.setup(), 'Previous');

    expect(storedValue('mum', name)).toBe('');
    expect(storedValue('mum', relationship)).toEqual(['parent']);
  }, 60_000);

  it('saves no words on going back before the choice of words is made', async () => {
    const { name, relationship } = await renderFamily({
      label: nameAndRelationship,
      wordingNotChosen: true,
    });
    // Until then, the words that assume no gender are shown.
    expect(shownOn('mum')).toBe('Egg parent (parent)');

    await leave(userEvent.setup(), 'Previous');

    expect(storedValue('mum', name)).toBe('');
    expect(storedValue('mum', relationship)).toEqual(['parent']);
  });

  it('restores everyone’s words when a change is undone, and never stores them', async () => {
    const { name } = await renderFamily({ sisters: true });
    const before = shownOnEveryone();
    expect(before).toMatchObject({ sis1: 'Sister 1', sis2: 'Sister 2' });
    const user = userEvent.setup();

    // A partner whose name is the words that one of the sisters has.
    await openAdding(user, 'ego', 'partner');
    await user.type(
      within(panel()).getByRole('textbox', { name: /^Name/ }),
      'Sister 1',
    );
    await user.click(within(panel()).getByRole('radio', { name: 'Female' }));
    // The first answer goes on to the questions about the relationship.
    await user.click(
      await within(panel()).findByRole('radio', { name: 'Yes' }),
    );
    await user.click(within(panel()).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(
        screen.queryByTestId('pedigree-person-panel'),
      ).not.toBeInTheDocument(),
    );
    expect(shownOn('sis1')).toBe('Sister 2');
    expect(shownOn('sis2')).toBe('Sister 3');

    await user.click(screen.getByTestId('pedigree-undo'));
    await waitFor(() => expect(shownOnEveryone()).toEqual(before));
    await waitFor(() =>
      expect(
        storedNetwork().nodes.map((node) => [
          node[entityPrimaryKeyProperty],
          node[entityAttributesProperty][name],
        ]),
      ).toEqual([
        ['ego', ''],
        ['mum', ''],
        ['dad', 'Tom'],
        ['sis1', ''],
        ['sis2', ''],
      ]),
    );
  }, 30_000);

  it('changes the words with the language of the interview, and writes nothing', async () => {
    await renderFamily({ spanish: true });
    expect(shownOn('mum')).toBe('Mother');
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Display options' }));
    const options = await screen.findByRole('dialog', {
      name: 'Display options',
    });
    await user.click(within(options).getByRole('radio', { name: /Español/i }));

    await waitFor(() => expect(shownOn('mum')).toBe('Madre'));
    expect(shownOn('dad')).toBe('Tom');
    expect(lastSynced).toBeUndefined();
  });

  it('shows the participant by the name their node has, and still says "you" to them', async () => {
    await renderFamily({ names: { ego: 'Ari', dad: 'Tom' } });
    expect(shownOn('ego')).toBe('Ari');
    expect(symbolOf('ego')).toHaveAccessibleName('You');

    await userEvent.setup().click(symbolOf('ego'));
    await screen.findByTestId('pedigree-person-panel');
    expect(
      within(panel()).getByRole('heading', { name: /\byour?\b/i }),
    ).toBeInTheDocument();
    expect(within(panel()).queryByText(/Ari/)).toBeNull();
  });

  it('draws a blank symbol for a blank Label, and names the person by their name or words', async () => {
    await renderFamily({
      label: ({ nameValue }) =>
        `{${nameValue.slice(1, -1)}, select, missing {} other {}}`,
    });
    expect(shownOn('mum')).toBe('');
    expect(symbolOf('mum')).toHaveAccessibleName('Mother');
    expect(shownOn('dad')).toBe('');
    expect(symbolOf('dad')).toHaveAccessibleName('Tom');
  });

  it('gives the person being added the Node number they will have', async () => {
    await renderFamily({
      label: ({ si, personType, nameValue }) => {
        const number = si.addFunction(
          { entity: 'node', type: personType },
          { function: 'nodeNumber', about: 'node' },
        );
        return `${nameValue} {${dynamicValueNameFor({ kind: 'function', id: number.id })}}`;
      },
      question: true,
    });
    expect(shownOn('dad')).toBe('Tom 3');
    const user = userEvent.setup();
    await openAdding(user, 'ego', 'partner');
    await waitFor(() => expect(shownOn(addedId())).toBe('Partner 4'));
    // So does the question about them.
    expect(
      within(panel()).getByText(QUESTION_START).closest('label'),
    ).toHaveTextContent('How old is Partner 4?');
  });

  it('counts the person being added in the questions about them, as on the canvas', async () => {
    // The number of people, which the interview's own dynamic attribute counts,
    // and whether the person has a relationship, which the Label asks and a
    // dynamic attribute of the person, which the question shows itself.
    let everyone = '';
    let connected = '';
    await renderFamily({
      label: ({ si, personType, edgeType }) => {
        const count = si.addFunction(
          { entity: 'interview' },
          { function: 'numberOfNodes', nodeType: personType },
        );
        const { id } = si.addDynamicAttribute(
          { entity: 'interview' },
          {
            name: 'family_size',
            type: 'number',
            value: {
              value: dynamicValueNameFor({ kind: 'function', id: count.id }),
            },
          },
        );
        everyone = `{${dynamicValueNameFor({ kind: 'interviewDynamicAttribute', id })}}`;
        const joined = si.addCondition(
          { entity: 'node', type: personType },
          {
            about: 'node',
            rules: [
              {
                type: 'edge',
                id: createProtocolObjectId(),
                options: { type: edgeType, count: 'GREATER_THAN', value: 0 },
              },
            ],
          },
        );
        const { id: connectedId } = si.addDynamicAttribute(
          { entity: 'node', type: personType },
          {
            name: 'connected',
            type: 'number',
            value: {
              cases: [
                { conditionId: joined.id, when: 'met', value: { number: 1 } },
              ],
              otherwise: { number: 0 },
            },
          },
        );
        connected = `{${dynamicValueNameFor({ kind: 'dynamicAttribute', role: 'node', id: connectedId })}}`;
        const name = dynamicValueNameFor({
          kind: 'condition',
          conditionId: joined.id,
        });
        return `{${name}, select, true {joined} other {alone}} ${everyone}`;
      },
      question: () => {
        const shown = dynamicValueNameFor({ kind: 'label', role: 'node' });
        return `How old is {${shown}} (${everyone}, ${connected})?`;
      },
    });
    expect(shownOn('dad')).toBe('joined 3');
    const user = userEvent.setup();

    await user.click(symbolOf('mum'));
    await screen.findByTestId('pedigree-person-panel');
    const question = () =>
      within(panel()).getByText(QUESTION_START).closest('label');
    expect(question()).toHaveTextContent('How old is joined 3 (3, 1)?');
    await user.click(within(panel()).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(
        screen.queryByTestId('pedigree-person-panel'),
      ).not.toBeInTheDocument(),
    );

    // The child, and the other parent who is added with them.
    await openAdding(user, 'ego', 'child');
    await waitFor(() => expect(shownOn(addedId())).toBe('joined 5'));
    expect(shownOn('dad')).toBe('joined 5');
    expect(question()).toHaveTextContent('How old is joined 5 (5, 1)?');
  });

  it('asks about the person being added by the Label that is drawn, until the panel has closed', async () => {
    await renderFamily({ label: nameAndRelationship, question: true });
    const user = userEvent.setup();
    await openAdding(user, 'ego', 'partner');
    await waitFor(() => expect(shownOn(addedId())).toBe('Partner (partner)'));
    const question = () =>
      within(panel()).getByText(QUESTION_START).closest('label');
    expect(question()).toHaveTextContent('How old is Partner (partner)?');

    // Cancel takes them off the canvas while the panel is still closing, which
    // lasts here until its animation is finished.
    const { promise: finished, resolve: finish } =
      Promise.withResolvers<void>();
    globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
    Element.prototype.getAnimations = () => [
      { finished, playState: 'running' } as unknown as Animation,
    ];
    try {
      const id = addedId();
      await user.click(within(panel()).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(drawnIds()).not.toContain(id));
      expect(question()).toHaveTextContent('How old is Partner (partner)?');
    } finally {
      finish();
      globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
      Reflect.deleteProperty(Element.prototype, 'getAnimations');
    }
    await waitFor(() =>
      expect(
        screen.queryByTestId('pedigree-person-panel'),
      ).not.toBeInTheDocument(),
    );
  });

  it('lets a long kinship word break inside a symbol, wherever the Label shows it', async () => {
    await renderFamily({ label: ({ nameValue }) => `★ ${nameValue}` });
    const user = userEvent.setup();
    await openAdding(user, 'mum', 'parent');
    await user.click(within(panel()).getByRole('radio', { name: 'Female' }));
    await user.click(
      await within(panel()).findByRole('radio', { name: 'Biological parent' }),
    );
    await waitFor(() =>
      expect(shownOn(addedId())).toBe('★ Maternal grandmother'),
    );
    const symbol = symbolOf(addedId());
    expect(symbol.textContent).toContain('grand\u00ADmother');
    // A screen reader is given the word without the break points.
    expect(symbol.getAttribute('aria-label')).toContain('Maternal grandmother');
  });

  it('reads counts and edges from the family as it is drawn, with the person being added', async () => {
    await renderFamily({ label: countAndPartner });
    expect(shownOn('ego')).toBe('You, 1 of 3');
    const user = userEvent.setup();

    // Neither they nor the tie to them is saved.
    await openAdding(user, 'ego', 'partner');
    await waitFor(() => expect(shownOn('ego')).toBe('You, 1 of 4, partnered'));
    expect(shownOn(addedId())).toBe('Partner, 1 of 4, partnered');
    expect(shownOn('mum')).toBe('Mother, 1 of 4');
  });

  it('tells apart two named people whose Labels read the same, but not two with the same typed name', async () => {
    const initials = ({ si, personType, nameValue }: LabelParts) => {
      const use = si.addFunction({ entity: 'node', type: personType }, {
        function: 'initials',
        from: { value: nameValue.slice(1, -1) },
      } as Parameters<typeof si.addFunction>[1]);
      return `{${dynamicValueNameFor({ kind: 'function', id: use.id })}}`;
    };
    await renderFamily({
      label: initials,
      sisters: true,
      names: { sis1: 'Ann Bell', sis2: 'Amy Boyd' },
    });
    expect([shownOn('sis1'), shownOn('sis2')]).toEqual(['AB', 'AB']);
    const names = ['sis1', 'sis2'].map((id) =>
      symbolOf(id).getAttribute('aria-label'),
    );
    expect(new Set(names).size).toBe(2);
  });

  it('leaves two equal typed names as they were typed', async () => {
    await renderFamily({ sisters: true, names: { sis1: 'Ann', sis2: 'Ann' } });
    expect(symbolOf('sis1')).toHaveAccessibleName('Ann');
    expect(symbolOf('sis2')).toHaveAccessibleName('Ann');
  });

  it('describes a parent being added to a named person by that person’s name, not by their Label', async () => {
    await renderFamily({ label: ({ nameValue }) => `★ ${nameValue}` });
    expect(shownOn('dad')).toBe('★ Tom');
    const user = userEvent.setup();
    await openAdding(user, 'dad', 'parent');
    await waitFor(() => expect(shownOn(addedId())).toMatch(/^★ Tom’s /));
    expect(shownOn(addedId())).not.toContain('★ ★');
  });

  it('shows a lock for another encrypted answer that the Label shows, until the passphrase is entered', async () => {
    const drawn = await family({ label: ({ nameValue }) => nameValue });
    // A second encrypted attribute, which the stage neither asks nor fills in.
    const definition = personDefinitionOf(drawn.payload);
    const secret = createProtocolObjectId();
    definition.variables[secret] = {
      name: 'secret',
      type: 'text',
      component: 'Text',
      encrypted: true,
    };
    definition.label = {
      en: `{${dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId: secret })}}`,
    };
    const key = await deriveInterviewKey(PASSPHRASE, drawn.payload.id);
    const stored = await encryptValue(key, 'Rosebud', {
      nodeId: 'mum',
      variableId: secret,
    });
    const mum = drawn.payload.network.nodes.find(
      (node) => node[entityPrimaryKeyProperty] === 'mum',
    );
    if (mum === undefined) throw new Error('No mother');
    mum[entityAttributesProperty][secret] = stored.data;
    mum[entitySecureAttributesMeta] = { [secret]: { iv: stored.iv } };
    render(
      <StoryInterviewShell rawPayload={SuperJSON.stringify(drawn.payload)} />,
      { wrapper: WithoutMotion },
    );
    await screen.findAllByTestId('pedigree-person');
    expect(shownOn('mum')).toBe(LOCK);

    await enterPassphrase(userEvent.setup());
    await waitFor(() => expect(shownOn('mum')).toBe('Rosebud'));
  }, 60_000);
});
