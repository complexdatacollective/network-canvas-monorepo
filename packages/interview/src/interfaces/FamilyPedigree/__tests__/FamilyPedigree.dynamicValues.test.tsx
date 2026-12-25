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
import { SyntheticInterview } from '@codaco/protocol-utilities';
import {
  asEntityAttributeReference,
  createProtocolObjectId,
  dynamicValueNameFor,
  type FramingSetting,
  printContentDocument,
  readContentDocument,
  TRUE_CASE,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  entitySecureAttributesMeta,
} from '@codaco/shared-consts';

import { testId } from '../../../__tests__/testIds';
import StoryInterviewShell from '../../../storybook-support/StoryInterviewShell';
import {
  deriveInterviewKey,
  encryptValue,
} from '../../Anonymisation/encryptionFormat';
import { withoutSoftHyphens } from '../generatedLabels';
import { nameFingerprint } from '../model';

vi.mock('../../../hooks/useMediaQuery', () => ({ default: () => false }));

const IS_PARTICIPANT = '7d0c3c1e-2a7e-4f3b-9c55-0a6f1e2b3c4d';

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
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
    DOMRect.fromRect({ width: MEASURED_SIZE, height: MEASURED_SIZE }),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

// The name of the node type. The starting Label shows it, with the number of
// the node, only for someone with neither a name nor words: never on the
// pedigree, where everyone has one or the other.
const TYPE_LABEL = 'Family member';
const PASSPHRASE = 'correct horse battery staple';

type InterviewOptions = {
  /** The protocol's only language. */
  locale?: 'de';
  framing?: FramingSetting;
  /** The framing the participant chose on an earlier visit. */
  chosenFraming?: 'gendered' | 'gamete';
  /** The mother's sex at birth: unknown when null. */
  mumSex?: 'female' | null;
  /** The label a visit saved as the mother's name, still hers. */
  mumSavedLabel?: string;
  /** The mother's answer to another of the researcher's questions. */
  mumOccupation?: string;
  /** The mother's name, encrypted with the key of `PASSPHRASE`. */
  mumEncryptedName?: string;
  /** Her encrypted name is the label a visit saved, still hers. */
  encryptedNameIsSavedLabel?: boolean;
  /** Two unnamed sisters of the participant, children of both parents. */
  sisters?: boolean;
  /** The age question must be answered. */
  required?: boolean;
  /** The form asks its questions only of the participant (a conditional section). */
  onlyOfParticipant?: boolean;
  /**
   * The form asks its questions only of someone with a label (a conditional section
   * on the node's label), which everyone on the canvas has.
   */
  onlyWhileLabelled?: boolean;
  /**
   * The protocol is also in French, whose form alone asks whether someone
   * smokes; the English form asks the age question only of a smoker (a
   * conditional section). The mother's answer, that she smokes, is stored.
   */
  smokingAskedOnlyInFrench?: boolean;
  /**
   * The protocol is also in French, whose form alone asks for a nickname,
   * which the study encrypts; the English form asks only the age question.
   * The mother's nickname is stored encrypted with the key of `PASSPHRASE`.
   */
  encryptedQuestionOnlyInFrench?: boolean;
  /**
   * The form asks the age question only of someone whose name, or whose
   * nickname, has an answer (a conditional section). With `'nickname'`, the form
   * first asks for a nickname, which the study encrypts, and the mother's
   * nickname is stored encrypted with the key of `PASSPHRASE`. With
   * `'name'`, give `mumEncryptedName` too.
   */
  ageOnlyIfAnswered?: 'name' | 'nickname';
};

const HAS_ANSWER = testId('condition has answer');
const HAS_ANSWER_RULE = testId('rule has answer');

// The question is worded the same in either language: what a German
// protocol changes here is the word the stage supplies for a relative.
const QUESTION = `How old is {${dynamicValueNameFor({ kind: 'label', role: 'node' })}}?`;
const QUESTION_START = /^How old is/;

/**
 * The participant, their unnamed mother and their father Tom, on a pedigree
 * stage whose question shows the node label ("Node label" in Architect),
 * followed by an information screen. The stage does not ask about gender
 * identity, so each relative's words follow their sex at birth.
 */
