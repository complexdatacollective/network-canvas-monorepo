import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { commonCatalogLoaders } from '@codaco/app-i18n/common';
import { ecosystemLocales, loadCatalog } from '@codaco/app-i18n/locales';
import { createAppIntl, type IntlShape } from '@codaco/app-i18n/messages';
import { AppI18nProvider } from '@codaco/app-i18n/react';
import { frescoUiCatalogLoaders } from '@codaco/fresco-ui/locales';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import {
  testTypeId,
  testVariableId,
  testId,
} from '@codaco/protocol-builder-core/testing/testId';
import { protocolValidationCatalogLoaders } from '@codaco/protocol-validation/locales';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { protocolBuilderCatalogLoaders } from '../../locales/catalogs.ts';
import type { ProtocolLocalization } from '../../localization/localizedText.ts';
import { ProtocolLocalizationProvider } from '../../localization/ProtocolLocalization.tsx';
import type { ProtocolBuilderProtocolContext } from '../../protocol-context.ts';
import {
  attributeField,
  chooseAttribute,
} from '../../testing/attributePicker.ts';
import { readMessage } from '../../testing/i18n.ts';
import {
  expectNoLocaleLeaks,
  protocolStrings,
} from '../../testing/localeSweep.ts';
import CodebookEntityEditor from '../components/CodebookEntityEditor.tsx';
import CodebookSurface from '../components/CodebookSurface.tsx';
import VariableEditor from '../components/VariableEditor.tsx';
import { codebookRefusalMessage } from '../compoundFailureCopy.ts';
import VariableValidationEditor from '../validation/VariableValidationEditor.tsx';
import type { ValidationMap } from '../variableValidation.ts';
import { ruleMapPrecheck } from '../variableValidation.ts';
import type { CodebookWriteOutcome } from '../writes.ts';
import { CodebookEditorHost } from './codebookEditorHost.tsx';

const NEW_VARIABLE_ID = testVariableId('new-variable');

const PERSON = testTypeId('person');
const KNOWS = testTypeId('knows');
const AGE = testVariableId('age');
const CLOSENESS = testVariableId('closeness');
const CONSENT = testVariableId('consent');
const ETHNICITY = testVariableId('ethnicity');
const HEIGHT = testVariableId('height');
const COMMENT = testVariableId('comment');

/**
 * The codebook read in the researcher's own language, through both routes the
 * copy in this directory takes.
 *
 * `CodebookSurface` renders its own words with `useAppIntl()`. A validation
 * refusal takes the other route: it is produced with no formatter at all,
 * encoded with `createMessageError`, and only chooses its words where it is
 * rendered. The two have to agree, and the refusal is the harder case —
 * its sentence carries a REFERENCE to the rule's own name, so a half-converted
 * rule label would show a Spanish sentence with an English rule in the middle
 * of it.
 *
 * The rest of this directory's suite mounts no provider, so every component
 * renders its English `defaultMessage` and the existing English assertions
 * stand. This is the one test that mounts one.
 */
const LOCALIZATION: ProtocolLocalization = {
  defaultLocale: 'en',
  locales: ['en'],
};

/** The protocol's languages, which the editors' localized fields edit in. */
const inProtocol = (children: ReactNode) => (
  <CodebookEditorHost>
    <ProtocolLocalizationProvider localization={LOCALIZATION}>
      {children}
    </ProtocolLocalizationProvider>
  </CodebookEditorHost>
);

