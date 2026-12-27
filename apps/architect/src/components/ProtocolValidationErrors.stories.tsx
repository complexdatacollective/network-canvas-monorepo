import type { Meta, StoryObj } from '@storybook/react-vite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { action } from 'storybook/actions';
import {
  expect,
  screen,
  spyOn,
  userEvent,
  waitFor,
  within,
} from 'storybook/test';

import { Button } from '@codaco/fresco-ui/Button';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import {
  getValue,
  type ObjectPath,
  setValue,
} from '@codaco/fresco-ui/form/utils/objectPath';
import type { ProtocolValidationFailure } from '@codaco/protocol-builder/issues/ProtocolValidationFailedDetails';
import {
  formatRefusedContent,
  validateProtocol,
} from '@codaco/protocol-validation';
import { sampleProtocol } from '~/templates/sample-protocol';
import { enqueueProtocolValidationDialogEvent } from '~/utils/protocolValidationDialogQueue';

import { showProtocolOpenResultDialog } from './protocolOpenDialogs';
import ProtocolValidationDialogReporter from './ProtocolValidationDialogReporter';

const NOT_IN_THE_CODEBOOK = '00000000-0000-4000-8000-000000000000';
const PERSON = '3d5c30be-e733-490e-868d-fcc0dc3d5a4d';

/** The Sample Protocol with new values, or without a value where it is undefined. */
const brokenSample = (changes: readonly (readonly [ObjectPath, unknown])[]) => {
  const protocol: Record<string, unknown> = structuredClone(sampleProtocol);
  for (const [path, value] of changes) {
    if (value !== undefined) {
      setValue(protocol, path, value);
      continue;
    }
    const container = getValue(protocol, path.slice(0, -1));
    if (container !== null && typeof container === 'object') {
      Reflect.deleteProperty(container, path.at(-1) ?? '');
    }
  }
  return protocol;
};

/** The Sample Protocol, broken in the way that each name says. */
const PROTOCOLS = {
  'one attribute missing': () =>
    brokenSample([
      [['stages', 29, 'prompts', 0, 'variable'], NOT_IN_THE_CODEBOOK],
    ]),
  'a node type missing': () =>
    brokenSample([[['codebook', 'node', PERSON], undefined]]),
  'settings missing or not allowed': () =>
    brokenSample([
      [['name'], undefined],
      [['stages', 0, 'colour'], 'red'],
      [['stages', 2, 'label'], ''],
      [['stages', 21, 'skipLogic', 'action'], 'HIDE'],
      [['codebook', 'node', PERSON, 'shape'], undefined],
      [['codebook', 'node', PERSON, 'color'], 'red'],
    ]),
} as const;

type StoryArgs = {
  /** What is wrong with the protocol. */
  problem: keyof typeof PROTOCOLS;
};

type Refusal = Readonly<{
  failure: ProtocolValidationFailure;
  technicalDetails: string;
}>;

const refusalOf = async (
  problem: StoryArgs['problem'],
): Promise<Refusal | null> => {
  const protocol = PROTOCOLS[problem]();
  const { error } = await validateProtocol(protocol, { draft: true });
  return error === undefined
    ? null
    : {
        failure: { reason: 'issues', protocol, issues: error.issues },
        technicalDetails: error.message,
      };
};

const CHECK_FAILED: Refusal = {
  failure: { reason: 'check-failed' },
  technicalDetails:
    'Protocol validation could not be completed: Failed to fetch dynamically imported module',
};

const REFUSED_CONTENT_PROBLEMS = [
  {
    path: ['stages', 2, 'prompts', 0, 'text'],
    place: 'Stage “Friends”, prompt 1',
    message: 'This wording cannot be blank.',
  },
  {
    path: ['codebook', 'node', 'person', 'variables', 'age', 'options', 1],
    place: 'Attribute “age” of the node type “Person”',
    message: 'This option has no value.',
  },
];

const REFUSED_CONTENT: Refusal = {
  failure: { reason: 'refused-content', problems: REFUSED_CONTENT_PROBLEMS },
  technicalDetails: formatRefusedContent(REFUSED_CONTENT_PROBLEMS),
};

const useRefusal = (load: () => Promise<Refusal | null> | Refusal) => {
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  useEffect(() => {
    let current = true;
    const show = async () => {
      const loaded = await load();
      if (current) setRefusal(loaded);
    };
    void show();
    return () => {
      current = false;
    };
  }, [load]);
  return refusal;
};

/** The dialog for an edit that made the open protocol invalid. */
const WhileEditing = ({
  load,
}: {
  load: () => Promise<Refusal | null> | Refusal;
}) => {
  const refusal = useRefusal(load);
  const open = useCallback(() => {
    if (refusal === null) return null;
    const id = crypto.randomUUID();
    enqueueProtocolValidationDialogEvent({
      type: 'open',
      id,
      ...refusal,
      onRevert: action('onRevert'),
      onReturnToStart: () => {
        action('onReturnToStart')();
        // The dialog then changes the address to the start screen, which
        // would take the story's own address from the frame.
        const { href } = window.location;
        setTimeout(() => window.history.replaceState(null, '', href));
      },
      onClose: action('onClose'),
    });
    return id;
  }, [refusal]);

  useEffect(() => {
    const id = open();
    if (id === null) return undefined;
    return () => enqueueProtocolValidationDialogEvent({ type: 'close', id });
  }, [open]);

  return (
    <>
      <Button onClick={open}>Show the dialog again</Button>
      <ProtocolValidationDialogReporter />
    </>
  );
};

