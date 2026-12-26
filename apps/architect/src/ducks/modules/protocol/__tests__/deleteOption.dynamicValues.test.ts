import { configureStore } from '@reduxjs/toolkit';
import { describe, expect, it } from 'vitest';

import { interviewCategoricalAttribute } from '@codaco/protocol-builder-core/testing/categoricalDynamicAttribute';
import {
  testId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  type CurrentProtocol,
  dynamicValueNameFor,
  optionCaseKey,
  validateProtocol,
} from '@codaco/protocol-validation';
import developmentProtocol from '@codaco/protocols/development';
import { actionCreators as protocolActions } from '~/ducks/modules/activeProtocol';
import { rootReducer } from '~/ducks/modules/root';
import { submitSection } from '~/protocolBuilder/sectionWrites';
import { getProtocol } from '~/selectors/protocol';

/**
 * Text on a stage chooses its wording by the participant's mood, with a
 * version for each of its options. Deleting an option takes that option's
 * version out of the text in every language, so the protocol stays valid.
 */

const MOOD = testVariableId('mood');
const HAPPY = testId('option/happy');
const SAD = testId('option/sad');
const CALM = testId('option/calm');
const SHOWING_STAGE = '4f2b11a0-3046-11ed-a33e-959cc32d37ee';
const MOOD_NAME = dynamicValueNameFor({
  kind: 'attribute',
  role: 'ego',
  variableId: MOOD,
});

const WEATHER = testId('dynamic/weather');
const WEATHER_NAME = dynamicValueNameFor({
  kind: 'interviewDynamicAttribute',
  id: WEATHER,
});

const moodText = (glad: string, blue: string, other: string) =>
  `{${MOOD_NAME}, select, missing {${other}} ${optionCaseKey(HAPPY)} {${glad}} ${optionCaseKey(SAD)} {${blue}} other {${other}}}`;

const GLAD_OPTION = {
  id: HAPPY,
  value: 'happy',
  label: { en: 'Happy', es: 'Feliz' },
};
const SAD_OPTION = {
  id: SAD,
  value: 'sad',
  label: { en: 'Sad', es: 'Triste' },
};
const CALM_OPTION = {
  id: CALM,
  value: 'calm',
  label: { en: 'Calm', es: 'Tranquilo' },
};
const OPTIONS = [GLAD_OPTION, SAD_OPTION, CALM_OPTION];

const makeStore = () => {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }),
  });
  const protocol = structuredClone(
    developmentProtocol,
  ) as unknown as CurrentProtocol;
  protocol.codebook.ego = {
    ...protocol.codebook.ego,
    variables: {
      ...protocol.codebook.ego?.variables,
      [MOOD]: {
        name: 'mood',
        type: 'categorical',
        component: 'CheckboxGroup',
        options: OPTIONS,
      },
    },
  };
  protocol.stages = protocol.stages.map((stage) =>
    stage.id === SHOWING_STAGE && stage.type === 'Information'
      ? {
          ...stage,
          content: {
            en: moodText('Glad.', 'Sorry.', 'Hello.'),
            es: moodText('Qué bien.', 'Lo siento.', 'Hola.'),
          },
        }
      : stage,
  );
  store.dispatch(protocolActions.setActiveProtocol(protocol));
  return store;
};

const shownText = (store: ReturnType<typeof makeStore>) => {
  const stage = getProtocol(store.getState())?.stages.find(
    (each) => each.id === SHOWING_STAGE,
  );
  return stage?.type === 'Information' ? stage.content : undefined;
};

const ONLY_HAPPY = (other: string, glad: string) =>
  `{${MOOD_NAME}, select, missing {${other}} ${optionCaseKey(HAPPY)} {${glad}} other {${other}}}`;

