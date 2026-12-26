import { defineMessages } from '@codaco/app-i18n/messages';

/** A one-sentence summary of each bundled template, shown on its card. */
export const templateSummaries = defineMessages({
  transnational: {
    id: 'architect.home.templates.summary.transnational',
    defaultMessage:
      'Map the important people in a migrant’s life, both nearby and abroad.',
    description:
      'Summary on the card of the template “Transnational Networks” on the start screen, shown under that name. It tells the researcher what an interview built from the template does.',
  },
  mentalHealth: {
    id: 'architect.home.templates.summary.mentalHealth',
    defaultMessage:
      'Record supportive and difficult relationships, and who knows about the participant’s mental health.',
    description:
      'Summary on the card of the template “Mental Health Networks” on the start screen, shown under that name. It tells the researcher what an interview built from the template does.',
  },
  socialConnection: {
    id: 'architect.home.templates.summary.socialConnection',
    defaultMessage:
      'Map close relationships, and measure loneliness and social isolation with validated scales.',
    description:
      'Summary on the card of the template “Social Connection & Isolation” on the start screen, shown under that name. It tells the researcher what an interview built from the template does. The scales are questionnaires whose measurements have been tested; UCLA-3, De Jong Gierveld and Lubben LSNS-6 are three of them.',
  },
  behaviouralInfluence: {
    id: 'architect.home.templates.summary.behaviouralInfluence',
    defaultMessage:
      'Compare the participant’s health behaviours with those of the people around them.',
    description:
      'Summary on the card of the template “Behavioural Influence Networks” on the start screen, shown under that name. It tells the researcher what an interview built from the template does.',
  },
  careSupport: {
    id: 'architect.home.templates.summary.careSupport',
    defaultMessage:
      'Find out who helps during a period of care, and what kinds of help they give.',
    description:
      'Summary on the card of the template “Care & Support Networks” on the start screen, shown under that name. It tells the researcher what an interview built from the template does.',
  },
  sexualInjectionRisk: {
    id: 'architect.home.templates.summary.sexualInjectionRisk',
    defaultMessage:
      'Record sexual and injecting partnerships and their dates, with encrypted labels for partners.',
    description:
      'Summary on the card of the template “Sexual & Injection Risk Networks” on the start screen, shown under that name. It tells the researcher what an interview built from the template does.',
  },
  helpSeeking: {
    id: 'architect.home.templates.summary.helpSeeking',
    defaultMessage:
      'Record the people and services that survivors turn to, with encrypted names and private notes.',
    description:
      'Summary on the card of the template “Help-Seeking After Intimate Partner Violence” on the start screen, shown under that name. It tells the researcher what an interview built from the template does. Survivors are people who have experienced violence by an intimate partner.',
  },
  lifeTransitions: {
    id: 'architect.home.templates.summary.lifeTransitions',
    defaultMessage:
      'Explore how a major life change affects a person’s relationships.',
    description:
      'Summary on the card of the template “Life Transitions & Turning Points” on the start screen, shown under that name. It tells the researcher what an interview built from the template does.',
  },
  ecoGenetic: {
    id: 'architect.home.templates.summary.ecoGenetic',
    defaultMessage:
      'Combine a family pedigree with a map of the support network around an inherited condition.',
    description:
      'Summary on the card of the template “Colored Eco-Genetic Relationship Map (CEGRM)” on the start screen, shown under that name. It tells the researcher what an interview built from the template does. A pedigree is a diagram of a family that shows how a condition is inherited.',
  },
});

/** What else a researcher should know about each template, shown when it is open. */
export const templateDescriptions = defineMessages({
  transnational: {
    id: 'architect.home.templates.description.transnational',
    defaultMessage:
      'This template asks separately about people in the country where the participant lives now, in their country of origin and elsewhere abroad. Each person is then placed on a world map. It is available in English, Hungarian and Spanish.',
    description:
      'Description of the template “Transnational Networks” on the start screen, shown above the list of its stages when the researcher opens its card.',
  },
  mentalHealth: {
    id: 'architect.home.templates.description.mentalHealth',
    defaultMessage:
      'This template asks separately about people who give support and people who are difficult or draining. One person can be both. It also records who knows about the participant’s mental health.',
    description:
      'Description of the template “Mental Health Networks” on the start screen, shown above the list of its stages when the researcher opens its card.',
  },
  socialConnection: {
    id: 'architect.home.templates.description.socialConnection',
    defaultMessage:
      'This template includes three validated scales: UCLA-3, De Jong Gierveld and Lubben LSNS-6. It is designed for studies of older adults.',
    description:
      'Description of the template “Social Connection & Isolation” on the start screen, shown above the list of its stages when the researcher opens its card.',
  },
  behaviouralInfluence: {
    id: 'architect.home.templates.description.behaviouralInfluence',
    defaultMessage:
      'This template asks who the participant exercises, eats, smokes or vapes, and drinks with. It also asks about the participant’s own behaviour.',
    description:
      'Description of the template “Behavioural Influence Networks” on the start screen, shown above the list of its stages when the researcher opens its card.',
  },
  careSupport: {
    id: 'architect.home.templates.description.careSupport',
    defaultMessage:
      'This template asks separately about emotional support, information and advice, practical help, and financial help. It is written for studies of pregnancy and new parenthood.',
    description:
      'Description of the template “Care & Support Networks” on the start screen, shown above the list of its stages when the researcher opens its card.',
  },
  sexualInjectionRisk: {
    id: 'architect.home.templates.description.sexualInjectionRisk',
    defaultMessage:
      'This template records when each partnership started and ended, so that you can identify partnerships that overlap. The labels for partners are encrypted, and only the participant can read them.',
    description:
      'Description of the template “Sexual & Injection Risk Networks” on the start screen, shown above the list of its stages when the researcher opens its card.',
  },
  helpSeeking: {
    id: 'architect.home.templates.description.helpSeeking',
    defaultMessage:
      'This template records services as well as people, and asks who helped the participant to reach each service. The names of people and the private notes about them are encrypted with the participant’s own passphrase.',
    description:
      'Description of the template “Help-Seeking After Intimate Partner Violence” on the start screen, shown above the list of its stages when the researcher opens its card.',
  },
  lifeTransitions: {
    id: 'architect.home.templates.description.lifeTransitions',
    defaultMessage:
      'The interviewer builds a network map while the participant tells their story. The map shows who was there before the change, who has joined since, and how close each person was before and is now.',
    description:
      'Description of the template “Life Transitions & Turning Points” on the start screen, shown above the list of its stages when the researcher opens its card.',
  },
  ecoGenetic: {
    id: 'architect.home.templates.description.ecoGenetic',
    defaultMessage:
      'This template adds friends, colleagues, groups and health contacts to a family pedigree. It ends with a view of how the condition runs in the family.',
    description:
      'Description of the template “Colored Eco-Genetic Relationship Map (CEGRM)” on the start screen, shown above the list of its stages when the researcher opens its card.',
  },
});
