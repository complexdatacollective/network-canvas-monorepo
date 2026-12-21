import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Fragment, StrictMode, useState } from 'react';
import { describe, expect, it } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type { FieldValue } from '@codaco/fresco-ui/form/store/types';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import type { StageType } from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';

import {
  type StageFormStoreApi,
  useStageEditorForm,
} from '../../form/stageEditorContext.ts';
import StageEditorShell from '../../form/StageEditorShell.tsx';
import { ProtocolBuilder } from '../../ProtocolBuilder.tsx';
import { ResourceClientProvider } from '../../resources/client.tsx';
import { StageEditSession, type StageEditTarget } from '../../stageEdit.tsx';
import { createInMemoryHost } from '../../testing/host/createInMemoryHost.ts';
import HostStageTitle from '../../testing/HostStageTitle.tsx';
import {
  HARNESS_PRINCIPAL,
  SeedProtocolCache,
} from '../../testing/seedProtocolCache.tsx';
import { testId, testTypeId, testVariableId } from '../../testing/testId.ts';
import type { StageLabelPanel } from '../proposeStageLabel.ts';
import { type StageName, useStageName } from '../useStageName.ts';
import { useStageNameField } from '../useStageNameField.ts';
import {
  type StandingStageNameProposal,
  useStandingStageNameProposal,
} from '../useStandingStageNameProposal.ts';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const FRIENDSHIP = testTypeId('friendship');
const DIABETES = testVariableId('diabetes');
const ASTHMA = testVariableId('asthma');

const EDITED_STAGE_ID = 'stage-edited';
const EDITED_SECTION = sectionId({ kind: 'stage', stageId: EDITED_STAGE_ID });

const personNode = (name: string): SectionDoc =>
  withDefaultNodeLabel({
    name,
    color: 'node-color-seq-1',
    shape: { default: 'circle' },
    variables: {
      [DIABETES]: { name: 'Diabetes', type: 'boolean' },
      [ASTHMA]: { name: 'Asthma', type: 'boolean' },
    },
  });

const informationStage = (id: string, label: string): SectionDoc => ({
  id,
  type: 'Information',
  label: { en: label },
  content: { en: label },
});

const ENGLISH = { defaultLocale: 'en', locales: ['en'] };
const ENGLISH_AND_SPANISH = { defaultLocale: 'en', locales: ['en', 'es'] };

type SectionMap = Record<string, SectionDoc>;

const protocolSections = (extra: SectionMap = {}): SectionMap => ({
  [sectionId({ kind: 'settings' })]: { localization: ENGLISH },
  [sectionId({ kind: 'stageOrder' })]: {
    stages: [testId('stage-other')],
  },
  [sectionId({ kind: 'stage', stageId: testId('stage-other') })]:
    informationStage(testId('stage-other'), 'An existing stage'),
  [sectionId({ kind: 'codebookNode', typeId: PERSON })]: personNode('Person'),
  [sectionId({ kind: 'codebookNode', typeId: PLACE })]: personNode('Place'),
  [sectionId({ kind: 'codebookEdge', typeId: FRIENDSHIP })]: {
    name: 'Friendship',
    variables: {},
  },
  ...extra,
});

type EditorOptions = Readonly<{
  type?: StageType;
  fields?: SectionDoc;
  sections?: SectionMap;
  /**
   * Opens the stage as one the interview already contains, rather than one
   * being created. Only a stage being created is named automatically, and that
   * is the open edit's own answer — the hook is told nothing.
   */
  existing?: boolean;
  /**
   * Draws no name control at all, and hands the hook's own answer back
   * instead. What a host with a rename dialog and no stage title does.
   */
  headless?: boolean;
  /**
   * Mounts the editor under `StrictMode`, which runs every effect, its cleanup
   * and the effect again before the first paint — what a host's development
   * build does to the editor on every mount.
   */
  strict?: boolean;
}>;

