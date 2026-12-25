import type { Template } from '~/lib/protocol-templates/templates';

const template = (
  id: string,
  name: string,
  columns: Partial<Template> = {},
): Template => ({
  id,
  kind: 'template',
  name,
  description: `${name} asks who a person relies on, and how these people know each other.`,
  locales: ['en'],
  nodeTypes: ['Person'],
  edgeTypes: ['Knows'],
  stages: [
    {
      id: `${id}-welcome`,
      label: 'Welcome',
      type: 'Information',
      hasSkipLogic: false,
    },
    {
      id: `${id}-people`,
      label: 'People who support you',
      type: 'NameGenerator',
      hasSkipLogic: true,
    },
    {
      id: `${id}-finish`,
      label: 'Finish',
      type: 'FinishSession',
      hasSkipLogic: false,
    },
  ],
  hasFiles: false,
  ...columns,
});

const transnationalTemplate = template(
  'transnational-networks',
  'Transnational Networks',
  { locales: ['en', 'es'], hasFiles: true },
);

const sampleTemplate = template('sample', 'Sample Protocol', {
  kind: 'sample',
  edgeTypes: [],
  hasFiles: true,
});

/** Nine templates and the sample, of which two contain files. */
export const exampleTemplates: readonly Template[] = [
  template('behavioural', 'Behavioural Influence Networks'),
  template('care', 'Care and Support Networks'),
  template('genetic', 'Eco-genetic Relationship Maps'),
  template('help', 'Help-Seeking Networks'),
  template('life', 'Life Transition Networks'),
  template('mental', 'Mental Health Networks'),
  template('risk', 'Risk Networks'),
  template('isolation', 'Social Connection and Isolation'),
  transnationalTemplate,
  sampleTemplate,
];
