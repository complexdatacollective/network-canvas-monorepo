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

import { ecosystemLocales } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import {
  parseSectionId,
  sectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  DEFAULT_NODE_LABEL,
  dynamicValueNameFor,
  LABEL_DEFINITION_KEY,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { ProtocolLocalizationProvider } from '../../../localization/ProtocolLocalization.tsx';
import type { CodebookSubject } from '../../../protocol-context.ts';
import { ProtocolBuilder } from '../../../ProtocolBuilder.tsx';
import { beforeCall } from '../../../testing/host/beforeCall.ts';
import {
  createInMemoryHost,
  type InMemoryHost,
} from '../../../testing/host/createInMemoryHost.ts';
import {
  fixtureProtocolSections,
  fixtureStageId,
  fixtureTypeId,
} from '../../../testing/protocolFixture.ts';
import { testId, testTypeId, testVariableId } from '../../../testing/testId.ts';
import { CodebookEditorHost } from '../../__tests__/codebookEditorHost.tsx';
import { codebookRefusalMessage } from '../../compoundFailureCopy.ts';
import type { CodebookWriteOutcome } from '../../writes.ts';
import CodebookEntityEditor from '../CodebookEntityEditor.tsx';
import CodebookEntityEditorDialog from '../CodebookEntityEditorDialog.tsx';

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
      /nodes of this type show the default label\. The default label is the answer to a Text attribute whose name contains “name” or “label”/,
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

const KNOWS = fixtureTypeId('edge', 'knows');
const FAMILY_EDGE = fixtureTypeId('edge', 'family_edge');
const PERSON = fixtureTypeId('node', 'person');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');

const edgeSection = (typeId: string) =>
  sectionId({ kind: 'codebookEdge', typeId });
const stageSection = (handle: Parameters<typeof fixtureStageId>[0]) =>
  sectionId({ kind: 'stage', stageId: fixtureStageId(handle) });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** The fixture's sections, with `change` made to the ones it names. */
const seededSections = (
  change: (sections: Record<string, SectionDoc>) => void = () => {},
) => {
  const sections = fixtureProtocolSections();
  change(sections);
  return sections;
};

/** The section `id` of `sections`, with `fields` laid over it. */
const layOver = (
  sections: Record<string, SectionDoc>,
  id: string,
  fields: SectionDoc,
) => {
  sections[id] = { ...sections[id], ...fields };
};

/** The One-to-Many census's prompts, each with the focal role `target`. */
const withFocalRoles = (sections: Record<string, SectionDoc>) => {
  const id = stageSection('one-to-many-dyad-census-1');
  const prompts = sections[id]?.prompts;
  layOver(sections, id, {
    prompts: (Array.isArray(prompts) ? prompts : []).map((prompt: unknown) =>
      isRecord(prompt) ? { ...prompt, focalRole: 'target' } : prompt,
    ),
  });
};

const KNOWS_EDGE_RULE = {
  type: 'edge',
  id: testId('rule/knows-exists'),
  options: { type: KNOWS, operator: 'EXISTS' },
};

/** A skip logic rule on the Information stage naming the knows edge type. */
const withSkipLogicOnKnows = (sections: Record<string, SectionDoc>) =>
  layOver(sections, stageSection('information-1'), {
    skipLogic: {
      action: 'SKIP',
      filter: { join: 'OR', rules: [KNOWS_EDGE_RULE] },
    },
  });

/** The edge type editor, opened on `typeId` of the protocol `host` holds. */
const renderEdgeTypeEditor = (
  host: InMemoryHost,
  typeId: string,
  adapter = host.adapter,
) => {
  const onClose = vi.fn();
  renderUnwrapped(
    <DialogProvider>
      <ProtocolBuilder adapter={adapter} protocolId={host.protocolId}>
        <ProtocolLocalizationProvider
          localization={{ defaultLocale: 'en-US', locales: ['en-US'] }}
        >
          <CodebookEntityEditorDialog
            session={{
              key: 'open-1',
              entity: 'edge',
              typeId,
              mode: 'edit',
              open: true,
            }}
            onClose={onClose}
            onExitComplete={() => {}}
          />
        </ProtocolLocalizationProvider>
      </ProtocolBuilder>
    </DialogProvider>,
  );
  return { user: userEvent.setup(), onClose };
};

const editorDialog = () =>
  screen.findByRole('dialog', { name: 'Edit this edge type' });

/**
 * The intent the confirmation was opened with, read from the accent its
 * popup takes and the button it focuses: a warning focuses Cancel, so the
 * change it warns about takes a deliberate choice.
 */
const confirmationIntent = (confirmation: HTMLElement) => {
  const accents = ['warning', 'destructive'].filter((accent) =>
    confirmation.className.includes(`[--primary:var(--${accent})]`),
  );
  const focused = within(confirmation)
    .getAllByRole('button')
    .find((button) => button === document.activeElement);
  return { accents, focused: focused?.textContent };
};

/** The stages listed by the confirmation for switching the direction. */
const confirmedStages = async (directed: boolean) => {
  const confirmation = await screen.findByRole('dialog', {
    name: directed
      ? 'Make this edge type directed?'
      : 'Make this edge type undirected?',
  });
  return {
    confirmation,
    stages: within(confirmation)
      .getAllByRole('listitem')
      .map((item) => item.textContent),
  };
};

const savedDocument = (host: InMemoryHost, id: string) =>
  host.store.read(sectionId(parseSectionId(id))).document;

describe('an edge type’s direction and allowed connections', () => {
  it('labels rows From and To for a directed type', async () => {
    const host = createInMemoryHost({
      sections: seededSections((sections) =>
        layOver(sections, edgeSection(KNOWS), {
          directed: true,
          endpointRules: [{ sourceType: PERSON, targetType: FAMILY_MEMBER }],
        }),
      ),
    });
    renderEdgeTypeEditor(host, KNOWS);
    const dialog = await editorDialog();

    expect(
      await within(dialog).findByRole('switch', { name: 'Directed' }),
    ).toBeChecked();
    expect(within(dialog).getByRole('combobox', { name: 'From' })).toHaveValue(
      PERSON,
    );
    expect(within(dialog).getByRole('combobox', { name: 'To' })).toHaveValue(
      FAMILY_MEMBER,
    );
    expect(
      within(dialog).queryByRole('combobox', { name: 'Between' }),
    ).not.toBeInTheDocument();
  });

  it('labels rows Between and and for an undirected type', async () => {
    const host = createInMemoryHost({
      sections: seededSections((sections) =>
        layOver(sections, edgeSection(KNOWS), {
          endpointRules: [{ sourceType: PERSON, targetType: PERSON }],
        }),
      ),
    });
    renderEdgeTypeEditor(host, KNOWS);
    const dialog = await editorDialog();

    expect(
      await within(dialog).findByRole('combobox', { name: 'Between' }),
    ).toHaveValue(PERSON);
    expect(within(dialog).getByRole('combobox', { name: 'and' })).toHaveValue(
      PERSON,
    );
  });

  it('refuses the Directed switch when a pedigree uses the type', async () => {
    const host = createInMemoryHost({ sections: seededSections() });
    renderEdgeTypeEditor(host, FAMILY_EDGE);
    const dialog = await editorDialog();

    await waitFor(() =>
      expect(
        within(dialog).getByRole('switch', { name: 'Directed' }),
      ).toBeDisabled(),
    );
    expect(
      within(dialog).getByText(
        'A Family Pedigree stage uses this edge type, so it must stay undirected.',
      ),
    ).toBeInTheDocument();
  });

  it('the confirmation lists each stage that uses the type', async () => {
    const host = createInMemoryHost({
      sections: seededSections(withSkipLogicOnKnows),
    });
    const { user } = renderEdgeTypeEditor(host, KNOWS);
    const dialog = await editorDialog();
    await user.click(
      await within(dialog).findByRole('switch', { name: 'Directed' }),
    );
    const { confirmation, stages } = await confirmedStages(true);

    // The list is not inside the dialog's description paragraph, where it
    // would be invalid markup.
    expect(
      within(confirmation).getAllByRole('list')[0]?.closest('p'),
    ).toBeNull();
    // The Information stage's skip logic names the type, and reads no
    // direction, so it is not listed.
    expect(stages).toEqual([
      'Sociogram: edges will go from one node to the other.',
      'Dyad Census: edges will go from one node to the other.',
      'One to Many Dyad Census: edges will go from one node to the other.',
      'Tie-Strength Census: edges will go from one node to the other.',
      'Alter Edge Form: edges will go from one node to the other.',
      'Narrative: edges will go from one node to the other.',
    ]);

    await user.click(
      within(confirmation).getByRole('button', { name: 'Cancel' }),
    );
    expect(
      within(dialog).getByRole('switch', { name: 'Directed' }),
    ).not.toBeChecked();
  });

  // Each stage's name is isolated in its item in the direction that the item
  // would isolate it in as text: a name with no direction of its own, such as
  // "2024", reads right to left in a right-to-left interface, and a name with
  // one reads in its own.
  it('the confirmation isolates each stage’s name in the direction that its item isolates it in', async () => {
    const host = createInMemoryHost({
      sections: seededSections((sections) => {
        layOver(sections, stageSection('sociogram-1'), {
          label: { 'en-US': '2024' },
        });
        layOver(sections, stageSection('dyad-census-1'), {
          label: { 'en-US': 'الأصدقاء' },
        });
      }),
    });
    renderUnwrapped(
      <AppI18nProvider
        locale="ar"
        locales={ecosystemLocales}
        manageDocument={false}
      >
        <DialogProvider>
          <ProtocolBuilder adapter={host.adapter} protocolId={host.protocolId}>
            <ProtocolLocalizationProvider
              localization={{ defaultLocale: 'en-US', locales: ['en-US'] }}
            >
              <CodebookEntityEditorDialog
                session={{
                  key: 'open-1',
                  entity: 'edge',
                  typeId: KNOWS,
                  mode: 'edit',
                  open: true,
                }}
                onClose={vi.fn()}
                onExitComplete={() => {}}
              />
            </ProtocolLocalizationProvider>
          </ProtocolBuilder>
        </DialogProvider>
      </AppI18nProvider>,
    );
    const user = userEvent.setup();
    const dialog = await editorDialog();
    await user.click(
      await within(dialog).findByRole('switch', { name: 'Directed' }),
    );
    const { confirmation } = await confirmedStages(true);

    const directionOf = (name: string) =>
      within(confirmation).getByText(name).getAttribute('dir');
    expect(directionOf('2024')).toBe('rtl');
    expect(directionOf('الأصدقاء')).toBe('auto');
  });

  it('switching to undirected removes focalRole', async () => {
    const host = createInMemoryHost({
      sections: seededSections((sections) => {
        layOver(sections, edgeSection(KNOWS), { directed: true });
        withFocalRoles(sections);
      }),
    });
    const { user, onClose } = renderEdgeTypeEditor(host, KNOWS);
    const dialog = await editorDialog();

    await user.click(
      await within(dialog).findByRole('switch', { name: 'Directed' }),
    );
    const { confirmation, stages } = await confirmedStages(false);
    expect(stages).toContain(
      'One to Many Dyad Census: edges will have no direction, and the focal role set on its prompts will be removed.',
    );
    // Making a type undirected removes what a direction gave meaning to, so
    // the confirmation is a warning.
    await waitFor(() =>
      expect(confirmationIntent(confirmation)).toEqual({
        accents: ['warning'],
        focused: 'Cancel',
      }),
    );
    await user.click(
      within(confirmation).getByRole('button', { name: 'Make undirected' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(
      Object.hasOwn(savedDocument(host, edgeSection(KNOWS)), 'directed'),
    ).toBe(false);
    const prompts = savedDocument(
      host,
      stageSection('one-to-many-dyad-census-1'),
    ).prompts;
    const list = (Array.isArray(prompts) ? prompts : []).filter(isRecord);
    const onKnows = list.filter((prompt) => prompt.createEdge === KNOWS);
    const onOtherTypes = list.filter((prompt) => prompt.createEdge !== KNOWS);
    expect(onKnows.length > 0 && onOtherTypes.length > 0).toBe(true);
    expect(onKnows.some((prompt) => 'focalRole' in prompt)).toBe(false);
    // A prompt on another directed type keeps its focal role.
    expect(onOtherTypes.every((prompt) => prompt.focalRole === 'target')).toBe(
      true,
    );
  });

  it('saves a change of direction and the rest of the edit in one write', async () => {
    const host = createInMemoryHost({ sections: seededSections() });
    const calls: string[] = [];
    const adapter = beforeCall(host.adapter, (tag) => {
      calls.push(tag);
      return undefined;
    });
    const { user, onClose } = renderEdgeTypeEditor(host, KNOWS, adapter);
    const dialog = await editorDialog();
    const name = await within(dialog).findByRole('textbox', {
      name: 'Edge type name',
    });
    await user.clear(name);
    await user.type(name, 'Acquainted');
    await user.click(within(dialog).getByRole('switch', { name: 'Directed' }));
    const { confirmation } = await confirmedStages(true);
    // Making a type directed removes nothing, so the confirmation is not a
    // warning, and its own action is the one focused.
    await waitFor(() =>
      expect(confirmationIntent(confirmation)).toEqual({
        accents: [],
        focused: 'Make directed',
      }),
    );
    await user.click(
      within(confirmation).getByRole('button', { name: 'Make directed' }),
    );
    calls.length = 0;
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(savedDocument(host, edgeSection(KNOWS))).toMatchObject({
      name: 'Acquainted',
      directed: true,
    });
    expect(
      calls.filter((tag) => tag === 'Submit' || tag.startsWith('Refactor')),
    ).toEqual(['RefactorSetEdgeTypeDirection']);
  });

  it('saves nothing when the change of direction is refused, not even the rest of the edit', async () => {
    const host = createInMemoryHost({
      sections: seededSections((sections) => {
        layOver(sections, edgeSection(KNOWS), { directed: true });
        withFocalRoles(sections);
      }),
    });
    await host
      .asCollaborator({
        sessionId: 'collaborator-tab',
        userId: 'collaborator',
        displayName: 'Grace',
      })
      .rpcCall('AcquireLock', {
        protocolId: host.protocolId,
        sectionId: stageSection('one-to-many-dyad-census-1'),
      });
    const before = savedDocument(host, edgeSection(KNOWS));
    const { user, onClose } = renderEdgeTypeEditor(host, KNOWS);
    const dialog = await editorDialog();
    const name = await within(dialog).findByRole('textbox', {
      name: 'Edge type name',
    });
    await user.clear(name);
    await user.type(name, 'Acquainted');
    await user.click(within(dialog).getByRole('switch', { name: 'Directed' }));
    const { confirmation } = await confirmedStages(false);
    await user.click(
      within(confirmation).getByRole('button', { name: 'Make undirected' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    expect(await within(dialog).findByText(/Grace/)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(savedDocument(host, edgeSection(KNOWS))).toEqual(before);
  });

  it('switching to undirected leaves filter and skip logic rules unchanged', async () => {
    const sections = seededSections((seeded) => {
      layOver(seeded, edgeSection(KNOWS), { directed: true });
      withSkipLogicOnKnows(seeded);
    });
    const information = stageSection('information-1');
    const before = structuredClone(sections[information]);
    const host = createInMemoryHost({ sections });
    const { user, onClose } = renderEdgeTypeEditor(host, KNOWS);
    const dialog = await editorDialog();

    await user.click(
      await within(dialog).findByRole('switch', { name: 'Directed' }),
    );
    const { confirmation, stages } = await confirmedStages(false);
    expect(stages.some((stage) => stage?.startsWith('Information'))).toBe(
      false,
    );
    await user.click(
      within(confirmation).getByRole('button', { name: 'Make undirected' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(savedDocument(host, information)).toEqual(before);
  });

  it('switching to undirected merges rules that become the same pair', async () => {
    const host = createInMemoryHost({
      sections: seededSections((sections) =>
        layOver(sections, edgeSection(KNOWS), {
          directed: true,
          endpointRules: [
            { sourceType: PERSON, targetType: PERSON },
            { sourceType: PERSON, targetType: FAMILY_MEMBER },
            { sourceType: FAMILY_MEMBER, targetType: PERSON },
          ],
        }),
      ),
    });
    const { user, onClose } = renderEdgeTypeEditor(host, KNOWS);
    const dialog = await editorDialog();

    await user.click(
      await within(dialog).findByRole('switch', { name: 'Directed' }),
    );
    const { confirmation } = await confirmedStages(false);
    expect(confirmation).toHaveTextContent(
      'One allowed connection names the same two node types as an earlier one and will be removed. The first of each pair is kept.',
    );
    // Making a type undirected removes things, so the confirmation is a
    // warning, which focuses Cancel.
    await waitFor(() =>
      expect(
        within(confirmation).getByRole('button', { name: 'Cancel' }),
      ).toHaveFocus(),
    );
    await user.click(
      within(confirmation).getByRole('button', { name: 'Make undirected' }),
    );

    expect(
      within(dialog).getByText(
        'One connection named the same two node types as an earlier one and was removed. The first of each pair was kept.',
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getAllByRole('combobox', { name: 'Between' }),
    ).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(savedDocument(host, edgeSection(KNOWS)).endpointRules).toEqual([
      { sourceType: PERSON, targetType: PERSON },
      { sourceType: PERSON, targetType: FAMILY_MEMBER },
    ]);
  });

  it('puts back the connections a merge removed when the type is made directed again', async () => {
    const rules = [
      { sourceType: PERSON, targetType: FAMILY_MEMBER },
      { sourceType: FAMILY_MEMBER, targetType: PERSON },
    ];
    const host = createInMemoryHost({
      sections: seededSections((sections) =>
        layOver(sections, edgeSection(KNOWS), {
          directed: true,
          endpointRules: rules,
        }),
      ),
    });
    const { user, onClose } = renderEdgeTypeEditor(host, KNOWS);
    const dialog = await editorDialog();
    const directed = await within(dialog).findByRole('switch', {
      name: 'Directed',
    });

    await user.click(directed);
    await user.click(
      within((await confirmedStages(false)).confirmation).getByRole('button', {
        name: 'Make undirected',
      }),
    );
    expect(
      within(dialog).getAllByRole('combobox', { name: 'Between' }),
    ).toHaveLength(1);
    await user.click(directed);
    await user.click(
      within((await confirmedStages(true)).confirmation).getByRole('button', {
        name: 'Make directed',
      }),
    );
    expect(
      within(dialog).getAllByRole('combobox', { name: 'From' }),
    ).toHaveLength(2);
    // Another change, so that there is something to save.
    const name = within(dialog).getByRole('textbox', {
      name: 'Edge type name',
    });
    await user.clear(name);
    await user.type(name, 'Acquainted');
    await user.click(screen.getByRole('button', { name: 'Save entity' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(savedDocument(host, edgeSection(KNOWS))).toMatchObject({
      name: 'Acquainted',
      directed: true,
      endpointRules: rules,
    });
  });

  it('refuses a connection listed twice before it is saved', async () => {
    const host = createInMemoryHost({ sections: seededSections() });
    const { user } = renderEdgeTypeEditor(host, KNOWS);
    const dialog = await editorDialog();

    const add = await within(dialog).findByRole('button', {
      name: 'Add connection',
    });
    for (const [first, second] of [
      [PERSON, FAMILY_MEMBER],
      [FAMILY_MEMBER, PERSON],
    ] as const) {
      await user.click(add);
      const between = within(dialog).getAllByRole('combobox', {
        name: 'Between',
      });
      const and = within(dialog).getAllByRole('combobox', { name: 'and' });
      const row = between.length - 1;
      const [source, target] = [between[row], and[row]];
      if (source === undefined || target === undefined) {
        throw new Error('no row was added');
      }
      await user.selectOptions(source, first);
      await user.selectOptions(target, second);
    }

    expect(
      within(dialog).getByText(
        'This connection is already listed. For an undirected edge type, the order of the two node types does not matter.',
      ),
    ).toBeInTheDocument();
  });

  const refusedStages = async (host: InMemoryHost) => {
    const { user, onClose } = renderEdgeTypeEditor(host, KNOWS);
    const dialog = await editorDialog();
    await user.click(
      await within(dialog).findByRole('button', { name: 'Add connection' }),
    );
    await user.selectOptions(
      within(dialog).getByRole('combobox', { name: 'Between' }),
      FAMILY_MEMBER,
    );
    await user.selectOptions(
      within(dialog).getByRole('combobox', { name: 'and' }),
      FAMILY_MEMBER,
    );
    await user.click(screen.getByRole('button', { name: 'Save entity' }));
    const alert = await within(dialog).findByText(/Nothing was saved\./);
    expect(onClose).not.toHaveBeenCalled();
    expect(savedDocument(host, edgeSection(KNOWS)).endpointRules).toBe(
      undefined,
    );
    return alert.textContent ?? '';
  };

  it('refuses rules that leave a census prompt without pairs', async () => {
    const host = createInMemoryHost({ sections: seededSections() });
    expect(await refusedStages(host)).toBe(
      'With these allowed connections, the stages "Sociogram", "Dyad Census", "One to Many Dyad Census", and "Tie-Strength Census" would have no two nodes they could connect. Nothing was saved. Add a connection between node types those stages use.',
    );
  });

  it('refuses rules that leave a Sociogram connect task without pairs', async () => {
    // Only the Sociogram's connect task is left creating the type.
    const host = createInMemoryHost({
      sections: seededSections((sections) => {
        for (const handle of [
          'dyad-census-1',
          'one-to-many-dyad-census-1',
          'tie-strength-census-1',
        ] as const) {
          const prompts = sections[stageSection(handle)]?.prompts;
          layOver(sections, stageSection(handle), {
            prompts: (Array.isArray(prompts) ? prompts : []).map(
              (prompt: unknown) =>
                isRecord(prompt)
                  ? { ...prompt, createEdge: FAMILY_EDGE }
                  : prompt,
            ),
          });
        }
      }),
    });
    expect(await refusedStages(host)).toBe(
      'With these allowed connections, the stage "Sociogram" would have no two nodes it could connect. Nothing was saved. Add a connection between node types that stage uses.',
    );
  });

  it('refuses rules that leave a Composer edge entry without pairs', async () => {
    const host = createInMemoryHost({
      sections: seededSections((sections) =>
        layOver(sections, stageSection('network-composer-1'), {
          edges: [
            {
              id: testId('composerEdge/knows'),
              subject: { entity: 'edge', type: KNOWS },
              label: { 'en-US': 'Knows' },
            },
          ],
        }),
      ),
    });
    expect(await refusedStages(host)).toBe(
      'With these allowed connections, the stages "Sociogram", "Dyad Census", "One to Many Dyad Census", "Tie-Strength Census", and "Network Composer" would have no two nodes they could connect. Nothing was saved. Add a connection between node types those stages use.',
    );
  });

  it('refuses rules that leave a focal or listed node type of a One-to-Many prompt with nothing at the other end', async () => {
    const host = createInMemoryHost({
      sections: seededSections((sections) => {
        const prompts =
          sections[stageSection('one-to-many-dyad-census-1')]?.prompts;
        layOver(sections, stageSection('one-to-many-dyad-census-1'), {
          prompts: (Array.isArray(prompts) ? prompts : []).map(
            (prompt: unknown) =>
              isRecord(prompt)
                ? {
                    ...prompt,
                    createEdge: KNOWS,
                    focalTypes: [PERSON, FAMILY_MEMBER],
                    listedTypes: [PERSON, FAMILY_MEMBER],
                  }
                : prompt,
          ),
        });
      }),
    });
    const { user, onClose } = renderEdgeTypeEditor(host, KNOWS);
    const dialog = await editorDialog();
    await user.click(
      await within(dialog).findByRole('button', { name: 'Add connection' }),
    );
    await user.selectOptions(
      within(dialog).getByRole('combobox', { name: 'Between' }),
      PERSON,
    );
    await user.selectOptions(
      within(dialog).getByRole('combobox', { name: 'and' }),
      PERSON,
    );
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    // Every stage still has two people to connect, but a family member
    // taking a turn as the focal node would have nobody to be asked about,
    // and no family member would be listed.
    const alert = await within(dialog).findByText(/Nothing was saved\./);
    expect(alert.textContent).toBe(
      'With these settings, a prompt on the stage "One to Many Dyad Census" would have a focal node type that this edge type cannot connect to any of the listed node types, or a listed node type that it cannot connect to any of the focal node types. Nothing was saved. Change the focal or listed node types of that prompt first, or allow the connections that it needs.',
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(savedDocument(host, edgeSection(KNOWS)).endpointRules).toBe(
      undefined,
    );
  });

  /*
    Family members may know people. A One-to-Many prompt shows each node of
    type `focal` and lists the nodes of type `listed`. An undirected type has
    no focal role, so once the type is directed each focal node is the source
    of the edges.
  */
  const familyKnowsPeople = (focal: string, listed: string) =>
    createInMemoryHost({
      sections: seededSections((sections) => {
        layOver(sections, edgeSection(KNOWS), {
          endpointRules: [{ sourceType: FAMILY_MEMBER, targetType: PERSON }],
        });
        const prompts =
          sections[stageSection('one-to-many-dyad-census-1')]?.prompts;
        layOver(sections, stageSection('one-to-many-dyad-census-1'), {
          prompts: (Array.isArray(prompts) ? prompts : []).map(
            (prompt: unknown) => {
              if (!isRecord(prompt)) return prompt;
              const { focalRole: _stored, ...rest } = prompt;
              return {
                ...rest,
                createEdge: KNOWS,
                focalTypes: [focal],
                listedTypes: [listed],
              };
            },
          ),
        });
      }),
    });

  const makeDirected = async (host: InMemoryHost) => {
    const rendered = renderEdgeTypeEditor(host, KNOWS);
    const dialog = await editorDialog();
    await rendered.user.click(
      await within(dialog).findByRole('switch', { name: 'Directed' }),
    );
    const { confirmation } = await confirmedStages(true);
    await rendered.user.click(
      within(confirmation).getByRole('button', { name: 'Make directed' }),
    );
    await rendered.user.click(
      screen.getByRole('button', { name: 'Save entity' }),
    );
    return { ...rendered, dialog };
  };

  it('makes the type directed when every focal node of a One-to-Many prompt is at the end of the edge that its connections allow', async () => {
    const host = familyKnowsPeople(FAMILY_MEMBER, PERSON);
    const { dialog, onClose } = await makeDirected(host);

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(within(dialog).queryByText(/Nothing was saved\./)).toBeNull();
    expect(savedDocument(host, edgeSection(KNOWS)).directed).toBe(true);
  });

  it('refuses to make the type directed when the focal nodes of a One-to-Many prompt would be at the other end', async () => {
    const host = familyKnowsPeople(PERSON, FAMILY_MEMBER);
    const { dialog, onClose } = await makeDirected(host);

    // Each person would be the source of the edges, and no edge may go from
    // a person to a family member. The prompt asks only about those two
    // types, so the stage would have no pair of nodes to connect at all.
    const alert = await within(dialog).findByText(/Nothing was saved\./);
    expect(alert.textContent).toBe(
      'With these allowed connections, the stage "One to Many Dyad Census" would have no two nodes it could connect. Nothing was saved. Add a connection between node types that stage uses.',
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(savedDocument(host, edgeSection(KNOWS)).directed).toBe(undefined);
  });

  it('saves a change that leaves no stage newly without work, even where one already was', async () => {
    // The rules already leave every stage that creates knows edges with no
    // pair; renaming the type does not make that worse.
    const host = createInMemoryHost({
      sections: seededSections((sections) =>
        layOver(sections, edgeSection(KNOWS), {
          endpointRules: [
            { sourceType: FAMILY_MEMBER, targetType: FAMILY_MEMBER },
          ],
        }),
      ),
    });
    const { user, onClose } = renderEdgeTypeEditor(host, KNOWS);
    const dialog = await editorDialog();
    const name = await within(dialog).findByRole('textbox', {
      name: 'Edge type name',
    });
    await user.clear(name);
    await user.type(name, 'Acquainted');
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(savedDocument(host, edgeSection(KNOWS)).name).toBe('Acquainted');
  });

  it.each([
    [
      'a row with a node type still to choose',
      [{ sourceType: PERSON, targetType: '' }],
      'Choose a node type for both ends of each connection, or remove the connection.',
    ],
    [
      'a row listed twice',
      [
        { sourceType: PERSON, targetType: PERSON },
        { sourceType: PERSON, targetType: PERSON },
      ],
      'Remove the connections that are listed twice.',
    ],
  ])('refuses to save %s', async (_, endpointRules, message) => {
    const host = createInMemoryHost({ sections: seededSections() });
    const before = savedDocument(host, edgeSection(KNOWS));
    const { user, onClose } = renderEdgeTypeEditor(host, KNOWS);
    const dialog = await editorDialog();
    const add = await within(dialog).findByRole('button', {
      name: 'Add connection',
    });
    for (const [index, rule] of endpointRules.entries()) {
      await user.click(add);
      const source = within(dialog).getAllByRole('combobox', {
        name: 'Between',
      })[index];
      const target = within(dialog).getAllByRole('combobox', {
        name: 'and',
      })[index];
      if (source === undefined || target === undefined) {
        throw new Error('no row was added');
      }
      await user.selectOptions(source, rule.sourceType);
      if (rule.targetType !== '') {
        await user.selectOptions(target, rule.targetType);
      }
    }
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    expect(await within(dialog).findByText(message)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(savedDocument(host, edgeSection(KNOWS))).toEqual(before);
  });

  it('marks only the empty picker of an incomplete row, and focuses it on a refused save', async () => {
    const host = createInMemoryHost({ sections: seededSections() });
    const { user } = renderEdgeTypeEditor(host, KNOWS);
    const dialog = await editorDialog();
    const add = await within(dialog).findByRole('button', {
      name: 'Add connection',
    });
    await user.click(add);
    await user.selectOptions(
      within(dialog).getByRole('combobox', { name: 'Between' }),
      PERSON,
    );
    await user.selectOptions(
      within(dialog).getByRole('combobox', { name: 'and' }),
      PERSON,
    );
    await user.click(add);
    const [, source] = within(dialog).getAllByRole('combobox', {
      name: 'Between',
    });
    if (source === undefined) throw new Error('no row was added');
    await user.selectOptions(source, PERSON);
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    const [, target] = within(dialog).getAllByRole('combobox', {
      name: 'and',
    });
    await waitFor(() => expect(target).toHaveFocus());
    expect(target).toHaveAttribute('aria-invalid', 'true');
    expect(source).toHaveAttribute('aria-invalid', 'false');
  });

  it('lets a type a pedigree uses be made undirected again', async () => {
    const host = createInMemoryHost({
      sections: seededSections((sections) =>
        layOver(sections, edgeSection(FAMILY_EDGE), { directed: true }),
      ),
    });
    const { user, onClose } = renderEdgeTypeEditor(host, FAMILY_EDGE);
    const dialog = await editorDialog();
    const directed = await within(dialog).findByRole('switch', {
      name: 'Directed',
    });
    await waitFor(() => expect(directed).toBeEnabled());
    await user.click(directed);
    const { confirmation } = await confirmedStages(false);
    await user.click(
      within(confirmation).getByRole('button', { name: 'Make undirected' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(
      Object.hasOwn(savedDocument(host, edgeSection(FAMILY_EDGE)), 'directed'),
    ).toBe(false);
  });

  it('does not list or rewrite a stage whose only use of the type is a stage filter or a condition', async () => {
    const alterForm = stageSection('alter-form-1');
    const ordinalBin = stageSection('ordinal-bin-1');
    const sections = seededSections((seeded) => {
      // Directed, so that the switch is the one that rewrites stages.
      layOver(seeded, edgeSection(KNOWS), { directed: true });
      layOver(seeded, alterForm, {
        filter: { join: 'OR', rules: [KNOWS_EDGE_RULE] },
      });
      layOver(seeded, ordinalBin, {
        conditions: {
          [testId('condition/knows-most')]: {
            about: 'node',
            rules: [
              {
                type: 'edge',
                id: testId('rule/knows-most'),
                options: { type: KNOWS, count: 'MOST' },
              },
            ],
          },
        },
      });
    });
    const before = structuredClone([sections[alterForm], sections[ordinalBin]]);
    const host = createInMemoryHost({ sections });
    const { user, onClose } = renderEdgeTypeEditor(host, KNOWS);
    const dialog = await editorDialog();
    await user.click(
      await within(dialog).findByRole('switch', { name: 'Directed' }),
    );
    const { confirmation, stages } = await confirmedStages(false);
    // The same stages as with no filter or condition naming the type.
    expect(stages).toEqual([
      'Sociogram: edges will have no direction.',
      'Dyad Census: edges will have no direction.',
      'One to Many Dyad Census: edges will have no direction.',
      'Tie-Strength Census: edges will have no direction.',
      'Alter Edge Form: edges will have no direction.',
      'Narrative: edges will have no direction.',
    ]);
    await user.click(
      within(confirmation).getByRole('button', { name: 'Make undirected' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(savedDocument(host, edgeSection(KNOWS)).directed).toBeUndefined();
    expect([
      savedDocument(host, alterForm),
      savedDocument(host, ordinalBin),
    ]).toEqual(before);
  });
});