describe('deleting an option that text has a version for', () => {
  it('starts from a protocol that validates', async () => {
    const protocol = getProtocol(makeStore().getState());
    expect((await validateProtocol(protocol)).success).toBe(true);
  });

  it('takes the version out of every language when the codebook editor saves', async () => {
    const store = makeStore();
    const ego = getProtocol(store.getState())?.codebook.ego;
    if (ego === undefined) throw new Error('No ego');

    const written = await submitSection(
      store,
      { kind: 'codebookEgo' },
      {
        ...ego,
        variables: {
          ...ego.variables,
          [MOOD]: {
            ...ego.variables?.[MOOD],
            options: OPTIONS.filter((option) => option.id !== SAD),
          },
        },
      },
    );

    expect(written).toMatchObject({ status: 'written' });
    expect(shownText(store)).toEqual({
      en: ONLY_HAPPY('Hello.', 'Glad.'),
      es: ONLY_HAPPY('Hola.', 'Qué bien.'),
    });
    expect(
      (await validateProtocol(getProtocol(store.getState()))).success,
    ).toBe(true);
  });

  it('takes the version out when the option is one of a dynamic attribute of the interview', async () => {
    const store = makeStore();
    const [nodeType] = Object.keys(
      getProtocol(store.getState())?.codebook.node ?? {},
    );
    if (nodeType === undefined) throw new Error('No node type');
    // Its value is Happy or Calm, so Sad can be deleted.
    const weatherId = (id: string) => testId(`weather/${id}`);
    const ofWeather = (option: (typeof OPTIONS)[number]) => ({
      ...option,
      id: weatherId(option.id),
    });
    type Options = typeof OPTIONS;
    const interview = (
      first: Options[number],
      rest: Options,
      last: Options[number],
    ) =>
      interviewCategoricalAttribute({
        id: WEATHER,
        name: 'weather',
        options: [ofWeather(first), ...rest.map(ofWeather), ofWeather(last)],
        nodeType,
      });
    const opened = structuredClone(
      getProtocol(store.getState()),
    ) as CurrentProtocol;
    /** `text` as it chooses by the weather, whose options have other ids. */
    const inInterview = (text: string) =>
      OPTIONS.reduce(
        (written, { id }) =>
          written.replaceAll(optionCaseKey(id), optionCaseKey(weatherId(id))),
        text.replaceAll(MOOD_NAME, WEATHER_NAME),
      );
    store.dispatch(
      protocolActions.setActiveProtocol({
        ...opened,
        codebook: {
          ...opened.codebook,
          interview: interview(GLAD_OPTION, [SAD_OPTION], CALM_OPTION),
        },
        stages: opened.stages.map((stage) =>
          stage.id === SHOWING_STAGE && stage.type === 'Information'
            ? {
                ...stage,
                content: {
                  en: inInterview(moodText('Glad.', 'Sorry.', 'Hello.')),
                },
              }
            : stage,
        ),
      } as unknown as CurrentProtocol),
    );
    expect(
      (await validateProtocol(getProtocol(store.getState()))).success,
    ).toBe(true);

    const written = await submitSection(
      store,
      { kind: 'codebookInterview' },
      interview(GLAD_OPTION, [], CALM_OPTION),
    );

    expect(written).toMatchObject({ status: 'written' });
    expect(shownText(store)).toEqual({
      en: inInterview(ONLY_HAPPY('Hello.', 'Glad.')),
    });
    expect(
      (await validateProtocol(getProtocol(store.getState()))).success,
    ).toBe(true);
  });

  it('leaves the text alone when an option is relabelled', async () => {
    const store = makeStore();

    const ego = getProtocol(store.getState())?.codebook.ego;
    if (ego === undefined) throw new Error('No ego');

    await submitSection(
      store,
      { kind: 'codebookEgo' },
      {
        ...ego,
        variables: {
          ...ego.variables,
          [MOOD]: {
            ...ego.variables?.[MOOD],
            options: OPTIONS.map((option) =>
              option.id === SAD
                ? { ...option, label: { en: 'Low', es: 'Bajo' } }
                : option,
            ),
          },
        },
      },
    );

    expect(shownText(store)).toEqual({
      en: moodText('Glad.', 'Sorry.', 'Hello.'),
      es: moodText('Qué bien.', 'Lo siento.', 'Hola.'),
    });
  });

  it('leaves the text of a protocol being opened as it was stored', () => {
    const store = makeStore();
    const opened = structuredClone(
      getProtocol(store.getState()),
    ) as CurrentProtocol;
    const mood = opened.codebook.ego?.variables?.[MOOD];
    if (mood?.type !== 'categorical') throw new Error('No mood');
    mood.options = OPTIONS.filter((option) => option.id !== SAD);

    store.dispatch(protocolActions.setActiveProtocol(opened));

    // Another protocol, not a change to the one open before it.
    expect(shownText(store)).toEqual({
      en: moodText('Glad.', 'Sorry.', 'Hello.'),
      es: moodText('Qué bien.', 'Lo siento.', 'Hola.'),
    });
  });
});
