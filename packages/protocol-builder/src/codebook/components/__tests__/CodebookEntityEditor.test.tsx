import {
  fireEvent,
  render as renderUnwrapped,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  DEFAULT_NODE_LABEL,
  dynamicValueNameFor,
  LABEL_DEFINITION_KEY,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { ProtocolLocalizationProvider } from '../../../localization/ProtocolLocalization.tsx';
import type { CodebookSubject } from '../../../protocol-context.ts';
import { testId, testTypeId, testVariableId } from '../../../testing/testId.ts';
import { CodebookEditorHost } from '../../__tests__/codebookEditorHost.tsx';
import { codebookRefusalMessage } from '../../compoundFailureCopy.ts';
import type { CodebookWriteOutcome } from '../../writes.ts';
import CodebookEntityEditor from '../CodebookEntityEditor.tsx';

const PERSON_ADULT = testTypeId('person:adult');
const FRIENDS = testTypeId('friends');
const PLACE = testTypeId('place');
const NEW_PERSON = testTypeId('new:person');
const NEW_RELATIONSHIP = testTypeId('new:relationship');
const AGE = testVariableId('age');

/** Every editor here edits a protocol written in English. */
function InEnglishProtocol({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <CodebookEditorHost>
      <ProtocolLocalizationProvider
        localization={{ defaultLocale: 'en', locales: ['en'] }}
      >
        {children}
      </ProtocolLocalizationProvider>
    </CodebookEditorHost>
  );
}

const render = (ui: ReactElement) =>
  renderUnwrapped(ui, { wrapper: InEnglishProtocol });

const NODE_SUBJECT = { entity: 'node', type: PERSON_ADULT } as const;
const PERSON_SECTION = sectionId({
  kind: 'codebookNode',
  typeId: PERSON_ADULT,
});

/** What a host says when it fails: the schema's own sentence about a path. */
const HOST_WORDS = 'Invalid input: expected object, received undefined';

const NODE_DOCUMENT: SectionDoc = withDefaultNodeLabel({
  name: 'Person',
  color: 'node-color-seq-1',
  icon: 'add-a-person',
  shape: { default: 'circle' },
  variables: {
    [AGE]: {
      name: 'Age',
      type: 'number',
      component: 'Number',
    },
  },
});

const applied = (): CodebookWriteOutcome => ({
  status: 'applied',
  sectionId: PERSON_SECTION,
});

type SubmitEntity = (document: SectionDoc) => Promise<CodebookWriteOutcome>;

const renderUpdateEditor = (onSubmit: SubmitEntity) =>
  render(
    <CodebookEntityEditor
      mode="update"
      sessionKey="open-1"
      subject={NODE_SUBJECT}
      initialDraft={NODE_DOCUMENT}
      authoritativeDocument={NODE_DOCUMENT}
      existingEntityNames={[]}
      onSubmit={onSubmit}
    />,
  );

describe('CodebookEntityEditor', () => {
  it('does not submit an unchanged existing entity', () => {
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    const { container } = render(
      <CodebookEntityEditor
        mode="update"
        sessionKey="unchanged"
        subject={NODE_SUBJECT}
        initialDraft={NODE_DOCUMENT}
        authoritativeDocument={NODE_DOCUMENT}
        existingEntityNames={[]}
        onSubmit={onSubmit}
      />,
    );

    const save = screen.getByRole('button', { name: 'Save entity' });
    expect(save).toBeDisabled();
    const form = container.querySelector('form');
    if (form === null) throw new Error('expected entity editor form');
    fireEvent.submit(form);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it.each([
    {
      subject: NODE_SUBJECT,
      document: NODE_DOCUMENT,
      nameLabel: 'Node type name',
      example: '"Person", "Place", or "Organization"',
      placeholder: 'Enter a name for this node type...',
      colorLabel: 'Node color',
      colorHint: 'Choose a color for this node type.',
    },
    {
      subject: { entity: 'edge', type: FRIENDS } as const,
      document: {
        name: 'Friends',
        color: 'edge-color-seq-1',
        variables: {},
      },
      nameLabel: 'Edge type name',
      example: '"Friends" or "Colleagues"',
      placeholder: 'Enter a name for this edge type...',
      colorLabel: 'Edge color',
      colorHint: 'Choose a color for this edge type.',
    },
  ])(
    'names the $subject.entity type’s fields for the entity, as Architect did',
    ({ subject, document, ...copy }) => {
      render(
        <CodebookEntityEditor
          mode="update"
          sessionKey={`copy-${subject.entity}`}
          subject={subject}
          initialDraft={document}
          authoritativeDocument={document}
          existingEntityNames={[]}
          onSubmit={async () => applied()}
        />,
      );

      const name = screen.getByRole('textbox', { name: copy.nameLabel });
      expect(name).toHaveAttribute('placeholder', copy.placeholder);
      expect(name).toHaveAccessibleDescription(
        expect.stringContaining(copy.example),
      );
      expect(
        screen.getByRole('radiogroup', { name: copy.colorLabel }),
      ).toHaveAccessibleDescription(expect.stringContaining(copy.colorHint));
      expect(screen.queryByText(/Protocol color|color reference/)).toBeNull();
    },
  );

  /**
   * And it still commits from there. The save sits outside the `<form>`
   * element once it is in the footer, so it names the form it submits; a
   * control that lost that association would look right and do nothing.
   */
  it('saves from the footer control, which is outside the form element', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    render(
      <CodebookEntityEditor
        mode="update"
        sessionKey="footer-submits"
        dialog={{ title: 'Edit this node type', open: true }}
        subject={NODE_SUBJECT}
        initialDraft={NODE_DOCUMENT}
        authoritativeDocument={NODE_DOCUMENT}
        existingEntityNames={[]}
        onSubmit={onSubmit}
      />,
    );

    const dialog = within(screen.getByRole('dialog'));
    const name = dialog.getByRole('textbox', { name: 'Node type name' });
    await user.clear(name);
    await user.type(name, 'Adult');

    const save = dialog.getByRole('button', { name: 'Save entity' });
    expect(save.closest('form')).toBeNull();
    await user.click(save);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({
      ...NODE_DOCUMENT,
      name: 'Adult',
    });
  });

  it('updates an existing node while preserving variables and unrendered properties', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    renderUpdateEditor(onSubmit);

    const name = screen.getByRole('textbox', { name: 'Node type name' });
    await user.clear(name);
    await user.type(name, 'Adult');
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({
      ...NODE_DOCUMENT,
      name: 'Adult',
    });
  });

  it('saves the palette position the researcher picked from the swatches', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    renderUpdateEditor(onSubmit);

    expect(screen.getByRole('radio', { name: 'Neon Coral' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Neon Carrot' }));
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({
      ...NODE_DOCUMENT,
      color: 'node-color-seq-4',
    });
  });

  it('shows a stored colour the palette does not offer rather than any of the ones it does', () => {
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    const document = { ...NODE_DOCUMENT, color: 'cat-color-seq-3' };
    render(
      <CodebookEntityEditor
        mode="update"
        sessionKey="outside-palette"
        subject={NODE_SUBJECT}
        initialDraft={document}
        authoritativeDocument={document}
        existingEntityNames={[]}
        onSubmit={onSubmit}
      />,
    );

    expect(
      screen.getByRole('radio', { name: 'Current color (cat-color-seq-3)' }),
    ).toBeChecked();
    // Nothing in the palette stands in for it: a swatch checked here would be
    // a colour the researcher never chose, and touching any other swatch would
    // write it over the one the type actually has. Counted inside the colour
    // field, because the shape beside it is a group of swatches too and one of
    // those is legitimately checked.
    expect(
      within(screen.getByRole('radiogroup', { name: 'Node color' }))
        .getAllByRole('radio')
        .filter((swatch) => swatch.getAttribute('aria-checked') === 'true'),
    ).toHaveLength(1);
  });

  it.each([
    'Person.v2',
    'Works With',
    '友人',
    'amigo cercano',
    'Collègue',
    'Person/Place',
    'Person&Place',
  ])('accepts the entity name %j', async (typed) => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    renderUpdateEditor(onSubmit);

    const name = screen.getByRole('textbox', { name: 'Node type name' });
    await user.clear(name);
    await user.type(name, typed);
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({
      ...NODE_DOCUMENT,
      name: typed,
    });
  });

  it('saves an entity name trimmed and in canonical form', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    renderUpdateEditor(onSubmit);

    const name = screen.getByRole('textbox', { name: 'Node type name' });
    await user.clear(name);
    await user.type(name, `  ${'Collègue'.normalize('NFD')}  `);
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({
      ...NODE_DOCUMENT,
      name: 'Collègue',
    });
  });

  it.each([
    ['a tab', 'Person\tType'],
    ['a nul', `Person${String.fromCharCode(0)}Type`],
  ])('rejects an entity name holding %s', async (_, invalidName) => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    renderUpdateEditor(onSubmit);

    const name = screen.getByRole('textbox', { name: 'Node type name' });
    fireEvent.change(name, { target: { value: invalidName } });
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        'A node type name cannot contain line breaks, tabs or other control characters.',
      ),
    ).toBeInTheDocument();
  });

  it('asks for a name where the name is only spaces', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    renderUpdateEditor(onSubmit);

    const name = screen.getByRole('textbox', { name: 'Node type name' });
    await user.clear(name);
    await user.type(name, '   ');
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Enter a type name.')).toBeInTheDocument();
    expect(
      screen.queryByText(/cannot contain line breaks/u),
    ).not.toBeInTheDocument();
  });

  it('rejects a canonically equivalent entity name', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    render(
      <CodebookEntityEditor
        mode="update"
        sessionKey="canonical-duplicate"
        subject={NODE_SUBJECT}
        initialDraft={{ ...NODE_DOCUMENT, name: 'Adult' }}
        authoritativeDocument={{ ...NODE_DOCUMENT, name: 'Adult' }}
        existingEntityNames={['Person']}
        onSubmit={onSubmit}
      />,
    );

    const name = screen.getByRole('textbox', { name: 'Node type name' });
    await user.clear(name);
    await user.type(name, 'person');
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    expect(
      screen.getByText('A type named "person" already exists.'),
    ).toBeVisible();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  /**
   * The icon is chosen from the renderer's own two sets, so an unrenderable
   * name can only ARRIVE in a type — authored elsewhere, or by a schema the
   * app has since moved on from. The refusal is what tells the researcher
   * their type carries one, and the picker is how they replace it.
   */
  it('rejects an icon the Fresco renderer cannot display', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    const carriesUnknownIcon: SectionDoc = {
      ...NODE_DOCUMENT,
      icon: 'not-a-rendered-icon',
    };
    render(
      <CodebookEntityEditor
        mode="update"
        sessionKey="unknown-icon"
        subject={NODE_SUBJECT}
        initialDraft={carriesUnknownIcon}
        authoritativeDocument={carriesUnknownIcon}
        existingEntityNames={[]}
        onSubmit={onSubmit}
      />,
    );

    // Nothing the picker can show, so it offers the choice rather than
    // claiming the type has an icon it does not.
    const icon = screen.getByRole('combobox', { name: 'Icon' });
    expect(icon).toHaveTextContent('Select an icon…');

    await user.type(screen.getByRole('textbox', { name: /name/i }), '!');
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(
      screen.getByText('Choose an icon supported by Network Canvas.'),
    ).toBeInTheDocument();
  });

  /** The regression the researcher reported: a name to type, not icons to see. */
  it('chooses the icon from the icons themselves, and stores the one picked', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    renderUpdateEditor(onSubmit);

    const icon = screen.getByRole('combobox', { name: 'Icon' });
    expect(icon).toHaveTextContent('add-a-person');

    await user.click(icon);
    await user.type(
      screen.getByPlaceholderText('Search icons…'),
      'add-a-place',
    );
    await user.click(screen.getByRole('option', { name: /add-a-place/ }));

    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: 'Icon' })).toHaveTextContent(
        'add-a-place',
      );
    });

    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ icon: 'add-a-place' }),
        undefined,
      );
    });
  });

  it('reacts to live read-only access without losing the draft', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    const commonProps = {
      mode: 'update' as const,
      sessionKey: 'live-read-only',
      subject: NODE_SUBJECT,
      initialDraft: NODE_DOCUMENT,
      authoritativeDocument: NODE_DOCUMENT,
      existingEntityNames: [],
      onSubmit,
    };
    const { container, rerender } = render(
      <CodebookEntityEditor {...commonProps} readOnly={false} />,
    );

    const name = screen.getByRole('textbox', { name: 'Node type name' });
    await user.clear(name);
    await user.type(name, 'Unsaved local name');
    rerender(<CodebookEntityEditor {...commonProps} readOnly />);

    expect(name).toHaveValue('Unsaved local name');
    expect(name).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Icon' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save entity' })).toBeDisabled();
    const form = container.querySelector('form');
    if (form === null) throw new Error('expected entity editor form');
    fireEvent.submit(form);
    expect(onSubmit).not.toHaveBeenCalled();

    rerender(<CodebookEntityEditor {...commonProps} readOnly={false} />);
    expect(name).toBeEnabled();
    expect(name).toHaveValue('Unsaved local name');
    expect(screen.getByRole('button', { name: 'Save entity' })).toBeEnabled();
  });

  it.each<{
    label: string;
    subject: CodebookSubject;
    draft: SectionDoc;
    expected: SectionDoc;
  }>([
    {
      label: 'node',
      subject: { entity: 'node', type: NEW_PERSON },
      draft: nodeTypeFixture({
        name: 'NewPerson',
        color: 'node-color-seq-2',
        icon: 'add-a-person',
        shape: { default: 'square' },
      }),
      // A new node type is given the default Label.
      expected: withDefaultNodeLabel({
        name: 'NewPerson',
        color: 'node-color-seq-2',
        icon: 'add-a-person',
        shape: { default: 'square' },
        variables: {},
      }),
    },
    {
      label: 'edge',
      subject: { entity: 'edge', type: NEW_RELATIONSHIP },
      draft: { name: 'Knows', color: 'edge-color-seq-2' },
      expected: {
        name: 'Knows',
        color: 'edge-color-seq-2',
        variables: {},
      },
    },
    {
      label: 'ego',
      subject: { entity: 'ego' },
      draft: {},
      expected: { variables: {} },
    },
  ])(
    'hands over the whole document a new $label section is created from',
    async ({ subject, draft, expected }) => {
      const user = userEvent.setup();
      const onSubmit = vi.fn<SubmitEntity>(async () => applied());
      const onApplied =
        vi.fn<
          (
            outcome: Extract<CodebookWriteOutcome, { status: 'applied' }>,
          ) => void
        >();
      render(
        <CodebookEntityEditor
          mode="create"
          sessionKey={`create-${subject.entity}`}
          subject={subject}
          initialDraft={draft}
          existingEntityNames={[]}
          onSubmit={onSubmit}
          onApplied={onApplied}
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Save entity' }));

      await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
      expect(onSubmit.mock.calls[0]?.[0]).toEqual(expected);
      expect(onApplied).toHaveBeenCalledWith(applied());
    },
  );

  /**
   * A save of another property must carry the node type's Label and dynamic
   * attributes, and the conditions and functions that their text reads,
   * exactly as they are.
   */
  it('saves a node type’s Label, dynamic attributes, conditions and functions unchanged when another property changes', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    const INITIALS = testId('function/initials');
    const KNOWN = testId('condition/known');
    const NICKNAME = testId('dynamic/nickname');
    const initials = dynamicValueNameFor({ kind: 'function', id: INITIALS });
    const known = dynamicValueNameFor({
      kind: 'condition',
      conditionId: KNOWN,
    });
    const document: SectionDoc = {
      ...NODE_DOCUMENT,
      label: {
        en: `{${known}, select, true {**{${initials}}**} other {Someone}}`,
      },
      dynamicAttributes: {
        [NICKNAME]: { name: 'Nickname', text: { en: `Pal {${initials}}` } },
      },
      conditions: {
        [KNOWN]: {
          about: 'node',
          rules: [
            {
              id: testId('rule/known'),
              type: 'node',
              options: {
                type: PERSON_ADULT,
                attribute: AGE,
                operator: 'EXISTS',
              },
            },
          ],
        },
      },
      functions: {
        [INITIALS]: {
          function: 'initials',
          from: {
            value: dynamicValueNameFor({
              kind: 'attribute',
              role: 'node',
              variableId: AGE,
            }),
          },
        },
      },
    };
    render(
      <CodebookEntityEditor
        mode="update"
        sessionKey="label-kept"
        subject={NODE_SUBJECT}
        initialDraft={document}
        authoritativeDocument={document}
        existingEntityNames={[]}
        onSubmit={onSubmit}
      />,
    );

    const name = screen.getByRole('textbox', { name: 'Node type name' });
    await user.clear(name);
    await user.type(name, 'Contact');
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({
      ...document,
      name: 'Contact',
    });
  });

  /**
   * A save that threw carries whatever the thing that threw had to say, and it
   * is written for whoever reads a log — "expected object, received undefined"
   * is about a path, and names neither what the researcher did nor what to do
   * next. Repeating it is how an authoring tool tells someone their work failed
   * for reasons it will not explain.
   */
  it('says what a failed save means when the write threw, never the words it used', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(() => {
      throw new Error(HOST_WORDS);
    });
    renderUpdateEditor(onSubmit);

    const name = screen.getByRole('textbox', { name: 'Node type name' });
    await user.clear(name);
    await user.type(name, 'Adult');
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'This change could not be saved, and nothing was altered. Wait a moment and try again.',
    );
    expect(alert).not.toHaveTextContent(HOST_WORDS);
    // And it points nowhere: this alert is the first thing in the editor, and
    // nothing renders the host's account of what it refused, so a message
    // sending the researcher to "the details above" sends them to nothing.
    expect(alert).not.toHaveTextContent(/above/i);
    // The draft is still there to correct, as it is after any failure.
    expect(name).toHaveValue('Adult');
  });

  /**
   * The refusal reaches this editor encoded, so it is decoded HERE rather than
   * where it was raised — which is what lets it follow a change of language
   * while it stands. A renderer that showed the message as it arrived would put
   * the `@codaco/app-i18n/error/v1:` payload in front of the researcher.
   */
  it('keeps a refused draft open, reports the holder, and focuses the failure', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => ({
      status: 'refused',
      message: codebookRefusalMessage({
        kind: 'held',
        holders: ['Morgan'],
      }),
      refusal: { kind: 'held' },
    }));
    renderUpdateEditor(onSubmit);

    const name = screen.getByRole('textbox', { name: 'Node type name' });
    await user.clear(name);
    await user.type(name, 'UnsavedLocalName');
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    // A notice rather than an alert: a section somebody else is holding is not
    // a fault, and the change lands once they are finished.
    const alert = await screen.findByRole('status');
    expect(alert).toHaveTextContent(
      'Morgan is currently editing a section needed for this change.',
    );
    expect(alert).not.toHaveTextContent('@codaco/app-i18n/error/v1');
    expect(alert).toHaveFocus();
    expect(name).toHaveValue('UnsavedLocalName');
    expect(screen.getByRole('button', { name: 'Save entity' })).toBeEnabled();
  });

  it('resets from the next opening identity even when the component never unmounts', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    const { rerender } = render(
      <CodebookEntityEditor
        mode="update"
        sessionKey="open-1"
        subject={NODE_SUBJECT}
        initialDraft={NODE_DOCUMENT}
        authoritativeDocument={NODE_DOCUMENT}
        existingEntityNames={[]}
        onSubmit={onSubmit}
      />,
    );

    const name = screen.getByRole('textbox', { name: 'Node type name' });
    await user.clear(name);
    await user.type(name, 'Abandoned name');

    const nextDocument: SectionDoc = {
      ...NODE_DOCUMENT,
      name: 'Place',
      icon: 'add-a-place',
    };
    rerender(
      <CodebookEntityEditor
        mode="update"
        sessionKey="open-2"
        subject={{ entity: 'node', type: PLACE }}
        initialDraft={nextDocument}
        authoritativeDocument={nextDocument}
        existingEntityNames={[]}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByRole('textbox', { name: 'Node type name' })).toHaveValue(
      'Place',
    );
    expect(screen.getByRole('combobox', { name: 'Icon' })).toHaveTextContent(
      'add-a-place',
    );
  });
});