/** The dialog for a protocol file that could not be opened. */
const WhileOpening = ({
  load,
}: {
  load: () => Promise<Refusal | null> | Refusal;
}) => {
  const refusal = useRefusal(load);
  const { openDialog } = useDialog();
  const opened = useRef(false);
  const open = useCallback(() => {
    if (refusal === null) return;
    void showProtocolOpenResultDialog({
      result: {
        status: 'validation-error',
        message: refusal.technicalDetails,
        failure: refusal.failure,
      },
      openDialog,
    });
  }, [refusal, openDialog]);

  useEffect(() => {
    // Strict mode runs an effect twice, which would open two dialogs.
    if (refusal === null || opened.current) return;
    opened.current = true;
    open();
  }, [open, refusal]);

  return <Button onClick={open}>Show the dialog again</Button>;
};

const useProblem = (problem: StoryArgs['problem']) =>
  useCallback(() => refusalOf(problem), [problem]);

const EditingProblem = ({ problem }: StoryArgs) => (
  <WhileEditing load={useProblem(problem)} />
);
const OpeningProblem = ({ problem }: StoryArgs) => (
  <WhileOpening load={useProblem(problem)} />
);

const loadCheckFailed = () => CHECK_FAILED;
const loadRefusedContent = () => REFUSED_CONTENT;

const meta = {
  title: 'Components/Protocol validation errors',
  parameters: { layout: 'centered' },
  args: { problem: 'one attribute missing' },
  argTypes: {
    problem: { control: 'select', options: Object.keys(PROTOCOLS) },
  },
  render: (args) => <EditingProblem {...args} />,
} satisfies Meta<StoryArgs>;

export default meta;

type Story = StoryObj<typeof meta>;

// The dialog animates in, so its contents are not visible at once.
const shows =
  (...sentences: readonly RegExp[]): Story['play'] =>
  async () => {
    await waitFor(async () => {
      const dialog = within(
        screen.getByRole('dialog', { name: 'Protocol Validation Failed' }),
      );
      for (const sentence of sentences) {
        await expect(dialog.getAllByText(sentence)[0]).toBeVisible();
      }
    });
  };

/** An edit left one setting with an attribute that no longer exists. */
export const WhileEditingOneError: Story = {
  play: shows(
    /^Stage “Contact Frequency”$/,
    /^Prompt 1$/,
    /not in the codebook/,
  ),
};

/** One missing node type causes a problem in every place that uses it. */
export const WhileEditingManyErrors: Story = {
  args: { problem: 'a node type missing' },
  play: async (context) => {
    await shows(
      /^Stage “Quick Add Name Generator”$/,
      /^Quick add$/,
      /^Edge type “visits” in the codebook$/,
    )?.(context);
    const dialog = screen.getByRole('dialog');
    const problems = within(dialog).getByRole('region', {
      name: 'Problems found in the protocol',
    });
    await expect(problems.scrollHeight).toBeGreaterThan(problems.clientHeight);
    // The button stays in view while the list scrolls.
    await expect(
      within(problems).queryByRole('button', {
        name: 'Copy technical details',
      }),
    ).toBeNull();
  },
};

/** Problems in the settings themselves, for which Architect has the words. */
export const WhileEditingSchemaErrors: Story = {
  args: { problem: 'settings missing or not allowed' },
  play: shows(/“colour”/, /^Name$/, /^Skip logic$/),
};

/** The check itself failed, so the state of the protocol is not known. */
export const WhileEditingCheckFailed: Story = {
  render: () => <WhileEditing load={loadCheckFailed} />,
  play: shows(/could not check/),
};

/** A protocol file with problems cannot be opened. */
export const WhileOpeningAFile: Story = {
  args: { problem: 'a node type missing' },
  render: (args) => <OpeningProblem {...args} />,
  play: shows(/cannot be opened/, /^OK$/),
};

/** The upgrade from an older schema refused what the protocol contains. */
export const WhileUpgradingAFile: Story = {
  render: () => <WhileOpening load={loadRefusedContent} />,
  play: shows(/cannot be migrated/, /^Stage “Friends”, prompt 1$/),
};

/** The technical details are not shown, and are copied as they were reported. */
export const CopyingTheTechnicalDetails: Story = {
  play: async (context) => {
    const writeText = spyOn(navigator.clipboard, 'writeText').mockResolvedValue(
      undefined,
    );
    await WhileEditingOneError.play?.(context);
    const dialog = within(screen.getByRole('dialog'));
    await expect(dialog.queryByText(/stages\.29/)).toBeNull();
    await userEvent.click(
      dialog.getByRole('button', { name: 'Copy technical details' }),
    );
    await expect(writeText).toHaveBeenCalledWith(
      expect.stringMatching(/^stages\.29\.prompts\.0\.variable: /),
    );
    await waitFor(() =>
      expect(dialog.getByRole('button', { name: 'Copied!' })).toBeVisible(),
    );
    writeText.mockRestore();
  },
};