const context: ProtocolBuilderProtocolContext = {
  codebook: {
    node: {
      [PERSON]: nodeTypeFixture({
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
        [CONSENT]: {
          name: 'Consent',
          type: 'boolean',
        },
      },
    },
  },
  assets: {},
  orderedStages: [],
  issues: [],
  localization: LOCALIZATION,
};

/**
 * The catalog a host actually mounts, in the merge order `loadCatalog`
 * documents: common verbs, then the shared components, then this package,
 * then the shared validation rule names `@codaco/protocol-validation` owns
 * (Architect merges them in the same order).
 *
 * All four layers matter to a sweep. Passing only this package's own Spanish
 * leaves `commonMessages.cancel` and every `frescoUi.*` id falling back to
 * English, and the fallbacks are not harmless noise: fresco-ui's field marker
 * is "Required", which is also the English of this package's own
 * `variableValidation.requiredLabel`, so the sweep reported a protocol-builder
 * leak for a string protocol-builder never rendered. Mounting what a host
 * mounts is what makes the English left on screen this package's own.
 */
const SPANISH = await loadCatalog(
  'es',
  commonCatalogLoaders,
  frescoUiCatalogLoaders,
  protocolBuilderCatalogLoaders,
  protocolValidationCatalogLoaders,
);

/**
 * `testing/i18n.ts`'s `esIntl` carries only this package's own catalog, which
 * is right for a plain `defineMessages` id but not for a rule name — those
 * are `@codaco/protocol-validation`'s own descriptors now, so decoding one
 * needs its Spanish alongside this package's, the same `SPANISH` a host
 * mounts above.
 */
const esIntl: IntlShape = createAppIntl({ locale: 'es', messages: SPANISH });

const renderInSpanish = (children: ReactNode) =>
  render(
    <AppI18nProvider locale="es" locales={ecosystemLocales} messages={SPANISH}>
      {inProtocol(children)}
    </AppI18nProvider>,
  );

const inSpanish = () => (
  <CodebookSurface
    context={context}
    onCreateEntity={() => undefined}
    onEditEntity={() => undefined}
    onCreateVariable={() => undefined}
    onEditVariable={() => undefined}
  />
);

describe('the codebook read in Spanish', () => {
  it('names the surface, its sections and its empty states in Spanish', () => {
    renderInSpanish(inSpanish());

    // Literals rather than `esIntl.formatMessage(...)` of the same descriptor:
    // re-formatting what the component formats would pass whatever the catalog
    // said, including nothing.
    expect(
      screen.getByRole('heading', { name: 'Libro de códigos', level: 2 }),
    ).toBeVisible();
    expect(
      screen.getByText(
        'Revisa los tipos de entidad y los atributos que tiene cada uno.',
      ),
    ).toBeVisible();
    expect(
      screen.getByRole('heading', { name: 'Tipos de nodo', level: 2 }),
    ).toBeVisible();
    expect(
      screen.getByRole('heading', { name: 'Tipos de vínculo', level: 2 }),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Crear tipo de vínculo' }),
    ).toBeVisible();
  });

  it('assembles a whole card name rather than splicing a translated noun', () => {
    renderInSpanish(inSpanish());

    // The entity, its codebook name and the verb are one message per case, so
    // Spanish is free to order them its own way. These fail if any of the four
    // goes back to a template with a noun dropped into it.
    expect(
      screen.getByRole('article', { name: 'Tipo de nodo: Person' }),
    ).toBeVisible();
    expect(
      screen.getByRole('article', { name: 'Atributos de ego' }),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Edit Edge type: Knows' }),
    ).toBeVisible();
    expect(
      screen.getByRole('button', {
        name: 'Create attribute for Node type: Person',
      }),
    ).toBeVisible();
    expect(
      screen.getByRole('button', {
        name: 'Edit attribute Consent for Ego attributes',
      }),
    ).toBeVisible();
    expect(
      screen.getByRole('list', { name: 'Person attributes' }),
    ).toHaveTextContent('Age');
  });

  it('reads a validation refusal, and the rule it names, in Spanish', () => {
    // `ruleMapPrecheck` takes no formatter: the refusal it returns is encoded,
    // and the rule's own name travels inside it as a second encoded message.
    // Decoding in Spanish is what resolves both.
    expect(
      readMessage(
        ruleMapPrecheck({ minValue: null, maxValue: 2 }).issue ?? '',
        esIntl,
      ),
    ).toBe('Introduce un valor para «Valor mínimo» o desmarca la regla.');
  });
});

/**
 * The editors, swept for English rather than sampled for Spanish.
 *
 * The tests above name the sentences they expect, which is what makes them
 * readable — and also what makes them blind: a literal nobody thought to
 * assert on stays English forever, and the assertions still pass. Two rounds
 * of review found exactly that, in text children and in option arrays that the
 * `no-literal-string-in-jsx` rule and the attribute scan both walk past.
 *
 * So this reads the other way round. It renders the editors in Spanish and
 * fails on ANY English the catalog has a Spanish word for, whether or not
 * anyone anticipated it — including the `<option>` text of the colour and
 * shape lists, which is where the last sweep found `Node color 1` and
 * `Circle`.
 *
 * Both editors are driven into their failure state as well, because the alert
 * they raise is copy a reader only sees when something has already gone wrong
 * and is the least likely to be looked at in review.
 */
const PERSON_DOCUMENT: SectionDoc = nodeTypeFixture({
  name: 'Person',
  color: 'node-color-seq-1',
  icon: 'add-a-person',
  shape: { default: 'circle' },
  variables: {
    // One attribute of each shape-mapping kind, so the mapping below this type
    // is something the sweep can actually open.
    [ETHNICITY]: {
      name: 'Ethnicity',
      type: 'categorical',
      component: 'CheckboxGroup',
      options: [
        {
          id: testId('option/Ethnicity/asian'),
          label: { en: 'Asian' },
          value: 'asian',
        },
        {
          id: testId('option/Ethnicity/white'),
          label: { en: 'White' },
          value: 'white',
        },
      ],
    },
    [AGE]: {
      name: 'Age',
      type: 'number',
      component: 'Number',
    },
  },
});

/** A refusal that names no holder, so the editor reads the package's words. */
const refused = async (): Promise<CodebookWriteOutcome> => ({
  status: 'refused',
  message: codebookRefusalMessage({ kind: 'held' }),
  refusal: { kind: 'unexplained' },
});

/**
 * The rule editor with somebody holding its map, as every host does.
 *
 * The editor is controlled: it hands a new map to its host and renders what it
 * is handed back. A test that never writes the map back cannot reach the row's
 * own refusal, because the row states it about the value the map holds.
 */
function HeldRules({
  variables,
  seed,
}: Readonly<{
  variables: Readonly<Record<string, unknown>>;
  seed: ValidationMap;
}>) {
  const [rules, setRules] = useState<ValidationMap>(seed);
  return (
    <VariableValidationEditor
      entity="node"
      variableType="number"
      currentVariableId={AGE}
      allVariables={variables}
      value={rules}
      onChange={setRules}
    />
  );
}

describe('the codebook editors swept for English', () => {
  it('leaves no English in the entity editor, its choice lists or its failure alert', async () => {
    const user = userEvent.setup();
    renderInSpanish(
      <CodebookEntityEditor
        mode="create"
        sessionKey="es-entity"
        subject={{ entity: 'node', type: PERSON }}
        initialDraft={PERSON_DOCUMENT}
        existingEntityNames={[]}
        onSubmit={refused}
        onApplied={() => undefined}
        onCancel={() => undefined}
      />,
    );

    // Anchors: a sweep over an editor that failed to render passes vacuously,
    // so name one string per surface the sweep is supposed to be looking at.
    expect(
      screen.getByRole('heading', { name: 'Identidad del tipo' }),
    ).toBeVisible();
    expect(
      screen.getByRole('heading', { name: 'Apariencia de los nodos' }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeVisible();
    expect(
      screen.getByRole('radio', { name: 'Select shape Círculo' }),
    ).toBeInTheDocument();
    expectNoLocaleLeaks('the entity editor', protocolStrings(PERSON_DOCUMENT));

    // The shape mapping is behind a switch, so nothing above has read a word
    // of it. Both branches are opened, because each has copy of its own.
    await user.click(
      screen.getByRole('switch', { name: 'Asignar formas según un atributo' }),
    );
    await chooseAttribute(user, attributeField('Atributo'), 'Ethnicity');
    expect(screen.getByText('Forma para cada valor')).toBeVisible();
    expectNoLocaleLeaks(
      'the entity editor mapping one answer at a time',
      protocolStrings(PERSON_DOCUMENT),
    );

    await chooseAttribute(user, attributeField('Atributo'), 'Age');
    expect(screen.getByText('Umbrales')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Añadir umbral' }));
    expectNoLocaleLeaks(
      'the entity editor mapping by threshold',
      protocolStrings(PERSON_DOCUMENT),
    );

    await user.click(screen.getByRole('button', { name: 'Guardar entidad' }));

    expect(
      await screen.findByText('No se pudo guardar esta entidad'),
    ).toBeVisible();
    expectNoLocaleLeaks(
      'the entity editor after a refused save',
      protocolStrings(PERSON_DOCUMENT),
    );
  });

  /**
   * The refusals under the fields are held between submissions, so they are
   * the copy most likely to be left in the language the editor was opened in.
   *
   * The rest of the editor is formatted where it is rendered and follows a
   * change of language for free; a refusal that was formatted when the
   * researcher pressed save does not, and it stands until they submit again —
   * which is exactly the state this drives the editor into. The tree is
   * re-rendered rather than remounted, and `sessionKey` is unchanged, because
   * a remount would clear the errors and prove nothing.
   */
  it('re-reads the refusals it is holding when the language changes', async () => {
    const user = userEvent.setup();
    const editor = (
      <CodebookEntityEditor
        mode="create"
        sessionKey="locale-switch-entity"
        subject={{ entity: 'node', type: PERSON }}
        initialDraft={{}}
        existingEntityNames={[]}
        onSubmit={refused}
        onApplied={() => undefined}
      />
    );
    const { rerender } = render(
      <AppI18nProvider locale="en" locales={ecosystemLocales}>
        {inProtocol(editor)}
      </AppI18nProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Save entity' }));
    expect(await screen.findByText('Enter a type name.')).toBeVisible();
    expect(screen.getByText('Choose a color.')).toBeVisible();

    rerender(
      <AppI18nProvider
        locale="es"
        locales={ecosystemLocales}
        messages={SPANISH}
      >
        {inProtocol(editor)}
      </AppI18nProvider>,
    );

    expect(
      await screen.findByText('Introduce un nombre para el tipo.'),
    ).toBeVisible();
    expect(screen.getByText('Elige un color.')).toBeVisible();
    expect(screen.queryByText('Enter a type name.')).not.toBeInTheDocument();
    expect(screen.queryByText('Choose a color.')).not.toBeInTheDocument();
  });

  it('leaves no English in the attribute editor, its option rows or its failure alert', async () => {
    const user = userEvent.setup();
    const draft = {
      name: 'preferencia',
      type: 'categorical',
      options: [
        {
          id: testId('option/preferencia/mucho'),
          label: { en: 'Mucho' },
          value: 'mucho',
        },
        {
          id: testId('option/preferencia/poco'),
          label: { en: 'Poco' },
          value: 'poco',
        },
      ],
    };
    renderInSpanish(
      <VariableEditor
        openId="es-variable"
        mode="create"
        subject={{ entity: 'node', type: PERSON }}
        authoritativeDocument={PERSON_DOCUMENT}
        variableId={NEW_VARIABLE_ID}
        initialDraft={draft}
        protocolContext={context}
        onSubmitDocument={refused}
        onComplete={() => undefined}
      />,
    );

    expect(
      screen.getByRole('button', { name: 'Crear nueva opción' }),
    ).toBeVisible();
    expectNoLocaleLeaks(
      'the attribute editor',
      protocolStrings(PERSON_DOCUMENT, draft),
    );

    await user.click(screen.getByRole('button', { name: 'Crear atributo' }));

    // A section id is an internal address and is never shown, so a blocked
    // save is reported by who is holding it — here, by nobody the host named.
    expect(
      await screen.findByText(
        'Se está editando ahora mismo una sección necesaria para este cambio.',
      ),
    ).toBeVisible();
    expectNoLocaleLeaks(
      'the attribute editor after a refused save',
      protocolStrings(PERSON_DOCUMENT, draft),
    );
  });

  /**
   * The other surfaces the attribute editor renders, one per answer
   * `optionsShapeFor` and `parameterShapeFor` can give.
   *
   * The sweep above seeds a `categorical` draft, so it opens the editor on the
   * option rows and on nothing else — and a sweep is only a backstop for the
   * surfaces it actually mounts. Four hard-coded English sentences shipped on
   * the yes/no and settings fieldsets underneath it for exactly that reason:
   * no test in this package had ever put them on screen.
   *
   * Each row is also driven into its refusal, because the sentence a
   * researcher reads when their bound or their label is wrong is the copy
   * least likely to be looked at in review — and, for the two date controls,
   * the place the protocol schema's own English used to arrive.
   */
  it.each([
    {
      surface: 'the two answers a boolean offers',
      draft: {
        name: 'consentimiento',
        type: 'boolean',
        component: 'Boolean',
        options: [
          { label: { en: 'Sí, acepto' }, value: true },
          { value: false },
        ],
      },
      anchor: 'Valores booleanos',
      refusal:
        'Escribe lo que dice esta respuesta, o borra ambas para ofrecer Sí y No.',
    },
    {
      surface: 'the bounds a date picker accepts',
      draft: {
        name: 'fecha',
        type: 'datetime',
        component: 'DatePicker',
        parameters: { type: 'full', min: '2020-01-01', max: '2019-01-01' },
      },
      anchor: 'Ajustes del control',
      refusal:
        'La fecha más tardía no puede ser anterior a la fecha más temprana.',
    },
    {
      surface: 'the window a relative date picker offers',
      draft: {
        name: 'contacto',
        type: 'datetime',
        component: 'RelativeDatePicker',
        parameters: { anchor: '2020-01-01' },
      },
      anchor: 'Fecha de referencia',
      // Nothing is wrong with this window, so the refusal is the host's.
      refusal:
        'Se está editando ahora mismo una sección necesaria para este cambio.',
    },
    {
      surface: 'the words at each end of a scale',
      // Written with spaces rather than left empty: a label of nothing but
      // spaces is one a participant cannot read, and the editor has to refuse
      // it however it arrived.
      draft: {
        name: 'cercanía',
        type: 'scalar',
        parameters: {
          minLabel: { en: '   ' },
          maxLabel: { en: 'Muy cerca' },
        },
      },
      anchor: 'Ajustes del control',
      refusal: 'Escribe qué significa el extremo bajo de la escala.',
    },
  ])(
    'leaves no English on $surface, or in the refusal it raises',
    async ({ draft, anchor, refusal }) => {
      const user = userEvent.setup();
      renderInSpanish(
        <VariableEditor
          openId={`es-${draft.name}`}
          mode="create"
          subject={{ entity: 'node', type: PERSON }}
          authoritativeDocument={PERSON_DOCUMENT}
          variableId={NEW_VARIABLE_ID}
          initialDraft={draft}
          protocolContext={context}
          onSubmitDocument={refused}
          onComplete={() => undefined}
        />,
      );

      // An anchor per surface: a sweep over a fieldset that never rendered
      // passes vacuously.
      expect(screen.getByText(anchor)).toBeVisible();
      expectNoLocaleLeaks(
        `the attribute editor showing ${draft.name}`,
        protocolStrings(PERSON_DOCUMENT, draft),
      );

      await user.click(screen.getByRole('button', { name: 'Crear atributo' }));

      expect(await screen.findByText(refusal)).toBeVisible();
      expectNoLocaleLeaks(
        `the attribute editor refusing ${draft.name}`,
        protocolStrings(PERSON_DOCUMENT, draft),
      );
    },
  );

  /**
   * The refusals the two new surfaces raise are held between submissions, so
   * they are held to the rule the type-conflict refusal below already obeys:
   * encoded where they are produced, decoded where they are rendered, and
   * therefore following a change of language while they wait.
   *
   * A producer that formatted with the reader's own formatter would pass every
   * Spanish assertion above and still fail here, which is the point: the
   * defect is not the language it was raised in but that it is frozen in it.
   */
  it.each([
    {
      surface: 'an unnamed boolean answer',
      draft: {
        name: 'consent',
        type: 'boolean',
        component: 'Boolean',
        options: [{ label: { en: 'I agree' }, value: true }, { value: false }],
      },
      english:
        'Write what this answer says, or clear both to offer Yes and No.',
      spanish:
        'Escribe lo que dice esta respuesta, o borra ambas para ofrecer Sí y No.',
    },
    {
      surface: 'a scale with no end labels',
      draft: {
        name: 'closeness',
        type: 'scalar',
        parameters: {
          minLabel: { en: '   ' },
          maxLabel: { en: 'Very close' },
        },
      },
      english: 'Write what the low end of the scale means.',
      spanish: 'Escribe qué significa el extremo bajo de la escala.',
    },
    {
      surface: 'a date range that ends before it starts',
      draft: {
        name: 'met',
        type: 'datetime',
        component: 'DatePicker',
        parameters: { type: 'full', min: '2020-01-01', max: '2019-01-01' },
      },
      english: 'The latest date cannot be earlier than the earliest date.',
      spanish:
        'La fecha más tardía no puede ser anterior a la fecha más temprana.',
    },
  ])(
    're-reads the refusal it holds about $surface when the language changes',
    async ({ draft, english, spanish }) => {
      const user = userEvent.setup();
      const editor = (
        <VariableEditor
          openId={`held-${draft.name}`}
          mode="create"
          subject={{ entity: 'node', type: PERSON }}
          authoritativeDocument={PERSON_DOCUMENT}
          variableId={NEW_VARIABLE_ID}
          initialDraft={draft}
          protocolContext={context}
          onSubmitDocument={refused}
          onComplete={() => undefined}
        />
      );
      const { rerender } = render(
        <AppI18nProvider locale="en" locales={ecosystemLocales}>
          {inProtocol(editor)}
        </AppI18nProvider>,
      );

      await user.click(
        screen.getByRole('button', { name: 'Create attribute' }),
      );
      expect(await screen.findByText(english)).toBeVisible();

      rerender(
        <AppI18nProvider
          locale="es"
          locales={ecosystemLocales}
          messages={SPANISH}
        >
          {inProtocol(editor)}
        </AppI18nProvider>,
      );

      expect(await screen.findByText(spanish)).toBeVisible();
      expect(screen.queryByText(english)).not.toBeInTheDocument();
    },
  );

  /**
   * The attribute editor holds its refusals the same way and for as long, so
   * it is held to the same thing.
   *
   * This one is raised without a save ever leaving the editor — a collaborator
   * changed the attribute's type underneath the draft — so it is not attached
   * to a result that could be asked again in another language. It stands in
   * the editor's own state until the researcher submits.
   */
  it('re-reads the attribute editor’s held refusal when the language changes', async () => {
    const user = userEvent.setup();
    const localVariable = {
      name: 'comment',
      type: 'text',
      component: 'Text',
    };
    const remoteVariable = {
      name: 'comment',
      type: 'number',
      component: 'NumberInput',
    };
    const editorFor = (variable: Record<string, unknown>) => (
      <VariableEditor
        openId="locale-switch-variable"
        mode="update"
        layouts={undefined}
        subject={{ entity: 'node', type: PERSON }}
        authoritativeDocument={{
          ...PERSON_DOCUMENT,
          variables: { [COMMENT]: variable },
        }}
        variableId={COMMENT}
        initialDraft={localVariable}
        onSubmitDocument={refused}
        onComplete={() => undefined}
      />
    );
    const { rerender } = render(
      <AppI18nProvider locale="en" locales={ecosystemLocales}>
        {inProtocol(editorFor(localVariable))}
      </AppI18nProvider>,
    );

    const name = screen.getByRole('textbox', { name: /attribute name/i });
    await user.clear(name);
    await user.type(name, 'localComment');
    rerender(
      <AppI18nProvider locale="en" locales={ecosystemLocales}>
        {inProtocol(editorFor(remoteVariable))}
      </AppI18nProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));
    expect(
      await screen.findByText(
        'The attribute type changed elsewhere. Close and reopen this editor before saving.',
      ),
    ).toBeVisible();

    rerender(
      <AppI18nProvider
        locale="es"
        locales={ecosystemLocales}
        messages={SPANISH}
      >
        {inProtocol(editorFor(remoteVariable))}
      </AppI18nProvider>,
    );

    expect(
      await screen.findByText(
        'El tipo de atributo ha cambiado en otro sitio. Cierra y vuelve a abrir este editor antes de guardar.',
      ),
    ).toBeVisible();
  });

  it('leaves no English in the validation rule list', async () => {
    const user = userEvent.setup();
    const variables: Readonly<Record<string, unknown>> = {
      [AGE]: {
        name: 'Age',
        type: 'number',
        component: 'Number',
        validation: { minValue: 0 },
      },
      [HEIGHT]: {
        name: 'Height',
        type: 'number',
        component: 'Number',
      },
    };
    const document: SectionDoc = { ...PERSON_DOCUMENT, variables };
    renderInSpanish(<HeldRules variables={variables} seed={{ minValue: 0 }} />);

    const minimum = screen.getByRole('spinbutton', { name: 'Valor mínimo' });
    expect(minimum).toBeVisible();
    expectNoLocaleLeaks('the validation rule list', protocolStrings(document));

    // Leaving a rule's box empty is what makes the row state its own refusal,
    // which is the one sentence this editor writes for itself.
    await user.clear(minimum);
    await user.tab();

    expect(
      await screen.findByText(
        'Introduce un valor para «Valor mínimo» o desmarca la regla.',
      ),
    ).toBeVisible();
    expectNoLocaleLeaks(
      'the validation rule list stating a refusal',
      protocolStrings(document),
    );
  });
});