describe('a node type’s Label', () => {
  const NICKNAME = testVariableId('nickname');
  const MOOD = testId('dynamic attribute/mood');
  const UNUSED_CONDITION = testId('condition/unused');
  const UNUSED_FUNCTION = testId('function/unused');
  const nickname = dynamicValueNameFor({
    kind: 'attribute',
    role: 'node',
    variableId: NICKNAME,
  });

  // A Label of the researcher's own, a dynamic attribute, and a condition
  // and a function that nothing reads.
  const LABELLED: SectionDoc = {
    ...NODE_DOCUMENT,
    variables: {
      ...(NODE_DOCUMENT.variables as Record<string, unknown>),
      [NICKNAME]: { name: 'Nickname', type: 'text', component: 'Text' },
    },
    label: { en: `{${nickname}} 🙂` },
    dynamicAttributes: {
      [MOOD]: { name: 'Mood', text: { en: 'Happy' } },
    },
    conditions: {
      [UNUSED_CONDITION]: {
        about: 'node',
        rules: [
          {
            type: 'node',
            id: testId('rule/exists'),
            options: { type: NODE_SUBJECT.type, operator: 'EXISTS' },
          },
        ],
      },
    },
    functions: {
      [UNUSED_FUNCTION]: { function: 'nodeNumber', about: 'node' },
    },
  };

  const renderEditor = (document: SectionDoc, onSubmit: SubmitEntity) =>
    render(
      <CodebookEntityEditor
        mode="update"
        sessionKey="label"
        subject={NODE_SUBJECT}
        initialDraft={document}
        authoritativeDocument={document}
        existingEntityNames={[]}
        onSubmit={onSubmit}
      />,
    );

  const labelSection = () =>
    screen.getByRole('region', { name: 'Custom label' });
  const labelSwitch = () =>
    within(labelSection()).getByRole('switch', { name: 'Custom label' });

  it('leaves out the conditions and functions that nothing reads when it saves', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    renderEditor(LABELLED, onSubmit);

    const name = screen.getByRole('textbox', { name: 'Node type name' });
    await user.clear(name);
    await user.type(name, 'Adult');
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    const {
      conditions: _conditions,
      functions: _functions,
      ...kept
    } = LABELLED;
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({ ...kept, name: 'Adult' });
  });

  it('opened to the Label, starts switched on with focus in the Label’s editor, even for the default Label', async () => {
    render(
      <CodebookEntityEditor
        mode="update"
        sessionKey="opened-to-label"
        dialog={{ title: 'Edit this node type', open: true }}
        subject={NODE_SUBJECT}
        focus={LABEL_DEFINITION_KEY}
        initialDraft={NODE_DOCUMENT}
        authoritativeDocument={NODE_DOCUMENT}
        existingEntityNames={[]}
        onSubmit={vi.fn<SubmitEntity>(async () => applied())}
      />,
    );

    await screen.findByRole('dialog', { name: 'Edit this node type' });
    const section = labelSection();
    // The default Label, which starts switched off unless the editor was
    // opened to it.
    expect(labelSwitch()).toBeChecked();
    expect(
      within(section).getByText(/^This is the default label\./),
    ).toBeInTheDocument();
    const editor = await within(section).findByRole('textbox', {
      name: 'Label',
    });
    await waitFor(() => expect(editor).toHaveFocus());
  });

  it('opened to something else, leaves the section switched off while the default Label is used', async () => {
    render(
      <CodebookEntityEditor
        mode="update"
        sessionKey="opened-elsewhere"
        dialog={{ title: 'Edit this node type', open: true }}
        subject={NODE_SUBJECT}
        initialDraft={NODE_DOCUMENT}
        authoritativeDocument={NODE_DOCUMENT}
        existingEntityNames={[]}
        onSubmit={vi.fn<SubmitEntity>(async () => applied())}
      />,
    );

    await screen.findByRole('dialog', { name: 'Edit this node type' });
    expect(labelSwitch()).not.toBeChecked();
    expect(
      within(labelSection()).queryByRole('textbox', { name: 'Label' }),
    ).toBeNull();
  });

  it('starts switched on, with the Label’s editor, when the Label is the type’s own', async () => {
    renderEditor(
      LABELLED,
      vi.fn<SubmitEntity>(async () => applied()),
    );

    const section = labelSection();
    expect(labelSwitch()).toBeChecked();
    expect(
      within(section).queryByText(/^This is the default label\./),
    ).toBeNull();
    const editor = await within(section).findByRole('textbox', {
      name: 'Label',
    });
    expect(editor).toHaveTextContent('Nickname');
  });

  it('starts switched off while the default Label is used, says what the default shows, and switched on shows the default without storing anything', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    renderEditor(NODE_DOCUMENT, onSubmit);

    const section = labelSection();
    expect(labelSwitch()).not.toBeChecked();
    expect(section).toHaveAccessibleDescription(
      /nodes of this type show the default label\. The default label is the answer to a text attribute whose name contains “name” or “label”/,
    );
    expect(within(section).queryByRole('textbox')).toBeNull();
    expect(
      within(section).queryByRole('button', { name: 'Use the default label' }),
    ).toBeNull();

    await user.click(labelSwitch());
    const editor = await within(section).findByRole('textbox', {
      name: 'Label',
    });
    expect(editor).toHaveTextContent('Node');

    // Switched on and not edited, the type still uses the default Label.
    const name = screen.getByRole('textbox', { name: 'Node type name' });
    await user.type(name, 's');
    await user.click(screen.getByRole('button', { name: 'Save entity' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit.mock.calls[0]?.[0]?.label).toBe('default');
  });

  it('switches off the default Label without asking', async () => {
    const user = userEvent.setup();
    renderEditor(
      NODE_DOCUMENT,
      vi.fn<SubmitEntity>(async () => applied()),
    );

    await user.click(labelSwitch());
    await within(labelSection()).findByRole('textbox', { name: 'Label' });
    await user.click(labelSwitch());
    await waitFor(() => expect(labelSwitch()).not.toBeChecked());
    expect(
      screen.queryByRole('dialog', { name: 'Use the default label?' }),
    ).toBeNull();
  });

  it('makes the default the type’s own Label at the first change, with the definitions that it reads', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    renderEditor(NODE_DOCUMENT, onSubmit);

    const section = labelSection();
    await user.click(labelSwitch());
    const editor = await within(section).findByRole('textbox', {
      name: 'Label',
    });
    await user.click(editor);
    await user.keyboard('!');
    await waitFor(() =>
      expect(
        within(section).queryByText(/^This is the default label\./),
      ).toBeNull(),
    );
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    const saved = onSubmit.mock.calls[0]?.[0];
    expect(saved?.label).toEqual({ en: expect.stringContaining('!') });
    expect(
      Object.keys(saved?.conditions ?? {}).toSorted((a, b) =>
        a.localeCompare(b),
      ),
    ).toEqual(
      Object.keys(DEFAULT_NODE_LABEL.conditions).toSorted((a, b) =>
        a.localeCompare(b),
      ),
    );
    expect(
      Object.keys(saved?.functions ?? {}).toSorted((a, b) =>
        a.localeCompare(b),
      ),
    ).toEqual(
      Object.keys(DEFAULT_NODE_LABEL.functions).toSorted((a, b) =>
        a.localeCompare(b),
      ),
    );
  });

  it('switched off, uses the default label again after the question, and leaves out what only the type’s own Label read', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    renderEditor(LABELLED, onSubmit);

    const section = labelSection();
    await within(section).findByRole('textbox', { name: 'Label' });
    await user.click(labelSwitch());
    const question = await screen.findByRole('dialog', {
      name: 'Use the default label?',
    });
    await user.click(
      within(question).getByRole('button', { name: 'Use the default label' }),
    );
    await waitFor(() => expect(labelSwitch()).not.toBeChecked());
    expect(within(section).queryByRole('textbox')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    const saved = onSubmit.mock.calls[0]?.[0];
    expect(saved?.label).toBe('default');
    expect(saved).not.toHaveProperty('conditions');
    expect(saved).not.toHaveProperty('functions');
    expect(saved?.dynamicAttributes).toEqual(LABELLED.dynamicAttributes);
  });

  it('refuses to save a Label of the type’s own that has been emptied, and says what to do instead', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    renderEditor({ ...LABELLED, label: { en: 'Pal' } }, onSubmit);

    const editor = await within(labelSection()).findByRole('textbox', {
      name: 'Label',
    });
    await user.click(editor);
    await user.keyboard(
      '{Backspace}{Backspace}{Backspace}{Delete}{Delete}{Delete}',
    );
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    expect(
      await screen.findByText(
        /^Label of .+ nodes: Enter the label, or use the default label\.$/,
      ),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses to save a Label with an “If” that has no rules, and names the Label', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    const RULELESS = testId('condition/ruleless');
    const condition = dynamicValueNameFor({
      kind: 'condition',
      conditionId: RULELESS,
    });
    renderEditor(
      {
        ...LABELLED,
        label: { en: `{${condition}, select, true {A} other {B}}` },
        conditions: { [RULELESS]: { about: 'node', rules: [] } },
      },
      onSubmit,
    );

    const name = screen.getByRole('textbox', { name: 'Node type name' });
    await user.type(name, 's');
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    expect(
      await screen.findByText(
        /^Label of .+ nodes: Each “If” needs at least one rule\. Select the logic to open its settings, then add a rule or delete the logic\.$/,
      ),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('keeps the Label of the type’s own, and the section on, when the question is cancelled', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    renderEditor(LABELLED, onSubmit);

    const section = labelSection();
    await within(section).findByRole('textbox', { name: 'Label' });
    await user.click(labelSwitch());
    const question = await screen.findByRole('dialog', {
      name: 'Use the default label?',
    });
    await user.click(within(question).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Use the default label?' }),
      ).toBeNull(),
    );
    expect(labelSwitch()).toBeChecked();
    expect(
      within(section).getByRole('textbox', { name: 'Label' }),
    ).toHaveTextContent('Nickname');
    const name = screen.getByRole('textbox', { name: 'Node type name' });
    await user.type(name, 's');
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit.mock.calls[0]?.[0]?.label).toEqual(LABELLED.label);
  });
});

