// Written by scripts/generate-catalogue.mjs. Do not edit.
export const generatedCatalogue = [
  {
    id: 'transnational-networks',
    kind: 'template',
    name: 'Transnational Networks',
    description:
      "The important people in a migrant's life, here and abroad, placed on a world map",
    files: [
      {
        assetId: 'world-countries-geojson',
        name: 'World countries (boundaries)',
        path: 'templates/transnational-networks/assets/world-countries.geojson',
      },
    ],
    load: () =>
      import('./templates/transnational-networks/protocol.json').then(
        (module) => module.default,
      ),
  },
  {
    id: 'mental-health-networks',
    kind: 'template',
    name: 'Mental Health Networks',
    description:
      'Supportive and difficult relationships, and who knows about your mental health',
    files: [],
    load: () =>
      import('./templates/mental-health-networks/protocol.json').then(
        (module) => module.default,
      ),
  },
  {
    id: 'social-connection-isolation',
    kind: 'template',
    name: 'Social Connection & Isolation',
    description:
      'A map of close relationships paired with questionnaires about loneliness',
    files: [],
    load: () =>
      import('./templates/social-connection-isolation/protocol.json').then(
        (module) => module.default,
      ),
  },
  {
    id: 'behavioural-influence-networks',
    kind: 'template',
    name: 'Behavioural Influence Networks',
    description:
      'How your health habits compare with those of the people around you',
    files: [],
    load: () =>
      import('./templates/behavioural-influence-networks/protocol.json').then(
        (module) => module.default,
      ),
  },
  {
    id: 'care-support-networks',
    kind: 'template',
    name: 'Care & Support Networks',
    description:
      'Who helps you through a period of care, and the kinds of help they give',
    files: [],
    load: () =>
      import('./templates/care-support-networks/protocol.json').then(
        (module) => module.default,
      ),
  },
  {
    id: 'sexual-injection-risk-networks',
    kind: 'template',
    name: 'Sexual & Injection Risk Networks',
    description:
      'Sexual and injecting partners and timing, with encrypted partner names',
    files: [],
    load: () =>
      import('./templates/sexual-injection-risk-networks/protocol.json').then(
        (module) => module.default,
      ),
  },
  {
    id: 'ipv-help-seeking-networks',
    kind: 'template',
    name: 'Help-Seeking After Intimate Partner Violence',
    description:
      'The people and services a survivor can turn to, with encrypted names and private notes',
    files: [],
    load: () =>
      import('./templates/ipv-help-seeking-networks/protocol.json').then(
        (module) => module.default,
      ),
  },
  {
    id: 'life-transition-networks',
    kind: 'template',
    name: 'Life Transitions & Turning Points',
    description:
      'A narrative interview about how a life change reshaped the people around you',
    files: [],
    load: () =>
      import('./templates/life-transition-networks/protocol.json').then(
        (module) => module.default,
      ),
  },
  {
    id: 'eco-genetic-relationship-maps',
    kind: 'template',
    name: 'Colored Eco-Genetic Relationship Map (CEGRM)',
    description:
      'An implementation of the CEGRM method that overlays a family pedigree with the support network around an inherited condition',
    files: [],
    load: () =>
      import('./templates/eco-genetic-relationship-maps/protocol.json').then(
        (module) => module.default,
      ),
  },
  {
    id: 'sample',
    kind: 'sample',
    name: 'Sample Protocol',
    description:
      'An example introducing the key features and techniques available in Network Canvas.',
    files: [
      {
        assetId: '89aab5e0-8cc9-43de-b564-770aafa87b28',
        name: 'NC-Type and Mark Pos@4x.png',
        path: 'sample/assets/0a85f140-32e2-11eb-8503-3b4fa95b8bc6.png',
      },
      {
        assetId: 'd94b5dae-4ed5-42bf-9d1c-b6585fbe078d',
        name: 'world-universities.csv',
        path: 'sample/assets/862d52c0-32ec-11eb-8503-3b4fa95b8bc6.csv',
      },
      {
        assetId: '86b7feeb-b71a-4c15-8eb4-25a75491d512',
        name: 'class roster.csv',
        path: 'sample/assets/a3cf6c90-32ed-11eb-8503-3b4fa95b8bc6.csv',
      },
      {
        assetId: 'ed673344-caac-4702-b029-7fa4b842af75',
        name: 'responsive-political-compass.svg',
        path: 'sample/assets/2946e670-3e45-11eb-ac1c-7b8de3fada93.svg',
      },
      {
        assetId: '9e85e738-ebd3-40d5-952e-62f6aef95615',
        name: '01.mov',
        path: 'sample/assets/1193f170-3ef5-11eb-9463-ef503e14de0c.mov',
      },
      {
        assetId: 'a1f8d707-c9f2-4990-a544-8cf1148c8ad4',
        name: '02.mov',
        path: 'sample/assets/8f010350-3ef5-11eb-9463-ef503e14de0c.mov',
      },
      {
        assetId: 'fd0ec703-7091-448d-a3ff-ec40a6e0256d',
        name: '03.mov',
        path: 'sample/assets/d0900b30-3ef6-11eb-9463-ef503e14de0c.mov',
      },
      {
        assetId: '02a6cd2a-8ca1-4126-a847-b3913b312ad4',
        name: '05.mov',
        path: 'sample/assets/27bad7e0-3ef8-11eb-9463-ef503e14de0c.mov',
      },
      {
        assetId: '1b5d57eb-f86c-4e7d-b8a8-9b4d09e821f4',
        name: '06.mov',
        path: 'sample/assets/51a06610-3ef8-11eb-9463-ef503e14de0c.mov',
      },
      {
        assetId: 'f502aa5b-13d3-400f-97fa-2c363d076478',
        name: '07.mov',
        path: 'sample/assets/e0d7e970-3ef8-11eb-9463-ef503e14de0c.mov',
      },
    ],
    load: () =>
      import('./sample/protocol.json').then((module) => module.default),
  },
] as const;