function Editor({
  sections,
  target,
  headless,
  onStore,
  onLiveDraft,
  onStanding,
  onHost,
  onName,
}: {
  sections: SectionMap;
  target: StageEditTarget;
  headless: boolean;
  onStore: (storeApi: StageFormStoreApi) => void;
  onLiveDraft: (read: () => SectionDoc) => void;
  onStanding: (standing: StandingStageNameProposal) => void;
  onHost: (host: ReturnType<typeof createInMemoryHost>) => void;
  onName: (name: StageName) => void;
}) {
  const [host] = useState(() => {
    const built = createInMemoryHost({
      sections,
      principal: HARNESS_PRINCIPAL,
    });
    onHost(built);
    return built;
  });

  return (
    <ProtocolBuilder adapter={host.adapter} protocolId={host.protocolId}>
      <SeedProtocolCache store={host.store}>
        <ResourceClientProvider>
          <StageEditSession target={target} formId="stage-form">
            <StageEditorShell>
              {headless ? <HeadlessName onName={onName} /> : <HostStageTitle />}
              <Probe
                onStore={onStore}
                onLiveDraft={onLiveDraft}
                onStanding={onStanding}
              />
            </StageEditorShell>
          </StageEditSession>
        </ResourceClientProvider>
      </SeedProtocolCache>
    </ProtocolBuilder>
  );
}

function Probe({
  onStore,
  onLiveDraft,
  onStanding,
}: {
  onStore: (api: StageFormStoreApi) => void;
  onLiveDraft: (read: () => SectionDoc) => void;
  onStanding: (standing: StandingStageNameProposal) => void;
}) {
  const { storeApi, liveDraft } = useStageEditorForm();
  onStore(storeApi);
  onLiveDraft(liveDraft);
  onStanding(useStandingStageNameProposal());
  return null;
}

/**
 * The name with nothing DRAWN from it: no control, no label, no refusal.
 *
 * Two hooks, because they answer two different questions. `useStageName` is
 * the value and the writes, and may be called anywhere and as often as a host
 * likes. `useStageNameField` is the registration — the one thing that puts the
 * name among the paths a submit is entitled to write — and has exactly one
 * caller. A host with a rename dialog and no title needs both: without the
 * second, the rename is written into a form the save then ignores, and the
 * researcher watches it disappear on save.
 */
function HeadlessName({ onName }: { onName: (name: StageName) => void }) {
  onName(useStageName());
  useStageNameField();
  return null;
}

/**
 * A stage editor driven the way a host drives one: the package's own host
 * contract served from memory, the real shell, and the title a host draws from
 * the hook's own bindings. Nothing about the codebook, the asset manifest or
 * the stage order is mocked — every one of them is read from the protocol the
 * host serves.
 */
function renderEditor(options: EditorOptions = {}) {
  const headless = options.headless === true;
  const type = options.type ?? 'NameGenerator';
  const fields = options.fields ?? {};
  const existing = options.existing === true;
  const Wrapper = options.strict === true ? StrictMode : Fragment;
  const sections: SectionMap = {
    ...(options.sections ?? protocolSections()),
    ...(existing
      ? { [EDITED_SECTION]: { id: EDITED_STAGE_ID, type, ...fields } }
      : {}),
  };
  const target: StageEditTarget = existing
    ? { sectionId: EDITED_SECTION }
    : { stageType: type, position: 1, fields };

  let storeApi: StageFormStoreApi | null = null;
  let host: ReturnType<typeof createInMemoryHost> | null = null;
  let stageName: StageName | null = null;
  let readLiveDraft: (() => SectionDoc) | null = null;
  let standing: StandingStageNameProposal | null = null;

  render(
    <Wrapper>
      <DialogProvider>
        <Editor
          sections={sections}
          target={target}
          headless={headless}
          onStore={(api) => {
            storeApi = api;
          }}
          onLiveDraft={(read) => {
            readLiveDraft = read;
          }}
          onStanding={(answer) => {
            standing = answer;
          }}
          onHost={(built) => {
            host = built;
          }}
          onName={(name) => {
            stageName = name;
          }}
        />
      </DialogProvider>
    </Wrapper>,
  );

  const input = headless
    ? undefined
    : screen.getByRole('textbox', { name: 'Stage name' });

  return {
    /** The name control. Absent — and asked for by mistake — when headless. */
    get input(): HTMLElement {
      if (input === undefined) {
        throw new Error('This editor draws no name control.');
      }
      return input;
    },
    /** What the hook last answered. Read fresh, never held across an act. */
    name: () => stageName as StageName | null,
    /** The document a submit would write, as the form holds it right now. */
    liveDraft: () => (readLiveDraft as (() => SectionDoc) | null)?.(),
    /** What `useStandingStageNameProposal` last answered. */
    standing: () => standing as StandingStageNameProposal | null,
    setValue: (name: string, value: FieldValue) =>
      act(() => {
        storeApi?.getState().setFieldValue(name, value);
      }),
    /** The protocol's languages changed somewhere other than this editor. */
    changeLocalization: (localization: {
      defaultLocale: string;
      locales: string[];
    }) =>
      act(() => {
        host?.store.applyAsCollaborator(sectionId({ kind: 'settings' }), {
          localization,
        });
      }),
    /** A codebook change made somewhere other than this editor. */
    renameNodeType: (typeId: string, definition: SectionDoc) =>
      act(() => {
        host?.store.applyAsCollaborator(
          sectionId({ kind: 'codebookNode', typeId }),
          definition,
        );
      }),
  };
}