async function interview({
  locale,
  framing,
  chosenFraming,
  mumSex = 'female',
  mumSavedLabel,
  mumOccupation,
  mumEncryptedName,
  encryptedNameIsSavedLabel = false,
  sisters = false,
  required = false,
  onlyOfParticipant = false,
  onlyWhileLabelled = false,
  smokingAskedOnlyInFrench = false,
  encryptedQuestionOnlyInFrench = false,
  ageOnlyIfAnswered,
}: InterviewOptions = {}) {
  const language = locale ?? 'en-US';
  const si = new SyntheticInterview(1);
  if (locale) si.setLocalization({ defaultLocale: locale, locales: [locale] });
  if (smokingAskedOnlyInFrench || encryptedQuestionOnlyInFrench) {
    si.setLocalization({ defaultLocale: language, locales: [language, 'fr'] });
  }
  const relatives = si.addNodeType({ name: TYPE_LABEL });
  const stage = si.addStage('FamilyPedigree', {
    subject: { entity: 'node', types: [relatives.id] },
    prompt: 'Add the members of your family.',
    askGenderIdentity: false,
    ...(framing ? { framing } : {}),
  });
  stage.addFormField({
    component: 'Number',
    prompt: { [language]: QUESTION },
    ...(required ? { validation: { required: true } } : {}),
  });
  const occupation =
    mumOccupation === undefined
      ? undefined
      : relatives.addVariable({
          name: 'occupation',
          type: 'text',
          component: 'Text',
        }).id;
  if (occupation) {
    stage.addFormField({
      component: 'Text',
      variable: occupation,
      prompt: { [language]: 'Occupation' },
    });
  }
  const smokes = smokingAskedOnlyInFrench
    ? relatives.addVariable({
        name: 'smokes',
        type: 'boolean',
        component: 'Boolean',
      }).id
    : undefined;
  if (smokes) {
    stage.addFormField({
      component: 'Boolean',
      variable: smokes,
      prompt: { fr: 'Fume ?' },
    });
  }
  const nickname = encryptedQuestionOnlyInFrench
    ? relatives.addVariable({
        name: 'nickname',
        type: 'text',
        component: 'Text',
        encrypted: true,
      }).id
    : undefined;
  if (nickname) {
    stage.addFormField({
      component: 'Text',
      variable: nickname,
      prompt: { fr: 'Surnom' },
    });
  }
  const protectedNickname =
    ageOnlyIfAnswered === 'nickname'
      ? relatives.addVariable({
          name: 'protected nickname',
          type: 'text',
          component: 'Text',
          encrypted: true,
        }).id
      : undefined;
  if (protectedNickname) {
    stage.addFormField({
      component: 'Text',
      variable: protectedNickname,
      prompt: { [language]: 'Nickname' },
    });
  }
  const sex = (value: 'female' | 'male' | null) =>
    value === null ? {} : { [stage.sexAssignedAtBirth]: [value] };
  si.addManualNode(stage.id, stage.personType, 'ego', {
    [stage.ego]: true,
    ...sex('female'),
  });
  si.addManualNode(stage.id, stage.personType, 'mum', {
    [stage.ego]: false,
    ...sex(mumSex),
    ...(mumSavedLabel === undefined ? {} : { [stage.name]: mumSavedLabel }),
    ...(occupation === undefined ? {} : { [occupation]: mumOccupation }),
    ...(smokes === undefined ? {} : { [smokes]: true }),
  });
  si.addManualNode(stage.id, stage.personType, 'dad', {
    [stage.ego]: false,
    ...sex('male'),
    [stage.name]: 'Tom',
  });
  const children = ['ego', ...(sisters ? ['sis1', 'sis2'] : [])];
  for (const child of children) {
    if (child !== 'ego') {
      si.addManualNode(stage.id, stage.personType, child, {
        [stage.ego]: false,
        ...sex('female'),
      });
    }
    si.addManualEdge(stage.edgeType, `mum-${child}`, 'mum', child, {
      [stage.kind]: ['biological'],
      [stage.gestationalCarrier]: mumSex === 'female',
    });
    si.addManualEdge(stage.edgeType, `dad-${child}`, 'dad', child, {
      [stage.kind]: ['biological'],
    });
  }
  si.addInformationStage({ title: 'After the pedigree', text: 'Done.' });

  const metadata = {
    ...(chosenFraming ? { framing: chosenFraming } : {}),
    ...(mumSavedLabel === undefined
      ? {}
      : { generatedLabels: { mum: nameFingerprint(mumSavedLabel) } }),
  };
  const payload = si.getInterviewPayload({
    currentStep: 0,
    ...(Object.keys(metadata).length > 0
      ? { stageMetadata: { 0: metadata } as never }
      : {}),
  });

  if (onlyOfParticipant) {
    const pedigree = payload.protocol.stages[0];
    if (pedigree?.type !== 'FamilyPedigree' || pedigree.form === undefined) {
      throw new Error('No person form');
    }
    // A condition that the person is the participant shows the form.
    pedigree.conditions = {
      [IS_PARTICIPANT]: {
        about: 'node',
        rules: [
          {
            type: 'node',
            id: createProtocolObjectId(),
            options: {
              type: stage.personType,
              attribute: asEntityAttributeReference(stage.ego),
              operator: 'EXACTLY',
              value: true,
            },
          },
        ],
      },
    };
    pedigree.form.content = Object.fromEntries(
      Object.entries(pedigree.form.content).map(([tag, text]) => [
        tag,
        printContentDocument([
          {
            kind: 'logic',
            logic: {
              kind: 'conditions',
              versions: [
                {
                  conditionId: IS_PARTICIPANT,
                  when: 'met',
                  content: readContentDocument(text).nodes,
                },
              ],
              otherwise: [],
            },
          },
        ]),
      ]),
    );
  }

  if (onlyWhileLabelled) {
    const pedigree = payload.protocol.stages[0];
    if (pedigree?.type !== 'FamilyPedigree' || pedigree.form === undefined) {
      throw new Error('No person form');
    }
    pedigree.form.content = Object.fromEntries(
      Object.entries(pedigree.form.content).map(([tag, text]) => [
        tag,
        printContentDocument([
          {
            kind: 'logic',
            logic: {
              kind: 'answers',
              value: dynamicValueNameFor({ kind: 'label', role: 'node' }),
              missing: [],
              versions: [],
              other: readContentDocument(text).nodes,
            },
          },
        ]),
      ]),
    );
  }

  if (smokes !== undefined) {
    const pedigree = payload.protocol.stages[0];
    if (pedigree?.type !== 'FamilyPedigree' || pedigree.form === undefined) {
      throw new Error('No person form');
    }
    const smoking = pedigree.form.fields.find(
      (field) => field.variable === smokes,
    );
    const age = pedigree.form.fields.find((field) => field !== smoking);
    if (smoking === undefined || age === undefined) {
      throw new Error('No smoking and age questions');
    }
    const ageField = { kind: 'field', fieldId: age.id } as const;
    pedigree.form.content = {
      [language]: printContentDocument([
        {
          kind: 'logic',
          logic: {
            kind: 'answers',
            value: dynamicValueNameFor({
              kind: 'attribute',
              role: 'node',
              variableId: smokes,
            }),
            missing: [],
            versions: [{ caseKey: TRUE_CASE, content: [ageField] }],
            other: [],
          },
        },
      ]),
      fr: printContentDocument([
        { kind: 'field', fieldId: smoking.id },
        ageField,
      ]),
    };
    age.prompt = { ...age.prompt, fr: 'Quel âge ?' };
  }

  if (nickname !== undefined) {
    const pedigree = payload.protocol.stages[0];
    if (pedigree?.type !== 'FamilyPedigree' || pedigree.form === undefined) {
      throw new Error('No person form');
    }
    const nicknameField = pedigree.form.fields.find(
      (field) => field.variable === nickname,
    );
    const age = pedigree.form.fields.find((field) => field !== nicknameField);
    if (nicknameField === undefined || age === undefined) {
      throw new Error('No nickname and age questions');
    }
    const ageField = { kind: 'field', fieldId: age.id } as const;
    pedigree.form.content = {
      [language]: printContentDocument([ageField]),
      fr: printContentDocument([
        { kind: 'field', fieldId: nicknameField.id },
        ageField,
      ]),
    };
    age.prompt = { ...age.prompt, fr: 'Quel âge ?' };
    // Given on an earlier visit protected with the passphrase.
    const key = await deriveInterviewKey(PASSPHRASE, payload.id);
    const encrypted = await encryptValue(key, 'Jules', {
      nodeId: 'mum',
      variableId: nickname,
    });
    const mum = payload.network.nodes.find(
      (node) => node[entityPrimaryKeyProperty] === 'mum',
    );
    if (!mum) throw new Error('No mother in the network');
    mum[entityAttributesProperty][nickname] = encrypted.data;
    mum[entitySecureAttributesMeta] = { [nickname]: { iv: encrypted.iv } };
  }

  if (ageOnlyIfAnswered !== undefined) {
    const pedigree = payload.protocol.stages[0];
    if (pedigree?.type !== 'FamilyPedigree' || pedigree.form === undefined) {
      throw new Error('No person form');
    }
    const read =
      ageOnlyIfAnswered === 'name' ? stage.name : (protectedNickname ?? '');
    // "Show if" the name or the nickname has an answer: the only question
    // that a rule can ask of an encrypted answer.
    pedigree.conditions = {
      [HAS_ANSWER]: {
        about: 'node',
        rules: [
          {
            type: 'node',
            id: HAS_ANSWER_RULE,
            options: {
              type: relatives.id,
              attribute: asEntityAttributeReference(read),
              operator: 'EXISTS',
            },
          },
        ],
      },
    };
    const nicknameField = pedigree.form.fields.find(
      (field) => field.variable === protectedNickname,
    );
    const age = pedigree.form.fields.find((field) => field !== nicknameField);
    if (age === undefined) throw new Error('No age question');
    pedigree.form.content = {
      [language]: printContentDocument([
        ...(nicknameField === undefined
          ? []
          : [{ kind: 'field', fieldId: nicknameField.id } as const]),
        {
          kind: 'logic',
          logic: {
            kind: 'conditions',
            versions: [
              {
                conditionId: HAS_ANSWER,
                when: 'met',
                content: [{ kind: 'field', fieldId: age.id }],
              },
            ],
            otherwise: [],
          },
        },
      ]),
    };
    if (protectedNickname !== undefined) {
      // Given on an earlier visit protected with the passphrase.
      const key = await deriveInterviewKey(PASSPHRASE, payload.id);
      const encrypted = await encryptValue(key, 'Jules', {
        nodeId: 'mum',
        variableId: protectedNickname,
      });
      const mum = payload.network.nodes.find(
        (node) => node[entityPrimaryKeyProperty] === 'mum',
      );
      if (!mum) throw new Error('No mother in the network');
      mum[entityAttributesProperty][protectedNickname] = encrypted.data;
      mum[entitySecureAttributesMeta] = {
        [protectedNickname]: { iv: encrypted.iv },
      };
    }
  }

  if (mumEncryptedName !== undefined) {
    // Saved encrypted on an earlier visit protected with the passphrase.
    const relativeType = payload.protocol.codebook.node?.[relatives.id] as {
      variables: Record<string, { encrypted?: boolean }>;
    };
    const name = relativeType.variables[stage.name];
    if (name) name.encrypted = true;
    const key = await deriveInterviewKey(PASSPHRASE, payload.id);
    const encrypted = await encryptValue(key, mumEncryptedName, {
      nodeId: 'mum',
      variableId: stage.name,
    });
    const mum = payload.network.nodes.find(
      (node) => node[entityPrimaryKeyProperty] === 'mum',
    );
    if (!mum) throw new Error('No mother in the network');
    mum[entityAttributesProperty][stage.name] = encrypted.data;
    if (encryptedNameIsSavedLabel) {
      payload.stageMetadata = {
        0: {
          ...metadata,
          generatedLabels: { mum: nameFingerprint(encrypted.data) },
        },
      };
    }
    mum[entitySecureAttributesMeta] = { [stage.name]: { iv: encrypted.iv } };
  }

  render(<StoryInterviewShell rawPayload={SuperJSON.stringify(payload)} />, {
    wrapper: WithoutMotion,
  });
  await screen.findAllByTestId('pedigree-person');
}