describe('the dynamic attributes of an entity type', () => {
  const MOOD = testId('dynamic attribute/mood');
  const SHOWN_BY_LABEL = testId('dynamic attribute/shown');
  const mood = dynamicValueNameFor({
    kind: 'dynamicAttribute',
    role: 'node',
    id: MOOD,
  });
  const WITH_DYNAMIC_ATTRIBUTES: SectionDoc = {
    ...NODE_DOCUMENT,
    label: { en: `{${mood}}` },
    dynamicAttributes: {
      [MOOD]: { name: 'Mood', text: { en: 'Happy' } },
      [SHOWN_BY_LABEL]: { name: 'Unused', text: { en: 'Alone' } },
    },
  };

  const renderEditor = (onSubmit: SubmitEntity) =>
    render(
      <CodebookEntityEditor
        mode="update"
        sessionKey="dynamic"
        subject={NODE_SUBJECT}
        initialDraft={WITH_DYNAMIC_ATTRIBUTES}
        authoritativeDocument={WITH_DYNAMIC_ATTRIBUTES}
        existingEntityNames={[]}
        onSubmit={onSubmit}
      />,
    );

  it('opened to one of them, opens its dialog at once', async () => {
    render(
      <CodebookEntityEditor
        mode="update"
        sessionKey="opened-to-mood"
        subject={NODE_SUBJECT}
        focus={MOOD}
        initialDraft={WITH_DYNAMIC_ATTRIBUTES}
        authoritativeDocument={WITH_DYNAMIC_ATTRIBUTES}
        existingEntityNames={[]}
        onSubmit={vi.fn<SubmitEntity>(async () => applied())}
      />,
    );

    const dialog = await screen.findByRole('dialog', {
      name: 'Edit this dynamic attribute',
    });
    expect(within(dialog).getByRole('textbox', { name: /^Name/ })).toHaveValue(
      'Mood',
    );
  });

  it('opened to the Label, opens no dynamic attribute’s dialog', () => {
    render(
      <CodebookEntityEditor
        mode="update"
        sessionKey="opened-to-label"
        subject={NODE_SUBJECT}
        focus={LABEL_DEFINITION_KEY}
        initialDraft={WITH_DYNAMIC_ATTRIBUTES}
        authoritativeDocument={WITH_DYNAMIC_ATTRIBUTES}
        existingEntityNames={[]}
        onSubmit={vi.fn<SubmitEntity>(async () => applied())}
      />,
    );

    expect(
      screen.queryByRole('dialog', { name: 'Edit this dynamic attribute' }),
    ).toBeNull();
  });

  it('lists them by name', () => {
    renderEditor(vi.fn<SubmitEntity>(async () => applied()));

    const list = screen.getByRole('list', { name: 'Dynamic attributes' });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.querySelector('span')?.textContent),
    ).toEqual(['Mood', 'Unused']);
  });

  it('refuses to delete one that text shows, and deletes one that no text shows', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    renderEditor(onSubmit);

    await user.click(
      screen.getByRole('button', { name: 'Delete dynamic attribute Mood' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '“Mood” cannot be deleted, because it is shown by the Label of this node type.',
    );

    await user.click(
      screen.getByRole('button', { name: 'Delete dynamic attribute Unused' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit.mock.calls[0]?.[0]?.dynamicAttributes).toEqual({
      [MOOD]: { name: 'Mood', text: { en: 'Happy' } },
    });
  });

  it('creates one in the dialog, refusing a name that is taken', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    renderEditor(onSubmit);

    await user.click(
      screen.getByRole('button', { name: 'Create dynamic attribute' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Create a dynamic attribute',
    });
    const name = within(dialog).getByRole('textbox', { name: /^Name/ });
    await user.type(name, 'mood');
    const value = await within(dialog).findByRole('textbox', {
      name: 'Value',
    });
    await user.click(value);
    await user.keyboard('Calm');
    await user.click(within(dialog).getByRole('button', { name: 'Create' }));
    expect(
      await within(dialog).findByText(
        'An attribute or a dynamic attribute named “mood” already exists.',
      ),
    ).toBeInTheDocument();

    await user.clear(name);
    await user.type(name, 'Feeling');
    await user.click(within(dialog).getByRole('button', { name: 'Create' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Create a dynamic attribute' }),
      ).toBeNull(),
    );
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    const created = Object.entries(
      (onSubmit.mock.calls[0]?.[0]?.dynamicAttributes ?? {}) as Record<
        string,
        unknown
      >,
    ).filter(([id]) => id !== MOOD && id !== SHOWN_BY_LABEL);
    expect(created).toEqual([
      [expect.any(String), { name: 'Feeling', text: { en: 'Calm' } }],
    ]);
  });

  // Logic is only kept once it has a rule: settings that close before then
  // take it out again, so a value is never created with logic that has no
  // rules (a stored one is refused under the value; see the Label above).
  it('takes out logic whose settings close before it has a rule, and creates the value without it', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitEntity>(async () => applied());
    renderEditor(onSubmit);

    await user.click(
      screen.getByRole('button', { name: 'Create dynamic attribute' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Create a dynamic attribute',
    });
    await user.type(
      within(dialog).getByRole('textbox', { name: /^Name/ }),
      'Feeling',
    );
    const value = await within(dialog).findByRole('textbox', {
      name: 'Value',
    });
    await user.click(value);
    await user.keyboard('Calm');
    await user.click(within(dialog).getByRole('button', { name: 'Logic' }));
    await screen.findByRole('dialog', { name: 'Logic' });
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Logic' })).toBeNull(),
    );
    expect(
      within(dialog).queryByText(
        'Each “If” needs at least one rule. Select the logic to open its settings, then add a rule or delete the logic.',
      ),
    ).toBeNull();

    await user.click(within(dialog).getByRole('button', { name: 'Create' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Create a dynamic attribute' }),
      ).toBeNull(),
    );
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    const created = Object.entries(
      (onSubmit.mock.calls[0]?.[0]?.dynamicAttributes ?? {}) as Record<
        string,
        unknown
      >,
    ).filter(([id]) => id !== MOOD && id !== SHOWN_BY_LABEL);
    expect(created).toEqual([
      [expect.any(String), { name: 'Feeling', text: { en: 'Calm' } }],
    ]);
  });

  it('asks before Cancel discards the changes made in the dialog, and closes at once without them', async () => {
    const user = userEvent.setup();
    renderEditor(vi.fn<SubmitEntity>(async () => applied()));

    await user.click(
      screen.getByRole('button', { name: 'Edit dynamic attribute Mood' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Edit this dynamic attribute',
    });
    // Nothing changed: it closes without a question.
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Edit this dynamic attribute' }),
      ).toBeNull(),
    );
    expect(
      screen.queryByRole('dialog', { name: 'Discard your changes?' }),
    ).toBeNull();

    await user.click(
      screen.getByRole('button', { name: 'Edit dynamic attribute Mood' }),
    );
    const reopened = await screen.findByRole('dialog', {
      name: 'Edit this dynamic attribute',
    });
    const name = within(reopened).getByRole('textbox', { name: /^Name/ });
    await user.type(name, 'y');
    await user.click(within(reopened).getByRole('button', { name: 'Cancel' }));
    const question = await screen.findByRole('dialog', {
      name: 'Discard your changes?',
    });
    await user.click(
      within(question).getByRole('button', { name: 'Keep editing' }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Discard your changes?' }),
      ).toBeNull(),
    );
    expect(name).toHaveValue('Moody');

    // A save closes without a question.
    await user.click(within(reopened).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Edit this dynamic attribute' }),
      ).toBeNull(),
    );
    expect(
      screen.queryByRole('dialog', { name: 'Discard your changes?' }),
    ).toBeNull();
    const list = screen.getByRole('list', { name: 'Dynamic attributes' });
    expect(within(list).getByText('Moody')).toBeInTheDocument();
  });

  it('refuses “Label” as the name of a node type’s dynamic attribute', async () => {
    const user = userEvent.setup();
    renderEditor(vi.fn<SubmitEntity>(async () => applied()));

    await user.click(
      screen.getByRole('button', { name: 'Create dynamic attribute' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Create a dynamic attribute',
    });
    await user.type(
      within(dialog).getByRole('textbox', { name: /^Name/ }),
      'label',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Create' }));
    expect(
      await within(dialog).findByText(
        'The name “Label” is reserved for the label that every node type has. Choose another name.',
      ),
    ).toBeInTheDocument();
  });
});