/** Long enough for a wrongly-armed proposal to have overwritten the field. */
const settle = () =>
  act(
    () =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, 50);
      }),
  );

describe('useStageName', () => {
  it('proposes a name from the stage type and refines it from the subject', async () => {
    const { input, setValue } = renderEditor();

    await waitFor(() => expect(input).toHaveValue('Form Name Generator'));

    setValue('subject', { entity: 'node', types: [PERSON] });
    await waitFor(() =>
      expect(input).toHaveValue('Person Form Name Generator'),
    );
  });

  /**
   * `StrictMode` unmounts the editor and mounts it again before anything is
   * painted, and the form empties itself in between. The record of what the
   * editor has already proposed has to go with the form's values: kept, it
   * reads the emptied name as one the researcher cleared and leaves it empty.
   */
  it('proposes a name when the editor is mounted twice by StrictMode', async () => {
    const { input } = renderEditor({ strict: true });

    await waitFor(() => expect(input).toHaveValue('Form Name Generator'));
  });

  it('reads the subject from the committed draft when no field holds it', async () => {
    const { input } = renderEditor({
      type: 'Sociogram',
      fields: { subject: { entity: 'edge', type: FRIENDSHIP } },
    });

    await waitFor(() => expect(input).toHaveValue('Friendship Sociogram'));
  });

  it('names a Network Composer for the node type of its one node entry', async () => {
    const entry = (id: string, type: string) => ({
      id: testId(id),
      subject: { entity: 'node', type },
      label: { en: id },
    });
    const { input, setValue } = renderEditor({
      type: 'NetworkComposer',
      fields: { nodes: [entry('people', PERSON)] },
    });

    await waitFor(() => expect(input).toHaveValue('Person Network Composer'));

    // A stage that adds several node types is named for none of them.
    setValue('nodes', [entry('people', PERSON), entry('places', PLACE)]);
    await waitFor(() => expect(input).toHaveValue('Network Composer'));
  });

  it('qualifies an Information stage from the asset manifest', async () => {
    const { input } = renderEditor({
      type: 'Information',
      fields: {
        content: {
          en: 'Some prose\n\n![A film](asset:asset-video)\n\n![A photo](asset:asset-image)',
        },
      },
      sections: protocolSections({
        [sectionId({ kind: 'assets' })]: {
          'asset-video': { name: 'A film', type: 'video', source: 'film.mp4' },
          'asset-image': {
            name: 'A photo',
            type: 'image',
            source: 'photo.png',
          },
        },
      }),
    });

    await waitFor(() =>
      expect(input).toHaveValue('Information with Image & Video'),
    );
  });

  describe('an Information page naming files in its text', () => {
    const MANIFEST = {
      'asset-video': { name: 'A film', type: 'video', source: 'film.mp4' },
      'asset-image': { name: 'A photo', type: 'image', source: 'photo.png' },
      'asset-audio': { name: 'A song', type: 'audio', source: 'song.mp3' },
      'asset-roster': { name: 'People', type: 'network', source: 'people.csv' },
    };
    const informationNamed = async (
      content: Record<string, string>,
      localization?: typeof ENGLISH,
    ) => {
      const { input } = renderEditor({
        type: 'Information',
        fields: { content },
        sections: protocolSections({
          [sectionId({ kind: 'assets' })]: MANIFEST,
          ...(localization === undefined
            ? {}
            : { [sectionId({ kind: 'settings' })]: { localization } }),
        }),
      });
      return input;
    };
    const page = (...ids: string[]) =>
      ['Some prose', ...ids.map((id) => `![](asset:${id})`)].join('\n\n');

    it.each([
      [['asset-image'], 'Information with Image'],
      [['asset-video'], 'Information with Video'],
      [['asset-audio'], 'Information with Audio'],
      [['asset-image', 'asset-video'], 'Information with Image & Video'],
      [['asset-video', 'asset-image'], 'Information with Image & Video'],
      [['asset-image', 'asset-audio'], 'Information with Image & Audio'],
      [['asset-video', 'asset-audio'], 'Information with Video & Audio'],
      [
        ['asset-audio', 'asset-video', 'asset-image'],
        'Information with Image, Video & Audio',
      ],
      [['asset-image', 'asset-image'], 'Information with Image'],
    ])('is named for %j', async (assets, expected) => {
      const input = await informationNamed({ en: page(...assets) });
      await waitFor(() => expect(input).toHaveValue(expected));
    });

    it('is named for no media when its text names no file', async () => {
      const input = await informationNamed({ en: page() });
      await waitFor(() => expect(input).toHaveValue('Information'));
    });

    it('is not named for a file that is not an image, video or audio', async () => {
      const input = await informationNamed({ en: page('asset-roster') });
      await waitFor(() => expect(input).toHaveValue('Information'));
    });

    it('is not named for a file the protocol does not hold', async () => {
      const input = await informationNamed({ en: page('asset-missing') });
      await waitFor(() => expect(input).toHaveValue('Information'));
    });

    it('is named for a file only a language other than the default shows', async () => {
      const input = await informationNamed(
        { en: page(), es: page('asset-video') },
        ENGLISH_AND_SPANISH,
      );
      await waitFor(() => expect(input).toHaveValue('Information with Video'));
    });

    it('is named for the files of every language together', async () => {
      const input = await informationNamed(
        { en: page('asset-image'), es: page('asset-audio') },
        ENGLISH_AND_SPANISH,
      );
      await waitFor(() =>
        expect(input).toHaveValue('Information with Image & Audio'),
      );
    });

    it('is not named for an image written as code rather than as a block', async () => {
      const input = await informationNamed({
        en: 'Write `![](asset:asset-video)` to add one.',
      });
      await waitFor(() => expect(input).toHaveValue('Information'));
    });
  });

  it('qualifies a name generator from the panels beside its question', async () => {
    const { input } = renderEditor({
      fields: { panels: [{ dataSource: 'roster-asset' }] },
    });

    await waitFor(() =>
      expect(input).toHaveValue('Form Name Generator with Roster Panels'),
    );
  });

  it('re-proposes when the codebook changes underneath the editor', async () => {
    const { input, renameNodeType, setValue } = renderEditor();
    setValue('subject', { entity: 'node', types: [PERSON] });
    await waitFor(() =>
      expect(input).toHaveValue('Person Form Name Generator'),
    );

    renameNodeType(PERSON, personNode('Participant'));

    await waitFor(() =>
      expect(input).toHaveValue('Participant Form Name Generator'),
    );
  });

  it('never overwrites a name the researcher typed', async () => {
    const { input, renameNodeType, setValue } = renderEditor();
    await waitFor(() => expect(input).toHaveValue('Form Name Generator'));

    // One change, the way selecting all and typing arrives.
    fireEvent.change(input, { target: { value: 'My custom stage' } });
    await waitFor(() => expect(input).toHaveValue('My custom stage'));

    // Two different reasons the proposal would be recomputed: the draft
    // changing, and the codebook changing under the editor. Neither is licence
    // to replace what the researcher typed.
    setValue('subject', { entity: 'node', types: [PERSON] });
    renameNodeType(PERSON, personNode('Participant'));

    await settle();
    expect(input).toHaveValue('My custom stage');
  });

  it('leaves a cleared name empty while typing, and re-proposes on blur', async () => {
    const { input } = renderEditor();
    await waitFor(() => expect(input).toHaveValue('Form Name Generator'));

    // Clearing must not instantly refill and fight a rename mid-keystroke.
    fireEvent.change(input, { target: { value: '' } });
    await settle();
    expect(input).toHaveValue('');

    fireEvent.blur(input);
    await waitFor(() => expect(input).toHaveValue('Form Name Generator'));
  });

  it('proposes nothing for a stage that is not being created', async () => {
    const { input, setValue } = renderEditor({
      type: 'Sociogram',
      fields: { label: { en: 'Hand named' } },
      existing: true,
    });

    setValue('subject', { entity: 'node', types: [PERSON] });
    await settle();
    expect(input).toHaveValue('Hand named');
  });

  /**
   * A proposal is offered for every stage, named or not — only WRITING it
   * unasked is reserved for a stage being created. A host with a "suggest a
   * name" control takes the same proposal by hand, on a stage that already
   * exists.
   */
  it('names an existing stage when a host accepts the proposal', async () => {
    const { name, liveDraft } = renderEditor({
      type: 'Sociogram',
      fields: { subject: { entity: 'node', types: [PERSON] } },
      existing: true,
      headless: true,
    });

    await settle();
    expect(name()?.value).toBe('');
    // Offered even though nothing will write it unasked, which is the whole
    // of what a "suggest a name" control needs.
    expect(name()?.proposal).toBe('Person Sociogram');

    act(() => {
      name()?.acceptProposal();
    });

    await waitFor(() => expect(name()?.value).toBe('Person Sociogram'));
    expect(liveDraft()?.label).toEqual({ en: 'Person Sociogram' });
  });

  it('leaves an existing stage with an empty name empty', async () => {
    // A hand-authored or migrated stage with no name is still not a stage
    // being created, and filling it in would be this editor putting a name
    // into a protocol nobody asked it to name.
    const { input } = renderEditor({
      type: 'Sociogram',
      fields: {},
      existing: true,
    });

    await settle();
    expect(input).toHaveValue('');
    fireEvent.blur(input);
    await settle();
    expect(input).toHaveValue('');
  });

  /**
   * A host that DRAWS no name control still renames the stage, as long as it
   * has bound the field.
   *
   * `useStageNameField` is what registers it, and registration is what makes
   * the name one of the paths a submit is entitled to write — a rename written
   * at an unregistered path round-trips untouched, like every other key the
   * editor never rendered.
   */
  it('renames a stage from a host that draws no control', async () => {
    const { name, liveDraft } = renderEditor({
      type: 'Sociogram',
      fields: { label: { en: 'Hand named' } },
      existing: true,
      headless: true,
    });

    // Settled rather than merely rendered: until the host has answered the
    // acquire the editor may not write at all, and a rename made in that
    // window is refused like any other — which is the same answer a
    // structural write gets, and the reason it is worth trying again in a
    // moment.
    await settle();
    expect(name()?.value).toBe('Hand named');

    act(() => {
      name()?.setValue('Renamed from a menu');
    });

    expect(liveDraft()?.label).toEqual({ en: 'Renamed from a menu' });
    expect(name()?.value).toBe('Renamed from a menu');
  });
});