function WithoutMotion({ children }: { children: ReactNode }) {
  return (
    <AnimationProvider disableAnimations reducedMotion="always">
      {children}
    </AnimationProvider>
  );
}

const symbolOf = (id: string) => {
  const node = document.querySelector(`[data-person-id="${id}"]`);
  if (!(node instanceof HTMLElement)) throw new Error(`No ${id} drawn`);
  // The canvas is hidden from assistive technology while the panel is open.
  return within(node).getAllByRole('button', { hidden: true })[0]!;
};

/** The label drawn in a symbol, as it reads without the soft hyphens a
 * long word may break at. */
const canvasLabel = (id: string) =>
  withoutSoftHyphens(symbolOf(id).textContent ?? '').trim();

/** The ids of the symbols drawn for the relatives being added. */
const addedIds = () =>
  screen
    .getAllByTestId('pedigree-person')
    .map((node) => node.getAttribute('data-person-id'))
    .filter(
      (id): id is string =>
        id !== null && !['ego', 'mum', 'dad', 'sis1', 'sis2'].includes(id),
    );

/** The id of the symbol drawn for the relative being added. */
const addedId = () => {
  const [added] = addedIds();
  if (!added) throw new Error('No relative being added is drawn');
  return added;
};

const panel = () => screen.getByTestId('pedigree-person-panel');

