import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';

import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { dynamicValueNameFor } from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import type {
  CodebookSubject,
  ProtocolBuilderProtocolContext,
} from '../../protocol-context.ts';
import { buttonPaint, TRANSPARENT } from '../../testing/buttonPaint.ts';
import { testId, testTypeId, testVariableId } from '../../testing/testId.ts';
import CodebookSurface from './CodebookSurface.tsx';

const PERSON = testTypeId('person');
const NAME = testVariableId('name');
const PLACE = testTypeId('place');
const KNOWS = testTypeId('knows');
const AGE = testVariableId('age');
const CLOSENESS = testVariableId('closeness');
const CONSENT = testVariableId('consent');
const DOUBLED = testId('dynamic-attribute/doubled');
const DOUBLE = testId('function/double');
const PEOPLE = testId('dynamic-attribute/people');
const COUNT = testId('function/count');

const CONTEXT: ProtocolBuilderProtocolContext = {
  codebook: {
    node: {
      [PERSON]: nodeTypeFixture({
        name: 'Person',
        color: 'node-color-seq-1',
        icon: 'add-a-person',
        shape: { default: 'circle' },
        variables: {
          [NAME]: {
            name: 'Name',
            type: 'text',
            component: 'Text',
          },
          [AGE]: {
            name: 'Age',
            type: 'number',
            component: 'Number',
          },
        },
        dynamicAttributes: {
          [DOUBLED]: {
            name: 'Doubled age',
            description: 'Twice the age of the person.',
            type: 'number',
            value: {
              value: dynamicValueNameFor({ kind: 'function', id: DOUBLE }),
            },
          },
        },
        functions: {
          [DOUBLE]: {
            function: 'multiply',
            values: [
              {
                value: dynamicValueNameFor({
                  kind: 'attribute',
                  role: 'node',
                  variableId: AGE,
                }),
              },
              { number: 2 },
            ],
          },
        },
      }),
      [PLACE]: nodeTypeFixture({
        name: 'Place',
        color: 'node-color-seq-2',
        icon: 'add-a-place',
        shape: { default: 'square' },
      }),
    },
    edge: {
      [KNOWS]: {
        name: 'Knows',
        color: 'edge-color-seq-1',
        variables: {
          [CLOSENESS]: {
            name: 'Closeness',
            type: 'number',
          },
        },
      },
    },
    ego: {
      variables: {
        [CONSENT]: { name: 'Consent', type: 'boolean' },
      },
    },
    interview: {
      dynamicAttributes: {
        [PEOPLE]: {
          name: 'Number of people',
          type: 'number',
          value: {
            value: dynamicValueNameFor({ kind: 'function', id: COUNT }),
          },
        },
      },
      functions: { [COUNT]: { function: 'numberOfNodes', nodeType: PERSON } },
    },
  },
  assets: {},
  orderedStages: [],
  issues: [
    {
      sectionId: 'codebook:node:removed-remotely',
      path: [],
      message: 'This entity section is no longer available.',
    },
  ],
};

const subjectName = (subject: CodebookSubject): string =>
  'type' in subject ? `${subject.entity} type ${subject.type}` : subject.entity;

function InteractiveCodebookSurface() {
  const [lastAction, setLastAction] = useState('No action selected.');
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-4 p-6">
      <Paragraph intent="smallText" emphasis="muted" aria-live="polite">
        {lastAction}
      </Paragraph>
      <CodebookSurface
        context={CONTEXT}
        onCreateEntity={(entity) => setLastAction(`Create ${entity} entity.`)}
        onEditEntity={(subject, focus) =>
          setLastAction(
            focus === undefined
              ? `Edit ${subjectName(subject)}.`
              : `Edit ${subjectName(subject)}, opened to ${focus}.`,
          )
        }
        onCreateVariable={(subject) =>
          setLastAction(`Create an attribute for ${subjectName(subject)}.`)
        }
        onEditVariable={(subject, variableId) =>
          setLastAction(
            `Edit attribute ${variableId} for ${subjectName(subject)}.`,
          )
        }
      />
    </main>
  );
}

const meta = {
  title: 'Protocol Builder/Codebook/Codebook surface',
  component: InteractiveCodebookSurface,
  parameters: { layout: 'fullscreen' },
  tags: ['autodocs'],
} satisfies Meta<typeof InteractiveCodebookSurface>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Configured: Story = {
  /**
   * Architect creates with a filled `color="primary"` button carrying a plus,
   * in the codebook at `size="sm"`, and has no hollow or dashed button
   * anywhere. The package reached for `outline` on the edge and ego triggers
   * and `dashed` on the add-attribute trigger, so one codebook card offered
   * three different-looking ways to create something.
   */
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const triggers = [
      canvas.getByRole('button', { name: 'Create node type' }),
      canvas.getByRole('button', { name: 'Create edge type' }),
      canvas.getByRole('button', {
        name: 'Create attribute for Node type: Person',
      }),
    ];

    for (const trigger of triggers) {
      const paint = buttonPaint(trigger);
      const named =
        trigger.getAttribute('aria-label') ?? trigger.textContent ?? '';

      // The primary token, resolved — not the word "primary" in a class.
      await expect(paint.token('primary'), named).not.toBe('');
      await expect(paint.colour, named).toBe(paint.token('primary'));
      // Filled: the ground is painted, and there is no border to be hollow or
      // dashed with.
      await expect(paint.background, named).not.toBe(TRANSPARENT);
      await expect(paint.borderStyle, named).not.toBe('dashed');
      await expect(paint.borderWidth, named).toBe('0px');
      // Architect names the act with a plus on every one of them.
      await expect(trigger.querySelector('svg'), named).not.toBeNull();
    }
  },
};

/**
 * A node type's Label has a row of its own above the attributes, and each
 * dynamic attribute has what its value is under its name. The interview's
 * card is the last.
 */
export const LabelAndDynamicAttributes: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const person = within(
      canvas.getByRole('article', { name: 'Node type: Person' }),
    );
    await userEvent.click(
      person.getByRole('button', { name: 'Edit the label of Person' }),
    );
    await expect(
      canvas.getByText(`Edit node type ${PERSON}, opened to label.`),
    ).toBeVisible();
    await expect(
      person.getByRole('list', { name: 'Person dynamic attributes' }),
    ).toHaveTextContent('the product of Age and 2');

    const interview = within(
      canvas.getByRole('article', { name: 'Interview' }),
    );
    await expect(
      interview.getByRole('list', { name: 'Interview dynamic attributes' }),
    ).toHaveTextContent('the number of Person nodes');
  },
};