describe('a name written in more than one language', () => {
  const bilingual = (extra: SectionMap = {}) =>
    protocolSections({
      [sectionId({ kind: 'settings' })]: { localization: ENGLISH_AND_SPANISH },
      ...extra,
    });

  it('renames only the translation in the editing language', async () => {
    const user = userEvent.setup();
    const { input, liveDraft } = renderEditor({
      type: 'Sociogram',
      fields: { label: { en: 'Hand named', es: 'Nombrado a mano' } },
      existing: true,
      sections: bilingual(),
    });
    await settle();
    expect(input).toHaveValue('Hand named');
    expect(input.closest('[lang]')).toHaveAttribute('lang', 'en');

    await user.click(screen.getByRole('button', { name: /Editing language/ }));
    await user.click(
      await screen.findByRole('menuitemradio', { name: /^español/ }),
    );

    const spanish = screen.getByRole('textbox', { name: 'Stage name' });
    expect(spanish).toHaveValue('Nombrado a mano');
    expect(spanish.closest('[lang]')).toHaveAttribute('lang', 'es');

    fireEvent.change(spanish, { target: { value: 'Sociograma' } });
    expect(liveDraft()?.label).toEqual({ en: 'Hand named', es: 'Sociograma' });
  });

  it('writes a proposal as the default language and keeps the translations', async () => {
    const { name, liveDraft } = renderEditor({
      type: 'Sociogram',
      fields: {
        label: { es: 'Sociograma' },
        subject: { entity: 'node', types: [PERSON] },
      },
      existing: true,
      headless: true,
      sections: bilingual(),
    });
    await settle();
    expect(name()?.value).toBe('');

    act(() => {
      name()?.acceptProposal();
    });

    await waitFor(() =>
      expect(liveDraft()?.label).toEqual({
        es: 'Sociograma',
        en: 'Person Sociogram',
      }),
    );
  });

  it('dedupes a proposal against the default-language names only', async () => {
    const { input } = renderEditor({
      type: 'Information',
      sections: bilingual({
        [sectionId({ kind: 'stage', stageId: testId('stage-other') })]: {
          ...informationStage(testId('stage-other'), 'About the study'),
          label: { en: 'About the study', es: 'Information' },
        },
      }),
    });

    await waitFor(() => expect(input).toHaveValue('Information'));
  });
});