/** The node label the panel's question shows, as it is drawn on screen. */
const questionValue = () => {
  const question = within(panel()).getByText(QUESTION_START);
  const caption = question.closest('label') ?? question;
  const values = caption.querySelectorAll('[data-dynamic-value] bdi');
  expect(values).toHaveLength(1);
  return values[0]?.textContent;
};

async function openPanelOf(id: string) {
  const user = userEvent.setup();
  await user.click(symbolOf(id));
  await screen.findByTestId('pedigree-person-panel');
  return user;
}

const nameBox = () => within(panel()).getByRole('textbox', { name: /^Name/ });

async function saveAndClose(user: ReturnType<typeof userEvent.setup>) {
  await user.click(within(panel()).getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(
      screen.queryByTestId('pedigree-person-panel'),
    ).not.toBeInTheDocument(),
  );
}

describe('the node label in a Family Pedigree panel’s questions', () => {
  it('calls an unnamed relative by the label the canvas draws for them', async () => {
    await interview();
    expect(canvasLabel('mum')).toBe('Mother');
    await openPanelOf('mum');

    await waitFor(() => expect(questionValue()).toBe('Mother'));
    expect(symbolOf('mum')).toHaveAccessibleName('Mother');
  });

  it('calls the participant as the canvas does', async () => {
    await interview();
    await openPanelOf('ego');

    await waitFor(() => expect(questionValue()).toBe(canvasLabel('ego')));
    expect(canvasLabel('ego')).toBe('You');
  });

  it('calls a named relative by their name', async () => {
    await interview();
    await openPanelOf('dad');

    await waitFor(() => expect(questionValue()).toBe('Tom'));
    expect(canvasLabel('dad')).toBe('Tom');
  });

  it('calls a relative being added as the canvas draws them, as the answers change', async () => {
    await interview();
    const user = userEvent.setup();
    await user.hover(symbolOf('ego'));
    await user.click(await screen.findByTestId('pedigree-menu-sibling'));
    await screen.findByTestId('pedigree-person-panel');

    await waitFor(() => expect(questionValue()).toBe(canvasLabel(addedId())));
    expect(questionValue()).toBe('Sibling');
    expect(symbolOf(addedId())).toHaveAccessibleName('Sibling');

    await user.type(nameBox(), 'Ann');
    await waitFor(() => expect(questionValue()).toBe('Ann'));
    expect(canvasLabel(addedId())).toBe('Ann');
  });

  it('calls a relative being added by the label drawn on them when another relative’s matches it', async () => {
    await interview({ mumSex: null });
    const user = userEvent.setup();
    await user.hover(symbolOf('ego'));
    await user.click(await screen.findByTestId('pedigree-menu-parent'));
    await screen.findByTestId('pedigree-person-panel');
    // The participant has both their genetic parents, so a third parent's
    // kind starts unanswered, and they are drawn by the plain word. Once
    // she is recorded as female at birth, that word matches the other
    // unnamed parent's, and only her accessible name tells the two apart.
    await user.click(within(panel()).getByRole('radio', { name: 'Female' }));
    await waitFor(() => expect(canvasLabel('mum')).toBe('Parent'));
    expect(canvasLabel(addedId())).toBe('Parent');
    expect(symbolOf(addedId())).not.toHaveAccessibleName('Parent');

    await waitFor(() => expect(questionValue()).toBe('Parent'));
  });

  it('calls a relative holding a label saved on an earlier visit by their label as it stands', async () => {
    await interview({ mumSavedLabel: 'Mother (on an earlier visit)' });
    expect(canvasLabel('mum')).toBe('Mother');
    await openPanelOf('mum');

    await waitFor(() => expect(questionValue()).toBe('Mother'));
  });

  it('calls a relative by a name typed in the same words as their saved label, as saving it will', async () => {
    await interview({ mumSavedLabel: 'Mother (on an earlier visit)' });
    const user = await openPanelOf('mum');
    await waitFor(() => expect(questionValue()).toBe('Mother'));

    await user.type(nameBox(), 'Mother (on an earlier visit)');
    await waitFor(() =>
      expect(questionValue()).toBe('Mother (on an earlier visit)'),
    );

    await saveAndClose(user);
    expect(canvasLabel('mum')).toBe('Mother (on an earlier visit)');
  });

  it('never calls an unnamed relative by an answer to another question', async () => {
    await interview({ mumOccupation: 'Teacher' });
    await openPanelOf('mum');

    await waitFor(() => expect(questionValue()).toBe('Mother'));
  });

  it('calls a relative whose name is cleared by the label saving that gives them', async () => {
    await interview();
    const user = await openPanelOf('dad');
    await waitFor(() => expect(questionValue()).toBe('Tom'));

    await user.clear(nameBox());
    await waitFor(() => expect(questionValue()).toBe('Father'));

    await saveAndClose(user);
    expect(canvasLabel('dad')).toBe('Father');
  });

  it('follows a new sex at birth for an unnamed parent, as saving it will', async () => {
    await interview({ mumSex: null });
    expect(canvasLabel('mum')).toBe('Parent');
    const user = await openPanelOf('mum');
    await waitFor(() => expect(questionValue()).toBe('Parent'));

    await user.click(within(panel()).getByRole('radio', { name: 'Female' }));
    await waitFor(() => expect(questionValue()).toBe('Mother'));

    await saveAndClose(user);
    expect(canvasLabel('mum')).toBe('Mother');
  });

  it('calls relatives sharing a word by the labels that tell them apart', async () => {
    await interview({ sisters: true });
    expect(canvasLabel('sis1')).not.toBe(canvasLabel('sis2'));
    await openPanelOf('sis2');

    await waitFor(() => expect(questionValue()).toBe(canvasLabel('sis2')));
    expect(questionValue()).toMatch(/^Sister\b./);
  });

  it('calls a relative in the protocol’s language', async () => {
    await interview({ locale: 'de' });
    const label = canvasLabel('mum');
    expect(label).not.toBe('Mother');
    await openPanelOf('mum');

    await waitFor(() => expect(questionValue()).toBe(label));
    expect(label).not.toBe(TYPE_LABEL);
  });

  it('calls a relative in the words the participant chose', async () => {
    await interview({
      framing: 'participantPreference',
      chosenFraming: 'gamete',
    });
    const label = canvasLabel('mum');
    expect(label).toBe('Egg parent');
    await openPanelOf('mum');

    await waitFor(() => expect(questionValue()).toBe(label));
  });

  it('names a required question as it reads, with no notice of missing details', async () => {
    await interview({ required: true });
    await openPanelOf('mum');

    await waitFor(() => expect(questionValue()).toBe('Mother'));
    expect(within(panel()).queryByText(/Some details are missing/)).toBeNull();
  });

  it('asks the participant a question that logic shows only to the participant', async () => {
    await interview({ onlyOfParticipant: true });
    await openPanelOf('ego');
    expect(
      within(panel()).getByRole('spinbutton', { name: /^How old is/ }),
    ).toBeVisible();
  });

  it('asks a relative no question that logic shows only to the participant', async () => {
    await interview({ onlyOfParticipant: true });
    await openPanelOf('mum');
    await waitFor(() => expect(nameBox()).toBeVisible());
    expect(
      within(panel()).queryByRole('spinbutton', { name: /^How old is/ }),
    ).toBeNull();
  });

  it('counts a required question that logic shows only to the participant as missing for them alone', async () => {
    await interview({ required: true, onlyOfParticipant: true });
    const hasMissingDetails = (id: string) =>
      document.querySelector(
        `[data-person-id="${id}"] [data-missing-details-badge]`,
      ) !== null;

    // Nobody has answered it: the participant is asked it, and their
    // relatives are not.
    await waitFor(() => expect(hasMissingDetails('ego')).toBe(true));
    expect(hasMissingDetails('mum')).toBe(false);
    expect(hasMissingDetails('dad')).toBe(false);
  });

  // Logic reads the label of the person a form describes as present, as the
  // person form does: everyone on the canvas has a label.
  it('counts a required question that logic shows only to someone with a label as missing for everyone', async () => {
    await interview({ required: true, onlyWhileLabelled: true });
    const hasMissingDetails = (id: string) =>
      document.querySelector(
        `[data-person-id="${id}"] [data-missing-details-badge]`,
      ) !== null;

    await waitFor(() => expect(hasMissingDetails('ego')).toBe(true));
    expect(hasMissingDetails('mum')).toBe(true);
    expect(hasMissingDetails('dad')).toBe(true);

    await openPanelOf('mum');
    expect(
      within(panel()).getByRole('spinbutton', { name: QUESTION_START }),
    ).toBeVisible();
  });

  // The English form does not ask whether someone smokes, so the stored
  // answer is one of the person's attributes, which the form's logic reads,
  // not one of its answers: the canvas counts what the person form asks.
  it('counts a required question that a stored answer to another language’s question shows as missing', async () => {
    await interview({ required: true, smokingAskedOnlyInFrench: true });
    const hasMissingDetails = (id: string) =>
      document.querySelector(
        `[data-person-id="${id}"] [data-missing-details-badge]`,
      ) !== null;

    await waitFor(() => expect(hasMissingDetails('mum')).toBe(true));
    expect(hasMissingDetails('dad')).toBe(false);

    await openPanelOf('mum');
    expect(
      within(panel()).getByRole('spinbutton', { name: /^How old is/ }),
    ).toBeVisible();
  });

  it('asks for no passphrase when only another language’s form asks an encrypted question', async () => {
    await interview({ encryptedQuestionOnlyInFrench: true });
    expect(screen.queryByTestId('passphrase-banner')).not.toBeInTheDocument();

    const user = await openPanelOf('mum');
    const age = within(panel()).getByRole('spinbutton', {
      name: /^How old is/,
    });
    await user.type(age, '61');
    await saveAndClose(user);

    expect(
      screen.queryByRole('dialog', { name: 'Passphrase' }),
    ).not.toBeInTheDocument();
  });

  it('calls a relative by their encrypted name once it is decrypted', async () => {
    await interview({ mumEncryptedName: 'Julie' });
    const user = userEvent.setup();
    await user.click(screen.getByTestId('passphrase-banner'));
    const dialog = await screen.findByRole('dialog', { name: 'Passphrase' });
    await user.type(
      within(dialog).getByLabelText(/^Passphrase/, { selector: 'input' }),
      PASSPHRASE,
    );
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    // Deriving the key takes a moment.
    await waitFor(() => expect(canvasLabel('mum')).toBe('Julie'), {
      timeout: 30_000,
    });
    await openPanelOf('mum');

    await waitFor(() => expect(questionValue()).toBe('Julie'));
    expect(nameBox()).toHaveValue('Julie');
  }, 60_000);

  it('calls a relative holding an encrypted label saved on an earlier visit by their label as it stands', async () => {
    await interview({
      mumEncryptedName: 'Mother (on an earlier visit)',
      encryptedNameIsSavedLabel: true,
    });
    expect(canvasLabel('mum')).toBe('Mother');
    const user = userEvent.setup();
    await user.click(screen.getByTestId('passphrase-banner'));
    const dialog = await screen.findByRole('dialog', { name: 'Passphrase' });
    await user.type(
      within(dialog).getByLabelText(/^Passphrase/, { selector: 'input' }),
      PASSPHRASE,
    );
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await waitFor(
      () =>
        expect(
          screen.queryByTestId('passphrase-banner'),
        ).not.toBeInTheDocument(),
      { timeout: 30_000 },
    );
    await openPanelOf('mum');

    // The Name question is blank, as she has no name of her own.
    expect(nameBox()).toHaveValue('');
    await waitFor(() => expect(questionValue()).toBe('Mother'));
    expect(canvasLabel('mum')).toBe('Mother');
  }, 60_000);
});