const inDefaultLanguage = (
  defaultLocale: string,
  locales: string[] = [defaultLocale],
) =>
  protocolSections({
    [sectionId({ kind: 'settings' })]: {
      localization: { defaultLocale, locales },
    },
  });

describe('a name in the protocol’s default language', () => {
  it('is proposed in that language, and written as that language alone', async () => {
    const { input, setValue, liveDraft } = renderEditor({
      sections: inDefaultLanguage('es', ['es', 'en']),
    });

    await waitFor(() =>
      expect(input).toHaveValue('Generador de nombres (con formularios)'),
    );
    expect(input.closest('[lang]')).toHaveAttribute('lang', 'es');

    setValue('subject', { entity: 'node', types: [PERSON] });
    await waitFor(() =>
      expect(input).toHaveValue(
        'Generador de nombres (con formularios): Person',
      ),
    );
    expect(liveDraft()?.label).toEqual({
      es: 'Generador de nombres (con formularios): Person',
    });
  });

  // The standing proposal is what makes typing replace it: it must stand in
  // the language it was written in.
  it('stands as a proposal until the researcher changes it', async () => {
    const { input, standing } = renderEditor({
      sections: inDefaultLanguage('de'),
    });
    await waitFor(() =>
      expect(input).toHaveValue('Namensgenerator (mit Formularen)'),
    );
    expect(standing()?.isStanding()).toBe(true);

    fireEvent.change(input, { target: { value: 'Meine Etappe' } });
    expect(standing()?.isStanding()).toBe(false);
  });

  describe('when the default language changes while the stage is open', () => {
    it('proposes the name again in the new language, and drops the old proposal', async () => {
      const { input, changeLocalization, liveDraft } = renderEditor({
        sections: inDefaultLanguage('en', ['en', 'es']),
      });
      await waitFor(() => expect(input).toHaveValue('Form Name Generator'));

      changeLocalization({
        defaultLocale: 'es',
        locales: ['en', 'es'],
      });

      await waitFor(() =>
        expect(input).toHaveValue('Generador de nombres (con formularios)'),
      );
      // The English text was the editor's own proposal, not the researcher's.
      expect(liveDraft()?.label).toEqual({
        es: 'Generador de nombres (con formularios)',
      });
    });

    it('clears the old proposal when the new default has no wording', async () => {
      const { input, changeLocalization, liveDraft } = renderEditor({
        sections: inDefaultLanguage('en', ['en', 'sw']),
      });
      await waitFor(() => expect(input).toHaveValue('Form Name Generator'));

      changeLocalization({
        defaultLocale: 'sw',
        locales: ['en', 'sw'],
      });
      await settle();

      expect(input).toHaveValue('');
      expect(liveDraft()?.label).toBeUndefined();
    });

    it('keeps text the researcher wrote in the new default language', async () => {
      const { input, changeLocalization, liveDraft, setValue } = renderEditor({
        sections: inDefaultLanguage('en', ['en', 'es']),
      });
      await waitFor(() => expect(input).toHaveValue('Form Name Generator'));
      setValue('label', {
        en: 'Form Name Generator',
        es: 'Mis amigos',
      });

      changeLocalization({
        defaultLocale: 'es',
        locales: ['en', 'es'],
      });
      await settle();

      expect(input).toHaveValue('Mis amigos');
      expect(liveDraft()?.label).toEqual({
        en: 'Form Name Generator',
        es: 'Mis amigos',
      });
    });

    it('keeps a name the researcher typed', async () => {
      const { input, changeLocalization, liveDraft } = renderEditor({
        sections: inDefaultLanguage('en', ['en', 'es']),
      });
      await waitFor(() => expect(input).toHaveValue('Form Name Generator'));
      fireEvent.change(input, { target: { value: 'Friends' } });

      changeLocalization({
        defaultLocale: 'es',
        locales: ['en', 'es'],
      });
      await settle();

      expect(liveDraft()?.label).toEqual({ en: 'Friends' });
    });
  });

  describe('when Network Canvas has no wording in it', () => {
    const swahili = () => inDefaultLanguage('sw', ['sw', 'en']);

    it('proposes nothing and writes nothing', async () => {
      const { input, liveDraft, standing } = renderEditor({
        sections: swahili(),
      });
      await settle();

      expect(input).toHaveValue('');
      expect(liveDraft()?.label).toBeUndefined();
      expect(standing()?.isStanding()).toBe(false);
      // Not the English the protocol also has: only the default language counts.
      expect(screen.queryByDisplayValue(/Name Generator/)).toBeNull();
    });

    it('leaves the name empty when it is clicked into and left', async () => {
      const user = userEvent.setup();
      const { input, liveDraft } = renderEditor({ sections: swahili() });
      await settle();

      await user.click(input);
      await user.tab();
      await settle();

      expect(input).toHaveValue('');
      expect(liveDraft()?.label).toBeUndefined();
    });

    it('leaves a name the researcher typed alone as the stage is configured', async () => {
      const { input, setValue } = renderEditor({ sections: swahili() });
      await settle();
      fireEvent.change(input, { target: { value: 'Marafiki' } });

      setValue('subject', { entity: 'node', types: [PERSON] });
      await settle();

      expect(input).toHaveValue('Marafiki');
    });

    it('offers no proposal to a host, and accepting it changes nothing', async () => {
      const { name, liveDraft } = renderEditor({
        existing: true,
        headless: true,
        type: 'Sociogram',
        sections: swahili(),
      });
      await settle();
      expect(name()?.proposal).toBeUndefined();

      act(() => {
        name()?.acceptProposal();
      });
      await settle();

      expect(liveDraft()?.label).toBeUndefined();
    });
  });
});

/**
 * A proposed name is the editor's suggestion, not the researcher's work: it is
 * replaced by the first thing they type, and leaving a new stage that holds
 * nothing else loses nothing.
 */
describe('a proposed name nobody has touched', () => {
  it('is selected when the name is clicked, so typing replaces it', async () => {
    const user = userEvent.setup();
    const { input } = renderEditor();
    await waitFor(() => expect(input).toHaveValue('Form Name Generator'));

    await user.click(input);
    await user.keyboard('Friends');

    expect(input).toHaveValue('Friends');
  });

  it('is selected when the name is reached from the keyboard', async () => {
    const { input } = renderEditor();
    await waitFor(() => expect(input).toHaveValue('Form Name Generator'));

    act(() => {
      input.focus();
    });

    const control = input as HTMLTextAreaElement;
    expect(control.selectionStart).toBe(0);
    expect(control.selectionEnd).toBe('Form Name Generator'.length);
  });

  it('is not selected once the researcher has typed a name of their own', async () => {
    const user = userEvent.setup();
    const { input } = renderEditor();
    await waitFor(() => expect(input).toHaveValue('Form Name Generator'));
    fireEvent.change(input, { target: { value: 'My custom stage' } });

    await user.click(input);
    await user.keyboard(' 2');

    expect(input).toHaveValue('My custom stage 2');
  });

  it('is left out of the draft compared with what the protocol holds', async () => {
    const { input, liveDraft, standing } = renderEditor();
    await waitFor(() => expect(input).toHaveValue('Form Name Generator'));

    expect(standing()?.isStanding()).toBe(true);
    expect(liveDraft()?.label).toEqual({ en: 'Form Name Generator' });
    expect(
      standing()?.withoutProposal(liveDraft() ?? {}, {}).label,
    ).toBeUndefined();

    fireEvent.change(input, { target: { value: 'Friends' } });

    expect(standing()?.isStanding()).toBe(false);
    expect(standing()?.withoutProposal(liveDraft() ?? {}, {}).label).toEqual({
      en: 'Friends',
    });
  });

  it('keeps a translation added beside it as unsaved work', async () => {
    const { input, liveDraft, setValue, standing } = renderEditor({
      sections: protocolSections({
        [sectionId({ kind: 'settings' })]: {
          localization: ENGLISH_AND_SPANISH,
        },
      }),
    });
    await waitFor(() => expect(input).toHaveValue('Form Name Generator'));

    setValue('label', { en: 'Form Name Generator', es: 'Generador' });

    expect(standing()?.withoutProposal(liveDraft() ?? {}, {}).label).toEqual({
      es: 'Generador',
    });
  });

  it('is not selected while another language is being edited', async () => {
    const user = userEvent.setup();
    const { input } = renderEditor({
      sections: protocolSections({
        [sectionId({ kind: 'settings' })]: {
          localization: ENGLISH_AND_SPANISH,
        },
      }),
    });
    await waitFor(() => expect(input).toHaveValue('Form Name Generator'));

    await user.click(screen.getByRole('button', { name: /Editing language/ }));
    await user.click(
      await screen.findByRole('menuitemradio', { name: /^español/ }),
    );
    const spanish = screen.getByRole('textbox', { name: 'Stage name' });
    fireEvent.change(spanish, { target: { value: 'Generador' } });
    act(() => {
      spanish.blur();
    });

    // The English name is still the proposal, but the Spanish one shown is
    // the researcher's.
    await user.click(spanish);
    await user.keyboard('!');
    expect(spanish).toHaveValue('Generador!');
  });

  it('never stands on a stage the interview already contains', async () => {
    const { name, liveDraft, standing } = renderEditor({
      type: 'Sociogram',
      fields: { subject: { entity: 'node', types: [PERSON] } },
      existing: true,
      headless: true,
    });
    await settle();

    act(() => {
      name()?.acceptProposal();
    });
    await waitFor(() => expect(name()?.value).toBe('Person Sociogram'));

    // Accepting a proposal for a stage that exists is a rename, and unsaved.
    expect(standing()?.isStanding()).toBe(false);
    expect(standing()?.withoutProposal(liveDraft() ?? {}, {}).label).toEqual({
      en: 'Person Sociogram',
    });
  });
});