/** Enters the passphrase through the banner that asks for it, and waits for
 * the key to be in force. */
async function enterPassphrase(user: ReturnType<typeof userEvent.setup>) {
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

describe('a Family Pedigree panel before the passphrase is entered', () => {
  const lockedName = () =>
    within(panel()).getByLabelText(/^Name/, { selector: 'input' });

  it('edits a relative, keeping their protected name as stored', async () => {
    await interview({ mumEncryptedName: 'Julie', mumOccupation: 'Nurse' });
    const user = await openPanelOf('mum');

    expect(lockedName()).toBeDisabled();
    expect(lockedName()).toHaveAttribute('type', 'password');
    expect(lockedName()).not.toHaveValue('');
    expect(lockedName()).not.toHaveValue('Julie');
    const occupation = within(panel()).getByRole('textbox', {
      name: /^Occupation/,
    });
    expect(occupation).toHaveValue('Nurse');
    await user.clear(occupation);
    await user.type(occupation, 'Doctor');
    await saveAndClose(user);

    // Her name still decrypts, and the answer was saved.
    await enterPassphrase(user);
    await waitFor(() => expect(canvasLabel('mum')).toBe('Julie'));
    await openPanelOf('mum');
    expect(nameBox()).toHaveValue('Julie');
    expect(
      within(panel()).getByRole('textbox', { name: /^Occupation/ }),
    ).toHaveValue('Doctor');
  }, 60_000);

  it('shows a protected label saved on an earlier visit as no name', async () => {
    await interview({
      mumEncryptedName: 'Mother (on an earlier visit)',
      encryptedNameIsSavedLabel: true,
    });
    await openPanelOf('mum');

    expect(lockedName()).toBeDisabled();
    expect(lockedName()).toHaveAttribute('type', 'password');
    expect(lockedName()).toHaveValue('');
  });
});

// Logic that reads an answer protected by the passphrase cannot be decided
// until the passphrase is entered, so the canvas counts no question that it
// controls as missing, as the person form shows that question as a locked
// answer (`settleLockedLogic`).
describe('missing details that depend on a protected answer', () => {
  const hasMissingDetails = (id: string) =>
    document.querySelector(
      `[data-person-id="${id}"] [data-missing-details-badge]`,
    ) !== null;

  it('counts no required question that logic on a protected name controls as missing until the passphrase is entered', async () => {
    await interview({
      required: true,
      ageOnlyIfAnswered: 'name',
      mumEncryptedName: 'Julie',
    });
    expect(screen.getByTestId('passphrase-banner')).toBeInTheDocument();
    expect(hasMissingDetails('mum')).toBe(false);
    expect(hasMissingDetails('dad')).toBe(false);

    await enterPassphrase(userEvent.setup());

    // Both parents are named, and the participant is not.
    await waitFor(() => expect(hasMissingDetails('mum')).toBe(true));
    expect(hasMissingDetails('dad')).toBe(true);
    expect(hasMissingDetails('ego')).toBe(false);
  }, 60_000);

  it('counts no required question that logic on a protected answer controls as missing until the passphrase is entered', async () => {
    await interview({ required: true, ageOnlyIfAnswered: 'nickname' });
    expect(screen.getByTestId('passphrase-banner')).toBeInTheDocument();
    expect(hasMissingDetails('mum')).toBe(false);

    await enterPassphrase(userEvent.setup());

    // Only the mother has a nickname.
    await waitFor(() => expect(hasMissingDetails('mum')).toBe(true));
    expect(hasMissingDetails('dad')).toBe(false);
    expect(hasMissingDetails('ego')).toBe(false);
  }, 60_000);
});