/**
 * The same inputs Architect's own auto-namer was tested against, run through
 * the package hook end to end. The expected strings are Architect's, so this
 * fails if the move changed what any of the parts contribute to a name — not
 * only if one part in isolation changed.
 */
describe('useStageName parity with Architect', () => {
  const cases: readonly Readonly<{
    name: string;
    type: StageType;
    fields: SectionDoc;
    panels?: readonly StageLabelPanel[];
    expected: string;
  }>[] = [
    {
      name: 'a subjectless name generator',
      type: 'NameGenerator',
      fields: {},
      expected: 'Form Name Generator',
    },
    {
      name: 'a name generator with a node subject',
      type: 'NameGenerator',
      fields: { subject: { entity: 'node', types: [PERSON] } },
      expected: 'Person Form Name Generator',
    },
    {
      name: 'network panels',
      type: 'NameGenerator',
      fields: {},
      panels: [{ dataSource: 'existing' }],
      expected: 'Form Name Generator with Network Panels',
    },
    {
      name: 'mixed panels',
      type: 'NameGeneratorQuickAdd',
      fields: {},
      panels: [{ dataSource: 'existing' }, { dataSource: 'roster-asset' }],
      expected: 'Quick Add Name Generator with Panels',
    },
    {
      name: 'a stage type with no qualifier',
      type: 'Sociogram',
      fields: { subject: { entity: 'edge', type: FRIENDSHIP } },
      expected: 'Friendship Sociogram',
    },
  ];

  it.each(cases)('derives the same name for $name', async (testCase) => {
    const { input } = renderEditor({
      type: testCase.type,
      fields: {
        ...testCase.fields,
        ...(testCase.panels === undefined ? {} : { panels: testCase.panels }),
      },
    });

    await waitFor(() => expect(input).toHaveValue(testCase.expected));
  });
});
