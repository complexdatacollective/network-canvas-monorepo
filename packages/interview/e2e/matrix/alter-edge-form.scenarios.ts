import { type Page } from '@playwright/test';

import { SyntheticInterview } from '@codaco/protocol-utilities';
import { createProtocolObjectId } from '@codaco/protocol-validation';
import { entityPrimaryKeyProperty } from '@codaco/shared-consts';

import { expect } from '../fixtures/matrix-test.js';
import { SlidesFormFixture } from '../fixtures/slides-form-fixture.js';
import { e2eVariableId } from '../helpers/codebook-ids.js';
import type { InterfaceScenarios } from './types.js';

// The ids of the variables these scenarios name.
const CAP = e2eVariableId('cap');
const CAP_EQ = e2eVariableId('cap-eq');
const CEILING = e2eVariableId('ceiling');
const CHANNELS = e2eVariableId('channels');
const CLOSENESS = e2eVariableId('closeness');
const CODE_NAME = e2eVariableId('code-name');
const CONTACT_COUNT = e2eVariableId('contact-count');
const CONTEXTS = e2eVariableId('contexts');
const END = e2eVariableId('end');
const EXCLUDED = e2eVariableId('excluded');
const FIELD_A = e2eVariableId('field-a');
const FIELD_B = e2eVariableId('field-b');
const FIELD_C = e2eVariableId('field-c');
const FLOOR = e2eVariableId('floor');
const FREQUENCY = e2eVariableId('frequency');
const HAVE_MET = e2eVariableId('have-met');
const IMPORTANCE = e2eVariableId('importance');
const LAST_CONTACT = e2eVariableId('last-contact');
const MET_AT = e2eVariableId('met-at');
const MET_MONTH = e2eVariableId('met-month');
const SEE_REGULARLY = e2eVariableId('see-regularly');
const START = e2eVariableId('start');
const STORY = e2eVariableId('story');
const TRUST = e2eVariableId('trust');
const YEARS_KNOWN = e2eVariableId('years-known');
const noteId = (index: number) => e2eVariableId(`note-${index}`);

// AlterEdgeForm's EdgeHeader renders TWO endpoint node buttons inside the
// sticky slide header (AlterEdgeForm.tsx:39-57), so the single-header helpers
// on SlidesFormFixture (getCurrentItemLabel/previousSlide) throw a strict-mode
// violation here. These scenarios read the endpoints via nth(0)/nth(1) directly
// and drive advancement/backwards navigation with the label-aware helpers below.
const HEADER_SELECTOR =
  '[data-stage-section="form"] [data-slide-header] button[aria-label]';

/** Current edge slide's "from" endpoint label (header button nth 0). */
function edgeFromLabel(page: Page): Promise<string | null> {
  return page.locator(HEADER_SELECTOR).nth(0).getAttribute('aria-label');
}

/**
 * Advance one edge slide. Reads the current "from" endpoint and passes it to
 * nextSlide() so the fixture waits for a genuine slide change (distinct "from"
 * endpoints per slide) — or, on the final slide, for the URL step change when
 * the stage is left.
 */
async function advanceEdgeSlide(
  page: Page,
  slides: SlidesFormFixture,
): Promise<void> {
  const from = await edgeFromLabel(page);
  await slides.nextSlide(from);
}

/** Assert (retrying) that the active edge slide connects `from` → `to`. */
async function expectEdgeSlide(
  page: Page,
  from: string,
  to: string,
): Promise<void> {
  await expect(page.locator(HEADER_SELECTOR).nth(0)).toHaveAttribute(
    'aria-label',
    from,
  );
  await expect(page.locator(HEADER_SELECTOR).nth(1)).toHaveAttribute(
    'aria-label',
    to,
  );
}

/**
 * Click the previous-button and wait for either the stage to be left (from
 * slide 0, the URL step changes) or a valid dirty slide to auto-submit and
 * step back (the "from" endpoint label changes). Unlike the fixture's
 * previousSlide(), this never calls getCurrentItemLabel(), which throws on
 * AlterEdgeForm's two-button header. Pass the current "from" endpoint (or
 * null when leaving the stage).
 */
async function goBackEdgeSlide(
  page: Page,
  fromLabelBefore: string | null,
): Promise<void> {
  const beforeUrl = page.url();
  await page.getByTestId('previous-button').click();
  await page.waitForFunction(
    ({ urlBefore, prev, selector }) => {
      if (window.location.href !== urlBefore) return true;
      if (prev == null) return false;
      const header = document.querySelector(selector);
      return header?.getAttribute('aria-label') !== prev;
    },
    { urlBefore: beforeUrl, prev: fromLabelBefore, selector: HEADER_SELECTOR },
    { timeout: 10_000 },
  );
}

export const alterEdgeFormScenarios: InterfaceScenarios = {
  interfaceType: 'AlterEdgeForm',
  scenarios: [
    {
      id: 'opens-on-first-edge',
      covers: ['id', 'type', 'label', 'interviewScript'],
      smoke: true,
      visual: true,
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const nt = synth.addNodeType({ name: 'Person' });
        const personName = nt.addVariable({ name: 'name', type: 'text' });
        const et = synth.addEdgeType({ name: 'Friendship' });
        et.addVariable({
          id: STORY,
          name: 'story',
          type: 'text',
          component: 'TextArea',
        });
        const stage = synth.addStage('AlterEdgeForm', {
          subject: { entity: 'edge', type: et.id },
          label: 'Internal: edge form',
          interviewScript: 'Ask about each tie.',
        });
        stage.addFormField({
          component: 'TextArea',
          variable: STORY,
          prompt: 'Describe this relationship.',
        });
        synth.addManualNode(stage.id, nt.id, 'n0', { [personName.id]: 'Alex' });
        synth.addManualNode(stage.id, nt.id, 'n1', { [personName.id]: 'Sam' });
        synth.addManualNode(stage.id, nt.id, 'n2', { [personName.id]: 'Jo' });
        synth.addManualEdge(et.id, 'e0', 'n0', 'n1', {});
        synth.addManualEdge(et.id, 'e1', 'n1', 'n2', {});
        synth.addInformationStage({
          title: 'Complete',
          text: 'End of section.',
        });
        return synth;
      },
      run: async ({ page, interview, stage }) => {
        // The stage opens directly on the first relationship's questions.
        await interview.waitForForm();
        await expectEdgeSlide(page, 'Alex', 'Sam');
        await expect(stage.form.field(STORY).locator('textarea')).toBeVisible();
        // label and interviewScript are author-facing only: never rendered.
        await expect(page.getByText('Internal: edge form')).toHaveCount(0);
        await expect(page.getByText('Ask about each tie.')).toHaveCount(0);
      },
    },

    {
      id: 'subject-edge-type-scoping',
      covers: ['subject', 'variable.component=Text'],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const nt = synth.addNodeType({ name: 'Person' });
        const personName = nt.addVariable({ name: 'name', type: 'text' });
        const et = synth.addEdgeType({ name: 'Friendship' });
        const et2 = synth.addEdgeType({ name: 'Coworker' });
        et.addVariable({
          id: MET_AT,
          name: 'metAt',
          type: 'text',
          component: 'Text',
        });
        const stage = synth.addStage('AlterEdgeForm', {
          subject: { entity: 'edge', type: et.id },
        });
        stage.addFormField({
          component: 'Text',
          variable: MET_AT,
          prompt: 'Where did you meet?',
        });
        synth.addManualNode(stage.id, nt.id, 'n0', { [personName.id]: 'Alex' });
        synth.addManualNode(stage.id, nt.id, 'n1', { [personName.id]: 'Sam' });
        synth.addManualNode(stage.id, nt.id, 'n2', { [personName.id]: 'Jo' });
        synth.addManualEdge(et.id, 'f1', 'n0', 'n1', {});
        synth.addManualEdge(et.id, 'f2', 'n1', 'n2', {});
        // A Coworker edge proves subject scoping: it never appears as a slide.
        synth.addManualEdge(et2.id, 'c1', 'n0', 'n2', {});
        synth.addInformationStage({
          title: 'Complete',
          text: 'End of section.',
        });
        return synth;
      },
      run: async ({ page, interview, stage, protocol }) => {
        const slides = new SlidesFormFixture(page);
        await interview.waitForForm();

        await expectEdgeSlide(page, 'Alex', 'Sam');
        await stage.form.fillText(MET_AT, 'Work');
        await advanceEdgeSlide(page, slides);

        await expectEdgeSlide(page, 'Sam', 'Jo');
        await stage.form.fillText(MET_AT, 'School');
        await advanceEdgeSlide(page, slides);

        await expect(
          page.getByRole('heading', { name: 'Complete' }),
        ).toBeVisible();

        const network = await protocol.getNetworkState(interview.interviewId);
        const edges = network?.edges ?? [];
        const byUid = (uid: string) =>
          edges.find((e) => e[entityPrimaryKeyProperty] === uid);
        expect(byUid('f1')?.attributes[MET_AT]).toBe('Work');
        expect(byUid('f2')?.attributes[MET_AT]).toBe('School');
        // The out-of-subject Coworker edge is never touched.
        expect(byUid('c1')?.attributes).not.toHaveProperty(MET_AT);
      },
    },

    {
      // `filter` itself is claimed via shared-claims.ts (Task 26); this scenario
      // exercises the node-rule → trimEdges behaviour for completeness.
      id: 'filter-excludes-node',
      covers: [],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const nt = synth.addNodeType({ name: 'Person' });
        const personName = nt.addVariable({ name: 'name', type: 'text' });
        nt.addVariable({ id: EXCLUDED, name: 'excluded', type: 'boolean' });
        const et = synth.addEdgeType({ name: 'Friendship' });
        et.addVariable({
          id: MET_AT,
          name: 'metAt',
          type: 'text',
          component: 'Text',
        });
        const stage = synth.addStage('AlterEdgeForm', {
          subject: { entity: 'edge', type: et.id },
          // Keep only non-excluded nodes; trimEdges then drops any edge whose
          // endpoint was filtered out (network-query filter.ts trimEdges).
          filter: {
            rules: [
              {
                type: 'node',
                id: createProtocolObjectId(),
                options: {
                  type: nt.id,
                  attribute: EXCLUDED,
                  operator: 'EXACTLY',
                  value: false,
                },
              },
            ],
          },
        });
        stage.addFormField({
          component: 'Text',
          variable: MET_AT,
          prompt: 'Where did you meet?',
        });
        synth.addManualNode(stage.id, nt.id, 'a', {
          [personName.id]: 'Avery',
          [EXCLUDED]: false,
        });
        synth.addManualNode(stage.id, nt.id, 'b', {
          [personName.id]: 'Blair',
          [EXCLUDED]: false,
        });
        synth.addManualNode(stage.id, nt.id, 'c', {
          [personName.id]: 'Cameron',
          [EXCLUDED]: true,
        });
        synth.addManualEdge(et.id, 'ab', 'a', 'b', {});
        synth.addManualEdge(et.id, 'bc', 'b', 'c', {});
        synth.addInformationStage({
          title: 'Complete',
          text: 'End of section.',
        });
        return synth;
      },
      run: async ({ page, interview, stage, protocol }) => {
        const slides = new SlidesFormFixture(page);
        await interview.waitForForm();

        // Only the A–B edge survives the filter: C (excluded) and its edge B–C
        // are trimmed from the view, so Cameron never appears.
        await expectEdgeSlide(page, 'Avery', 'Blair');
        await expect(
          page.locator('[data-stage-section="form"]').getByText('Cameron'),
        ).toHaveCount(0);

        await stage.form.fillText(MET_AT, 'Work');
        await advanceEdgeSlide(page, slides);

        await expect(
          page.getByRole('heading', { name: 'Complete' }),
        ).toBeVisible();

        // Stored network is unfiltered: both edges persist, B–C untouched.
        const network = await protocol.getNetworkState(interview.interviewId);
        const edges = network?.edges ?? [];
        const ab = edges.find((e) => e[entityPrimaryKeyProperty] === 'ab');
        const bc = edges.find((e) => e[entityPrimaryKeyProperty] === 'bc');
        expect(ab?.attributes[MET_AT]).toBe('Work');
        // SyntheticInterview materialises every declared variable on manual
        // entities with its type-neutral value. The filtered edge remains
        // untouched; only the visible A-B edge receives the submitted answer.
        expect(bc?.attributes[MET_AT]).toBe('');
        expect(edges).toHaveLength(2);
      },
    },

    {
      id: 'zero-edges-auto-skip',
      covers: ['zero-edges auto-skip'],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const nt = synth.addNodeType({ name: 'Person' });
        const personName = nt.addVariable({ name: 'name', type: 'text' });
        const et = synth.addEdgeType({ name: 'Friendship' });
        et.addVariable({
          id: MET_AT,
          name: 'metAt',
          type: 'text',
          component: 'Text',
        });
        synth.addInformationStage({ title: 'Previous stage' });
        const stage = synth.addStage('AlterEdgeForm', {
          subject: { entity: 'edge', type: et.id },
        });
        stage.addFormField({
          component: 'Text',
          variable: MET_AT,
          prompt: 'Where did you meet?',
        });
        // Three nodes but zero edges of the subject type.
        synth.addManualNode(stage.id, nt.id, 'a', { [personName.id]: 'Avery' });
        synth.addManualNode(stage.id, nt.id, 'b', { [personName.id]: 'Blair' });
        synth.addManualNode(stage.id, nt.id, 'c', {
          [personName.id]: 'Cameron',
        });
        synth.addInformationStage({
          title: 'Complete',
          text: 'End of section.',
        });
        return synth;
      },
      run: async ({ page, interview, protocol }) => {
        // No edges of the subject type: navigation passes the form stage
        // (step 1) in both directions, so its form section never paints.
        await interview.next();
        await expect(page).toHaveURL(/step=2/);
        await expect(
          page.getByRole('heading', { name: 'Complete' }),
        ).toBeVisible();
        await expect(page.locator('[data-stage-section="form"]')).toHaveCount(
          0,
        );

        await page.getByTestId('previous-button').click();
        await expect(page).toHaveURL(/step=0/);
        await expect(
          page.getByRole('heading', { name: 'Previous stage' }),
        ).toBeVisible();
        await expect(page.locator('[data-stage-section="form"]')).toHaveCount(
          0,
        );

        const network = await protocol.getNetworkState(interview.interviewId);
        expect(network?.nodes ?? []).toHaveLength(3);
        expect(network?.edges ?? []).toHaveLength(0);
      },
    },

    {
      id: 'text-and-textarea-fields',
      covers: [
        'variable.component=Text',
        'variable.component=TextArea',
        'form',
        'form.fields[].variable',
        'form.fields[].prompt',
        'form.fields[].id', // dead: Architect reorder key, ignored at runtime
      ],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const nt = synth.addNodeType({ name: 'Person' });
        const personName = nt.addVariable({ name: 'name', type: 'text' });
        const et = synth.addEdgeType({ name: 'Friendship' });
        et.addVariable({
          id: MET_AT,
          name: 'metAt',
          type: 'text',
          component: 'Text',
        });
        et.addVariable({
          id: STORY,
          name: 'story',
          type: 'text',
          component: 'TextArea',
        });
        const stage = synth.addStage('AlterEdgeForm', {
          subject: { entity: 'edge', type: et.id },
        });
        stage.addFormField({
          component: 'Text',
          variable: MET_AT,
          prompt: 'Where did you meet?',
        });
        stage.addFormField({
          component: 'TextArea',
          variable: STORY,
          prompt: 'Tell the story.',
        });
        synth.addManualNode(stage.id, nt.id, 'a', { [personName.id]: 'Alex' });
        synth.addManualNode(stage.id, nt.id, 'b', { [personName.id]: 'Sam' });
        synth.addManualEdge(et.id, 'e1', 'a', 'b', {});
        synth.addInformationStage({
          title: 'Complete',
          text: 'End of section.',
        });
        return synth;
      },
      run: async ({ page, interview, stage, protocol }) => {
        const slides = new SlidesFormFixture(page);
        await interview.waitForForm();

        await stage.form.fillText(MET_AT, 'Work');
        await stage.form.fillText(STORY, 'A long story about how we met.');
        await advanceEdgeSlide(page, slides);

        await expect(
          page.getByRole('heading', { name: 'Complete' }),
        ).toBeVisible();

        const network = await protocol.getNetworkState(interview.interviewId);
        const edge = (network?.edges ?? [])[0];
        expect(edge?.attributes[MET_AT]).toBe('Work');
        expect(edge?.attributes[STORY]).toBe('A long story about how we met.');
      },
    },

    {
      id: 'number-coercion',
      covers: ['variable.component=Number'],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const nt = synth.addNodeType({ name: 'Person' });
        const personName = nt.addVariable({ name: 'name', type: 'text' });
        const et = synth.addEdgeType({ name: 'Friendship' });
        et.addVariable({
          id: YEARS_KNOWN,
          name: 'yearsKnown',
          type: 'number',
          component: 'Number',
        });
        const stage = synth.addStage('AlterEdgeForm', {
          subject: { entity: 'edge', type: et.id },
        });
        stage.addFormField({
          component: 'Number',
          variable: YEARS_KNOWN,
          prompt: 'How many years have you known each other?',
        });
        synth.addManualNode(stage.id, nt.id, 'a', { [personName.id]: 'Alex' });
        synth.addManualNode(stage.id, nt.id, 'b', { [personName.id]: 'Sam' });
        synth.addManualEdge(et.id, 'e1', 'a', 'b', {});
        synth.addInformationStage({
          title: 'Complete',
          text: 'End of section.',
        });
        return synth;
      },
      run: async ({ page, interview, stage, protocol }) => {
        const slides = new SlidesFormFixture(page);
        await interview.waitForForm();

        await stage.form.fillNumber(YEARS_KNOWN, '42');
        await advanceEdgeSlide(page, slides);

        await expect(
          page.getByRole('heading', { name: 'Complete' }),
        ).toBeVisible();

        const network = await protocol.getNetworkState(interview.interviewId);
        const edge = (network?.edges ?? [])[0];
        // coerceFormValues turned the raw string into a number.
        expect(edge?.attributes[YEARS_KNOWN]).toBe(42);
        expect(typeof edge?.attributes[YEARS_KNOWN]).toBe('number');
      },
    },

    {
      id: 'boolean-toggle-radio-likert',
      covers: [
        'variable.component=Boolean',
        'variable.options(boolean)+negative',
        'variable.component=Toggle',
        'variable.component=RadioGroup',
        'variable.component=LikertScale',
      ],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const nt = synth.addNodeType({ name: 'Person' });
        const personName = nt.addVariable({ name: 'name', type: 'text' });
        const et = synth.addEdgeType({ name: 'Friendship' });
        et.addVariable({
          id: HAVE_MET,
          name: 'haveMet',
          type: 'boolean',
          component: 'Boolean',
          options: [
            { label: 'Yes, we have', value: true },
            { label: 'No, never', value: false, negative: true },
          ],
        });
        et.addVariable({
          id: SEE_REGULARLY,
          name: 'seeRegularly',
          type: 'boolean',
          component: 'Toggle',
        });
        et.addVariable({
          id: CLOSENESS,
          name: 'closeness',
          type: 'ordinal',
          component: 'RadioGroup',
          options: [
            { label: 'Very close', value: 3 },
            { label: 'Close', value: 2 },
            { label: 'Distant', value: 1 },
          ],
        });
        et.addVariable({
          id: TRUST,
          name: 'trust',
          type: 'ordinal',
          component: 'LikertScale',
          options: [
            { label: 'One', value: 1 },
            { label: 'Two', value: 2 },
            { label: 'Three', value: 3 },
            { label: 'Four', value: 4 },
            { label: 'Five', value: 5 },
          ],
        });
        const stage = synth.addStage('AlterEdgeForm', {
          subject: { entity: 'edge', type: et.id },
        });
        stage.addFormField({
          component: 'Boolean',
          variable: HAVE_MET,
          prompt: 'Have you ever worked together?',
        });
        stage.addFormField({
          component: 'Toggle',
          variable: SEE_REGULARLY,
          prompt: 'Do you see each other regularly?',
        });
        stage.addFormField({
          component: 'RadioGroup',
          variable: CLOSENESS,
          prompt: 'How close is this relationship?',
        });
        stage.addFormField({
          component: 'LikertScale',
          variable: TRUST,
          prompt: 'How much do you trust this person?',
        });
        synth.addManualNode(stage.id, nt.id, 'a', { [personName.id]: 'Alex' });
        synth.addManualNode(stage.id, nt.id, 'b', { [personName.id]: 'Sam' });
        synth.addManualEdge(et.id, 'e1', 'a', 'b', {});
        synth.addInformationStage({
          title: 'Complete',
          text: 'End of section.',
        });
        return synth;
      },
      run: async ({ page, interview, stage, protocol }) => {
        const slides = new SlidesFormFixture(page);
        await interview.waitForForm();

        // Both custom Boolean labels render; the Toggle is a role=switch.
        await expect(page.getByText('Yes, we have')).toBeVisible();
        await expect(page.getByText('No, never')).toBeVisible();
        const toggle = stage.form.field(SEE_REGULARLY).getByRole('switch');
        await expect(toggle).toBeVisible();

        await stage.form
          .field(HAVE_MET)
          .getByRole('radio', { name: 'No, never' })
          .click();
        await toggle.click();
        await stage.form.selectRadio(CLOSENESS, 'Close');
        await stage.form.selectLikert(TRUST, 'Three');
        await advanceEdgeSlide(page, slides);

        await expect(
          page.getByRole('heading', { name: 'Complete' }),
        ).toBeVisible();

        const network = await protocol.getNetworkState(interview.interviewId);
        const edge = (network?.edges ?? [])[0];
        expect(edge?.attributes[HAVE_MET]).toBe(false);
        expect(edge?.attributes[SEE_REGULARLY]).toBe(true);
        // Ordinal values persist as scalars, not arrays.
        expect(edge?.attributes[CLOSENESS]).toBe(2);
        expect(edge?.attributes[TRUST]).toBe(3);
      },
    },

    {
      id: 'checkbox-and-togglebutton-arrays',
      covers: [
        'variable.component=CheckboxGroup',
        'variable.component=ToggleButtonGroup',
        'variable.options(ordinal/categorical)',
      ],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const nt = synth.addNodeType({ name: 'Person' });
        const personName = nt.addVariable({ name: 'name', type: 'text' });
        const et = synth.addEdgeType({ name: 'Friendship' });
        et.addVariable({
          id: CONTEXTS,
          name: 'contexts',
          type: 'categorical',
          component: 'CheckboxGroup',
          options: [
            { label: 'Work', value: 'work' },
            { label: 'Social', value: 'social' },
            { label: 'Family', value: 'family' },
          ],
        });
        et.addVariable({
          id: CHANNELS,
          name: 'channels',
          type: 'categorical',
          component: 'ToggleButtonGroup',
          options: [
            { label: 'Call', value: 'call' },
            { label: 'Text', value: 'text' },
            { label: 'In person', value: 'in-person' },
          ],
        });
        const stage = synth.addStage('AlterEdgeForm', {
          subject: { entity: 'edge', type: et.id },
        });
        stage.addFormField({
          component: 'CheckboxGroup',
          variable: CONTEXTS,
          prompt: 'In what contexts do you interact?',
        });
        stage.addFormField({
          component: 'ToggleButtonGroup',
          variable: CHANNELS,
          prompt: 'How do you keep in touch?',
        });
        synth.addManualNode(stage.id, nt.id, 'a', { [personName.id]: 'Alex' });
        synth.addManualNode(stage.id, nt.id, 'b', { [personName.id]: 'Sam' });
        synth.addManualEdge(et.id, 'e1', 'a', 'b', {});
        synth.addInformationStage({
          title: 'Complete',
          text: 'End of section.',
        });
        return synth;
      },
      run: async ({ page, interview, stage, protocol }) => {
        const slides = new SlidesFormFixture(page);
        await interview.waitForForm();

        // ToggleButtonGroup options render as role=checkbox toggle buttons.
        await expect(
          stage.form
            .field(CHANNELS)
            .getByRole('checkbox', { name: 'Call', exact: true }),
        ).toBeVisible();

        await stage.form.selectCheckbox(CONTEXTS, 'Work');
        await stage.form.selectCheckbox(CONTEXTS, 'Family');
        await stage.form.selectToggleButton(CHANNELS, 'Call');
        await stage.form.selectToggleButton(CHANNELS, 'Text');
        await advanceEdgeSlide(page, slides);

        await expect(
          page.getByRole('heading', { name: 'Complete' }),
        ).toBeVisible();

        const network = await protocol.getNetworkState(interview.interviewId);
        const edge = (network?.edges ?? [])[0];
        expect(edge?.attributes[CONTEXTS]).toEqual(['work', 'family']);
        expect(edge?.attributes[CHANNELS]).toEqual(['call', 'text']);
      },
    },

    {
      id: 'columns-auto-layout',
      covers: ['useColumns auto-layout (>6 options)'],
      visual: true,
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const nt = synth.addNodeType({ name: 'Person' });
        const personName = nt.addVariable({ name: 'name', type: 'text' });
        const et = synth.addEdgeType({ name: 'Friendship' });
        et.addVariable({
          id: FREQUENCY,
          name: 'frequency',
          type: 'ordinal',
          component: 'RadioGroup',
          options: [
            { label: 'Never', value: 1 },
            { label: 'Yearly', value: 2 },
            { label: 'Monthly', value: 3 },
            { label: 'Weekly', value: 4 },
            { label: 'Several times a week', value: 5 },
            { label: 'Daily', value: 6 },
            { label: 'Several times a day', value: 7 },
            { label: 'Constantly', value: 8 },
          ],
        });
        const stage = synth.addStage('AlterEdgeForm', {
          subject: { entity: 'edge', type: et.id },
        });
        stage.addFormField({
          component: 'RadioGroup',
          variable: FREQUENCY,
          prompt: 'How often do you interact?',
        });
        synth.addManualNode(stage.id, nt.id, 'a', { [personName.id]: 'Alex' });
        synth.addManualNode(stage.id, nt.id, 'b', { [personName.id]: 'Sam' });
        synth.addManualEdge(et.id, 'e1', 'a', 'b', {});
        synth.addInformationStage({
          title: 'Complete',
          text: 'End of section.',
        });
        return synth;
      },
      run: async ({ interview, stage }) => {
        await interview.waitForForm();

        // >6 options auto-enables the multi-column grid layout: the RadioGroup
        // fieldset (the field container wraps the fieldset that carries the
        // grid) shows a CSS grid with >1 column track.
        await expect
          .poll(() =>
            stage.form
              .field(FREQUENCY)
              .locator('fieldset')
              .evaluate(
                (el) =>
                  getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/)
                    .length,
              ),
          )
          .toBeGreaterThan(1);
      },
    },

    {
      id: 'vas-with-clamped-range-and-datepickers',
      covers: [
        'variable.component=VisualAnalogScale',
        'variable.parameters(VAS minLabel/maxLabel)',
        'variable.component=DatePicker',
        'variable.parameters(DatePicker type/min/max)',
        'variable.component=RelativeDatePicker',
        'variable.parameters(RelativeDatePicker anchor/before/after)',
        'variable.validation.minValue/maxValue',
      ],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const nt = synth.addNodeType({ name: 'Person' });
        const personName = nt.addVariable({ name: 'name', type: 'text' });
        const et = synth.addEdgeType({ name: 'Friendship' });
        et.addVariable({
          id: IMPORTANCE,
          name: 'importance',
          type: 'scalar',
          component: 'VisualAnalogScale',
          parameters: { minLabel: 'Not at all', maxLabel: 'Extremely' },
        });
        et.addVariable({
          id: CONTACT_COUNT,
          name: 'contactCount',
          type: 'number',
          component: 'Number',
          validation: { minValue: 10, maxValue: 90 },
        });
        et.addVariable({
          id: MET_MONTH,
          name: 'metMonth',
          type: 'datetime',
          component: 'DatePicker',
          parameters: { type: 'month', min: '2020-01', max: '2026-12' },
        });
        et.addVariable({
          id: LAST_CONTACT,
          name: 'lastContact',
          type: 'datetime',
          component: 'RelativeDatePicker',
          parameters: { anchor: '2026-07-01', before: 30, after: 0 },
        });
        const stage = synth.addStage('AlterEdgeForm', {
          subject: { entity: 'edge', type: et.id },
          label: 'Relationship details',
        });
        stage.addFormField({
          component: 'VisualAnalogScale',
          variable: IMPORTANCE,
          prompt: 'How important is this relationship?',
        });
        stage.addFormField({
          component: 'Number',
          variable: CONTACT_COUNT,
          prompt: 'How many times have you spoken?',
        });
        stage.addFormField({
          component: 'DatePicker',
          variable: MET_MONTH,
          prompt: 'Roughly when did you first meet?',
        });
        stage.addFormField({
          component: 'RelativeDatePicker',
          variable: LAST_CONTACT,
          prompt: 'When did you last speak?',
        });
        synth.addManualNode(stage.id, nt.id, 'alex', {
          [personName.id]: 'Alex',
        });
        synth.addManualNode(stage.id, nt.id, 'sam', { [personName.id]: 'Sam' });
        synth.addManualEdge(et.id, 'e1', 'alex', 'sam', {});
        synth.addInformationStage({
          title: 'Complete',
          text: 'End of section.',
        });
        return synth;
      },
      run: async ({ page, interview, stage, protocol }) => {
        const slides = new SlidesFormFixture(page);
        await interview.waitForForm();

        // Scalar values use the protocol's normalized 0-1 range.
        await expect(page.getByText('Not at all')).toBeVisible();
        await expect(page.getByText('Extremely')).toBeVisible();
        const vasSlider = stage.form.field(IMPORTANCE).getByRole('slider');
        await expect(vasSlider).toHaveAttribute('min', '0');
        await expect(vasSlider).toHaveAttribute('max', '1');
        await vasSlider.focus();
        await vasSlider.press('End');

        const contactCount = stage.form
          .field(CONTACT_COUNT)
          .getByRole('spinbutton');
        await contactCount.fill('95');

        const monthField = stage.form.field(MET_MONTH);
        await monthField.locator('select').first().selectOption('2024');
        await monthField.locator('select').nth(1).selectOption('06');

        const relDateInput = stage.form
          .field(LAST_CONTACT)
          .locator('input[type="date"]');
        await relDateInput.fill('2026-08-15'); // after anchor+after → invalid
        await interview.nextButton.click();
        await expect(stage.form.getFieldError(CONTACT_COUNT)).toBeVisible();
        await expect(stage.form.getFieldError(LAST_CONTACT)).toBeVisible();
        await expect(
          page.getByRole('heading', { name: 'Complete' }),
        ).not.toBeVisible();

        await stage.form.fillNumber(CONTACT_COUNT, '5');
        await relDateInput.fill('2026-06-15'); // within 2026-06-01..2026-07-01
        await interview.nextButton.click();
        await expect(stage.form.getFieldError(CONTACT_COUNT)).toBeVisible();
        await expect(stage.form.getFieldError(LAST_CONTACT)).toBeHidden();
        await expect(
          page.getByRole('heading', { name: 'Complete' }),
        ).not.toBeVisible();

        await stage.form.fillNumber(CONTACT_COUNT, '42');
        await advanceEdgeSlide(page, slides);

        await expect(
          page.getByRole('heading', { name: 'Complete' }),
        ).toBeVisible();

        const network = await protocol.getNetworkState(interview.interviewId);
        const edge = (network?.edges ?? [])[0];
        const importance = edge?.attributes[IMPORTANCE];
        expect(typeof importance).toBe('number');
        expect(importance).toBe(1);
        expect(edge?.attributes[CONTACT_COUNT]).toBe(42);
        expect(edge?.attributes[MET_MONTH]).toBe('2024-06');
        expect(edge?.attributes[LAST_CONTACT]).toBe('2026-06-15');
      },
    },

    {
      id: 'required-and-length-and-selection-validation',
      covers: [
        'variable.validation.required',
        'variable.validation.minLength/maxLength',
        'variable.validation.minSelected/maxSelected',
        'form.fields[].hint',
        'form.fields[].showValidationHints',
        'form.fields[].inline',
      ],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const nt = synth.addNodeType({ name: 'Person' });
        const personName = nt.addVariable({ name: 'name', type: 'text' });
        const et = synth.addEdgeType({ name: 'Friendship' });
        et.addVariable({
          id: CLOSENESS,
          name: 'closeness',
          type: 'ordinal',
          component: 'RadioGroup',
          options: [
            { label: 'Very close', value: 3 },
            { label: 'Close', value: 2 },
            { label: 'Distant', value: 1 },
          ],
          validation: { required: true },
        });
        et.addVariable({
          id: STORY,
          name: 'story',
          type: 'text',
          component: 'TextArea',
          validation: { minLength: 5, maxLength: 10 },
        });
        et.addVariable({
          id: CONTEXTS,
          name: 'contexts',
          type: 'categorical',
          component: 'CheckboxGroup',
          options: [
            { label: 'Work', value: 'work' },
            { label: 'Social', value: 'social' },
            { label: 'Family', value: 'family' },
          ],
          // minSelected treats an empty array as "unset" (no error), so use a
          // floor of 2 and select exactly 1 to trigger the min-selected error.
          validation: { minSelected: 2, maxSelected: 2 },
        });
        const stage = synth.addStage('AlterEdgeForm', {
          subject: { entity: 'edge', type: et.id },
        });
        stage.addFormField({
          component: 'RadioGroup',
          variable: CLOSENESS,
          prompt: 'How close is this relationship?',
        });
        stage.addFormField({
          component: 'TextArea',
          variable: STORY,
          prompt: 'Describe this relationship.',
          hint: 'Keep it short.',
          showValidationHints: true,
          inline: true,
        });
        stage.addFormField({
          component: 'CheckboxGroup',
          variable: CONTEXTS,
          prompt: 'In what contexts do you interact?',
        });
        synth.addManualNode(stage.id, nt.id, 'a', { [personName.id]: 'Alex' });
        synth.addManualNode(stage.id, nt.id, 'b', { [personName.id]: 'Sam' });
        synth.addManualEdge(et.id, 'e1', 'a', 'b', {});
        synth.addInformationStage({
          title: 'Complete',
          text: 'End of section.',
        });
        return synth;
      },
      run: async ({ page, interview, stage, protocol }) => {
        const slides = new SlidesFormFixture(page);
        await interview.waitForForm();

        // The plain hint and the validation-rule summary both render up front.
        await expect(page.getByText('Keep it short.')).toBeVisible();
        await expect(
          page.getByText('Enter at least 5 characters.'),
        ).toBeVisible();
        // `inline`: the question is beside the answer.
        expect(
          await stage.form.questionPlacement(
            stage.form.fieldByText('Describe this relationship.'),
          ),
        ).toBe('beside');

        // Interactions run bottom-to-top (contexts, then story, then closeness)
        // so a field that errors on blur only ever shifts the fields BELOW it —
        // never a control that is about to be clicked, which would make the
        // click miss.

        // Attempt 1: required radio empty, text too short, only 1 selected
        // (below the min of 2).
        await stage.form.selectCheckbox(CONTEXTS, 'Work');
        await stage.form.fillText(STORY, 'abc');
        await interview.nextButton.click();
        await expect(stage.form.getFieldError(CLOSENESS)).toBeVisible();
        await expect(stage.form.getFieldError(STORY)).toBeVisible();
        await expect(stage.form.getFieldError(CONTEXTS)).toBeVisible();
        const before = await protocol.getNetworkState(interview.interviewId);
        expect((before?.edges ?? [])[0]?.attributes[CLOSENESS]).toBeUndefined();

        // Attempt 2: too many selected (3 > 2); text too long; radio now valid.
        await stage.form.selectCheckbox(CONTEXTS, 'Social');
        await stage.form.selectCheckbox(CONTEXTS, 'Family');
        await stage.form.fillText(STORY, 'abcdefghijk');
        await stage.form.selectRadio(CLOSENESS, 'Close');
        await interview.nextButton.click();
        await expect(stage.form.getFieldError(STORY)).toBeVisible();
        await expect(stage.form.getFieldError(CONTEXTS)).toBeVisible();
        await expect(stage.form.getFieldError(CLOSENESS)).toHaveCount(0);

        // Attempt 3: all within bounds (2 selected, 6-char story).
        const family = stage.form
          .field(CONTEXTS)
          .getByRole('checkbox', { name: 'Family', exact: true });
        await family.click(); // deselect back down to 2
        await expect(family).not.toBeChecked();
        await stage.form.fillText(STORY, 'abcdef');
        await advanceEdgeSlide(page, slides);

        await expect(
          page.getByRole('heading', { name: 'Complete' }),
        ).toBeVisible();
        const network = await protocol.getNetworkState(interview.interviewId);
        const edge = (network?.edges ?? [])[0];
        expect(edge?.attributes[CLOSENESS]).toBe(2);
        expect(edge?.attributes[STORY]).toBe('abcdef');
        expect(edge?.attributes[CONTEXTS]).toEqual(['work', 'social']);
      },
    },

    {
      id: 'cross-field-and-unique-validation',
      covers: [
        'variable.validation.unique',
        'variable.validation.sameAs/differentFrom',
        'variable.validation.greaterThanVariable/lessThanVariable/etc',
      ],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const nt = synth.addNodeType({ name: 'Person' });
        const personName = nt.addVariable({ name: 'name', type: 'text' });
        const et = synth.addEdgeType({ name: 'Friendship' });
        et.addVariable({
          id: CODE_NAME,
          name: 'codeName',
          type: 'text',
          component: 'Text',
          validation: { unique: true },
        });
        et.addVariable({
          id: FIELD_A,
          name: 'fieldA',
          type: 'text',
          component: 'Text',
        });
        et.addVariable({
          id: FIELD_B,
          name: 'fieldB',
          type: 'text',
          component: 'Text',
          validation: { differentFrom: FIELD_A },
        });
        et.addVariable({
          id: FIELD_C,
          name: 'fieldC',
          type: 'text',
          component: 'Text',
          validation: { sameAs: FIELD_A },
        });
        et.addVariable({
          id: START,
          name: 'start',
          type: 'number',
          component: 'Number',
        });
        et.addVariable({
          id: END,
          name: 'end',
          type: 'number',
          component: 'Number',
          validation: { greaterThanVariable: START },
        });
        et.addVariable({
          id: FLOOR,
          name: 'floor',
          type: 'number',
          component: 'Number',
        });
        et.addVariable({
          id: CEILING,
          name: 'ceiling',
          type: 'number',
          component: 'Number',
          validation: { greaterThanOrEqualToVariable: FLOOR },
        });
        et.addVariable({
          id: CAP,
          name: 'cap',
          type: 'number',
          component: 'Number',
          validation: { lessThanVariable: END },
        });
        et.addVariable({
          id: CAP_EQ,
          name: 'capEq',
          type: 'number',
          component: 'Number',
          validation: { lessThanOrEqualToVariable: END },
        });
        const stage = synth.addStage('AlterEdgeForm', {
          subject: { entity: 'edge', type: et.id },
        });
        for (const [variable, prompt] of [
          [CODE_NAME, 'Give this relationship a code name.'],
          [FIELD_A, 'Field A'],
          [FIELD_B, 'Field B'],
          [FIELD_C, 'Field C'],
        ] as const) {
          stage.addFormField({ component: 'Text', variable, prompt });
        }
        for (const [variable, prompt] of [
          [START, 'Start value'],
          [END, 'End value'],
          [FLOOR, 'Floor value'],
          [CEILING, 'Ceiling value'],
          [CAP, 'Cap value'],
          [CAP_EQ, 'Cap-equal value'],
        ] as const) {
          stage.addFormField({ component: 'Number', variable, prompt });
        }
        synth.addManualNode(stage.id, nt.id, 'alex', {
          [personName.id]: 'Alex',
        });
        synth.addManualNode(stage.id, nt.id, 'sam', { [personName.id]: 'Sam' });
        synth.addManualNode(stage.id, nt.id, 'jo', { [personName.id]: 'Jo' });
        synth.addManualEdge(et.id, 'e1', 'alex', 'sam', {});
        synth.addManualEdge(et.id, 'e2', 'sam', 'jo', {});
        synth.addInformationStage({
          title: 'Complete',
          text: 'End of section.',
        });
        return synth;
      },
      run: async ({ page, interview, stage, protocol }) => {
        const slides = new SlidesFormFixture(page);
        await interview.waitForForm();

        // Slide 0 (Alex–Sam): every constraint satisfied.
        await stage.form.fillText(CODE_NAME, 'same');
        await stage.form.fillText(FIELD_A, 'alpha');
        await stage.form.fillText(FIELD_B, 'beta'); // differs from A: OK
        await stage.form.fillText(FIELD_C, 'alpha'); // sameAs A: OK
        await stage.form.fillNumber(START, '10');
        await stage.form.fillNumber(END, '15'); // > start: OK
        await stage.form.fillNumber(FLOOR, '10');
        await stage.form.fillNumber(CEILING, '10'); // >= floor: OK
        await stage.form.fillNumber(CAP, '5'); // < end: OK
        await stage.form.fillNumber(CAP_EQ, '15'); // <= end: OK
        await advanceEdgeSlide(page, slides);

        // Slide 1 (Sam–Jo): reuse the code name (unique) and break every
        // cross-field rule.
        await expectEdgeSlide(page, 'Sam', 'Jo');
        await stage.form.fillText(CODE_NAME, 'same'); // collides: unique
        await stage.form.fillText(FIELD_A, 'alpha');
        await stage.form.fillText(FIELD_B, 'alpha'); // == A: differentFrom
        await stage.form.fillText(FIELD_C, 'zzz'); // != A: sameAs
        await stage.form.fillNumber(START, '10');
        await stage.form.fillNumber(END, '5'); // < start: greaterThanVariable
        await stage.form.fillNumber(FLOOR, '10');
        await stage.form.fillNumber(CEILING, '9'); // < floor: GTE variable
        await stage.form.fillNumber(CAP, '6'); // !< end: lessThanVariable
        await stage.form.fillNumber(CAP_EQ, '6'); // !<= end: LTE variable
        await interview.nextButton.click();
        await expect(stage.form.getFieldError(CODE_NAME)).toBeVisible();
        await expect(stage.form.getFieldError(FIELD_B)).toBeVisible();
        await expect(stage.form.getFieldError(FIELD_C)).toBeVisible();
        await expect(stage.form.getFieldError(END)).toBeVisible();
        await expect(stage.form.getFieldError(CEILING)).toBeVisible();
        await expect(stage.form.getFieldError(CAP)).toBeVisible();
        await expect(stage.form.getFieldError(CAP_EQ)).toBeVisible();
        const before = await protocol.getNetworkState(interview.interviewId);
        expect(
          (before?.edges ?? []).find(
            (e) => e[entityPrimaryKeyProperty] === 'e2',
          )?.attributes[CODE_NAME],
        ).toBe('');

        // Fix every violation.
        await stage.form.fillText(CODE_NAME, 'different');
        await stage.form.fillText(FIELD_B, 'gamma');
        await stage.form.fillText(FIELD_C, 'alpha');
        await stage.form.fillNumber(END, '15');
        await stage.form.fillNumber(CEILING, '10');
        await stage.form.fillNumber(CAP, '4');
        await stage.form.fillNumber(CAP_EQ, '5');
        await advanceEdgeSlide(page, slides);

        await expect(
          page.getByRole('heading', { name: 'Complete' }),
        ).toBeVisible();
        const network = await protocol.getNetworkState(interview.interviewId);
        const edges = network?.edges ?? [];
        const e1 = edges.find((e) => e[entityPrimaryKeyProperty] === 'e1');
        const e2 = edges.find((e) => e[entityPrimaryKeyProperty] === 'e2');
        expect(e1?.attributes[CODE_NAME]).toBe('same');
        expect(e2?.attributes[CODE_NAME]).toBe('different');
        expect(e2?.attributes[FIELD_B]).toBe('gamma');
        expect(e2?.attributes[FIELD_C]).toBe('alpha');
        expect(e2?.attributes[END]).toBe(15);
        expect(e2?.attributes[CEILING]).toBe(10);
        expect(e2?.attributes[CAP]).toBe(4);
        expect(e2?.attributes[CAP_EQ]).toBe(5);
      },
    },

    {
      id: 'multi-slide-persistence-and-colors',
      covers: [
        'multi-slide iteration + per-edge persistence',
        'codebook.edge[type].color',
        'codebook.node[type].color/shape/labelVariable',
        'initial values from existing edge attributes',
        'form title absence (TitlelessFormSchema)',
      ],
      visual: true,
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const nt = synth.addNodeType({
          name: 'Person',
          color: 'node-color-seq-2',
        });
        const personName = nt.addVariable({ name: 'name', type: 'text' });
        const et = synth.addEdgeType({
          name: 'Friendship',
          color: 'edge-color-seq-3',
        });
        et.addVariable({
          id: MET_AT,
          name: 'metAt',
          type: 'text',
          component: 'Text',
        });
        const stage = synth.addStage('AlterEdgeForm', {
          subject: { entity: 'edge', type: et.id },
        });
        stage.addFormField({
          component: 'Text',
          variable: MET_AT,
          prompt: 'Where did you meet?',
        });
        synth.addManualNode(stage.id, nt.id, 'n0', { [personName.id]: 'Alex' });
        synth.addManualNode(stage.id, nt.id, 'n1', { [personName.id]: 'Sam' });
        synth.addManualNode(stage.id, nt.id, 'n2', { [personName.id]: 'Jo' });
        synth.addManualNode(stage.id, nt.id, 'n3', { [personName.id]: 'Kai' });
        // First edge pre-seeded so its value is present at load.
        synth.addManualEdge(et.id, 'e01', 'n0', 'n1', { [MET_AT]: 'kept' });
        synth.addManualEdge(et.id, 'e12', 'n1', 'n2', {});
        synth.addManualEdge(et.id, 'e23', 'n2', 'n3', {});
        synth.addInformationStage({
          title: 'Complete',
          text: 'End of section.',
        });
        return synth;
      },
      run: async ({ page, interview, stage, protocol }) => {
        const slides = new SlidesFormFixture(page);
        await interview.waitForForm();

        // Slide 0 (pre-seeded): endpoints + colours + prefill.
        await expectEdgeSlide(page, 'Alex', 'Sam');
        await expect(page.locator(HEADER_SELECTOR).nth(0)).toHaveClass(
          /outline-node-2/,
        );
        const connector = page
          .locator('[data-stage-section="form"] [data-slide-header] .w-32')
          .first();
        await expect(connector).toBeVisible();
        const edgeColor = await connector.evaluate((el) =>
          getComputedStyle(el).getPropertyValue('--edge-color').trim(),
        );
        expect(edgeColor).not.toBe('');
        const connectorBg = await connector.evaluate(
          (el) => getComputedStyle(el).backgroundColor,
        );
        expect(connectorBg).not.toBe('rgba(0, 0, 0, 0)');
        // Pre-seeded value is restored into the input before any edit.
        await expect(stage.form.field(MET_AT).locator('input')).toHaveValue(
          'kept',
        );
        await advanceEdgeSlide(page, slides);

        // Slide 1 (Sam–Jo): own value unset; fill it. Wait for the outgoing
        // slide to unmount so the input locator resolves to a single element.
        await expectEdgeSlide(page, 'Sam', 'Jo');
        await expect(stage.form.field(MET_AT).locator('input')).toHaveCount(1);
        await expect(stage.form.field(MET_AT).locator('input')).toHaveValue('');
        await stage.form.fillText(MET_AT, 'reunion');
        await advanceEdgeSlide(page, slides);

        // Slide 2 (Jo–Kai): fill and leave the stage.
        await expectEdgeSlide(page, 'Jo', 'Kai');
        await stage.form.fillText(MET_AT, 'conference');
        await advanceEdgeSlide(page, slides);

        await expect(
          page.getByRole('heading', { name: 'Complete' }),
        ).toBeVisible();

        const network = await protocol.getNetworkState(interview.interviewId);
        const edges = network?.edges ?? [];
        const byUid = (uid: string) =>
          edges.find((e) => e[entityPrimaryKeyProperty] === uid);
        // Each edge keeps its own value, including the untouched pre-seed.
        expect(byUid('e01')?.attributes[MET_AT]).toBe('kept');
        expect(byUid('e12')?.attributes[MET_AT]).toBe('reunion');
        expect(byUid('e23')?.attributes[MET_AT]).toBe('conference');
      },
    },

    {
      id: 'backwards-navigation-and-discard',
      covers: [
        'backwards navigation (slide/leave stage)',
        'backwards valid-dirty auto-submit',
        'backwards invalid-dirty discard dialog',
        'ready-for-next scroll-to-bottom gating',
      ],
      seedNetwork: true,
      currentStep: 1,
      build: () => {
        const synth = new SyntheticInterview();
        synth.addInformationStage({ title: 'Previous stage' });
        const nt = synth.addNodeType({ name: 'Person' });
        const personName = nt.addVariable({ name: 'name', type: 'text' });
        const et = synth.addEdgeType({ name: 'Friendship' });
        // Many fields so the slide overflows the viewport and the ready-state
        // pulse only appears once the ScrollArea reaches the bottom sentinel.
        // Only note-0 is required (so it gates validity and, when emptied,
        // makes the slide invalid-dirty for the discard-dialog branch); the
        // rest are optional and valid on mount (formStore isValid = !validation).
        for (let i = 0; i < 20; i++) {
          et.addVariable({
            id: noteId(i),
            name: `note${i}`,
            type: 'text',
            component: 'Text',
            ...(i === 0 ? { validation: { required: true } } : {}),
          });
        }
        const stage = synth.addStage('AlterEdgeForm', {
          subject: { entity: 'edge', type: et.id },
        });
        for (let i = 0; i < 20; i++) {
          stage.addFormField({
            component: 'Text',
            variable: noteId(i),
            prompt: `Note ${i + 1}`,
          });
        }
        synth.addManualNode(stage.id, nt.id, 'n0', { [personName.id]: 'Alex' });
        synth.addManualNode(stage.id, nt.id, 'n1', { [personName.id]: 'Sam' });
        synth.addManualNode(stage.id, nt.id, 'n2', { [personName.id]: 'Jo' });
        synth.addManualEdge(et.id, 'e1', 'n0', 'n1', {});
        synth.addManualEdge(et.id, 'e2', 'n1', 'n2', {});
        synth.addInformationStage({
          title: 'Complete',
          text: 'End of section.',
        });
        return synth;
      },
      run: async ({ page, interview, stage, protocol }) => {
        const slides = new SlidesFormFixture(page);
        await interview.waitForForm();

        // Backwards from slide 0 leaves the stage; next returns to it.
        await expectEdgeSlide(page, 'Alex', 'Sam');
        await goBackEdgeSlide(page, null);
        await expect(page).toHaveURL(/step=0/);
        await expect(
          page.getByRole('heading', { name: 'Previous stage' }),
        ).toBeVisible();
        await interview.next();
        await interview.waitForForm();
        await expectEdgeSlide(page, 'Alex', 'Sam');

        // Before completing the slide, the pulse is off (form incomplete).
        await interview.expectNotReadyToContinue();

        // Complete every field so the form is valid (each field registers
        // invalid until blurred, so all must be touched), then scroll the
        // ScrollArea to its bottom sentinel: the ready-state pulse only turns
        // on once BOTH conditions hold.
        for (let i = 0; i < 20; i++) {
          await stage.form.fillText(noteId(i), `value ${i}`);
        }
        const lastNote = stage.form.field(noteId(19)).locator('input');
        await lastNote.blur();
        await lastNote.evaluate((el) => {
          let node = el.parentElement;
          while (node) {
            const style = getComputedStyle(node);
            if (
              (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
              node.scrollHeight > node.clientHeight
            ) {
              node.scrollTop = node.scrollHeight;
              return;
            }
            node = node.parentElement;
          }
        });
        await interview.expectReadyToContinue();
        await advanceEdgeSlide(page, slides); // → slide 1

        // Slide 1: fill validly, navigate backwards — auto-submits, no dialog.
        await expectEdgeSlide(page, 'Sam', 'Jo');
        await stage.form.fillText(noteId(0), 'slide1 valid');
        await goBackEdgeSlide(page, 'Sam');
        await expectEdgeSlide(page, 'Alex', 'Sam');
        await expect(stage.form.field(noteId(0)).locator('input')).toHaveCount(
          1,
        );
        await expect(stage.form.field(noteId(0)).locator('input')).toHaveValue(
          'value 0',
        );
        let network = await protocol.getNetworkState(interview.interviewId);
        expect(
          (network?.edges ?? []).find(
            (e) => e[entityPrimaryKeyProperty] === 'e2',
          )?.attributes[noteId(0)],
        ).toBe('slide1 valid'); // persisted despite going back

        // Return to slide 1, make it invalid-dirty, go back → discard dialog.
        await advanceEdgeSlide(page, slides);
        await expectEdgeSlide(page, 'Sam', 'Jo');
        await stage.form.fillText(noteId(0), ''); // violates required
        const dialog = await slides.previousSlideExpectingDiscardDialog();
        await expect(
          dialog.getByRole('heading', { name: 'Discard changes?' }),
        ).toBeVisible();
        await slides.discardCancelButton.click();
        await expect(dialog).toBeHidden();
        await expect(stage.form.field(noteId(0)).locator('input')).toHaveValue(
          '',
        );

        // Go back again and confirm this time.
        await slides.previousSlideExpectingDiscardDialog();
        await slides.discardConfirmButton.click();
        await expectEdgeSlide(page, 'Alex', 'Sam');
        await expect(stage.form.field(noteId(0)).locator('input')).toHaveCount(
          1,
        );
        await expect(stage.form.field(noteId(0)).locator('input')).toHaveValue(
          'value 0',
        );
        network = await protocol.getNetworkState(interview.interviewId);
        expect(
          (network?.edges ?? []).find(
            (e) => e[entityPrimaryKeyProperty] === 'e2',
          )?.attributes[noteId(0)],
        ).toBe('slide1 valid'); // discard did not overwrite the earlier persist
      },
    },

    {
      id: 'directed-edge-header',
      covers: ['codebook.edge=directed-type'],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const nt = synth.addNodeType({ name: 'Person' });
        const personName = nt.addVariable({ name: 'name', type: 'text' });
        const et = synth.addEdgeType({ name: 'Advice', directed: true });
        et.addVariable({
          id: STORY,
          name: 'story',
          type: 'text',
          component: 'TextArea',
        });
        const stage = synth.addStage('AlterEdgeForm', {
          subject: { entity: 'edge', type: et.id },
        });
        stage.addFormField({
          component: 'TextArea',
          variable: STORY,
          prompt: 'What is the advice about?',
        });
        synth.addManualNode(stage.id, nt.id, 'n0', { [personName.id]: 'Alex' });
        synth.addManualNode(stage.id, nt.id, 'n1', { [personName.id]: 'Sam' });
        synth.addManualNode(stage.id, nt.id, 'n2', { [personName.id]: 'Jo' });
        // Sam gives Alex advice: the edge runs from Sam to Alex.
        synth.addManualEdge(et.id, 'e0', 'n1', 'n0', {});
        synth.addManualEdge(et.id, 'e1', 'n0', 'n2', {});
        synth.addInformationStage({
          title: 'Complete',
          text: 'End of section.',
        });
        return synth;
      },
      run: async ({ page, interview }) => {
        const slides = new SlidesFormFixture(page);
        const header = page.locator(
          '[data-stage-section="form"] [data-slide-header]',
        );
        await interview.waitForForm();

        // The source comes first and the arrowhead points at the target.
        await expectEdgeSlide(page, 'Sam', 'Alex');
        await expect(header.locator('[data-pair-arrowhead]')).toHaveCount(1);
        await expect(header.getByText('From Sam to Alex')).toHaveAttribute(
          'lang',
          'en',
        );

        await advanceEdgeSlide(page, slides);
        await expectEdgeSlide(page, 'Alex', 'Jo');
        await expect(header.getByText('From Alex to Jo')).toHaveCount(1);
        await expect(header.locator('[data-pair-arrowhead]')).toHaveCount(1);
      },
    },

    {
      id: 'reciprocal-back-to-back',
      covers: ['codebook.edge=reciprocal-pair'],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const nt = synth.addNodeType({ name: 'Person' });
        const personName = nt.addVariable({ name: 'name', type: 'text' });
        const et = synth.addEdgeType({ name: 'Advice', directed: true });
        et.addVariable({
          id: STORY,
          name: 'story',
          type: 'text',
          component: 'TextArea',
        });
        const stage = synth.addStage('AlterEdgeForm', {
          subject: { entity: 'edge', type: et.id },
        });
        stage.addFormField({
          component: 'TextArea',
          variable: STORY,
          prompt: 'What is the advice about?',
        });
        synth.addManualNode(stage.id, nt.id, 'n0', { [personName.id]: 'Alex' });
        synth.addManualNode(stage.id, nt.id, 'n1', { [personName.id]: 'Sam' });
        synth.addManualNode(stage.id, nt.id, 'n2', { [personName.id]: 'Jo' });
        // Jo's advice to Alex comes last in the network, after Alex's to Sam.
        // The first pair (n0, n2) also sorts after the second (n0, n1), so
        // only network order, and not a sort by pair, asks about it first.
        synth.addManualEdge(et.id, 'e0', 'n0', 'n2', {});
        synth.addManualEdge(et.id, 'e1', 'n0', 'n1', {});
        synth.addManualEdge(et.id, 'e2', 'n2', 'n0', {});
        synth.addInformationStage({
          title: 'Complete',
          text: 'End of section.',
        });
        return synth;
      },
      run: async ({ page, interview, stage, protocol }) => {
        const slides = new SlidesFormFixture(page);
        await interview.waitForForm();

        await expectEdgeSlide(page, 'Alex', 'Jo');
        await stage.form.fillText(STORY, 'Alex to Jo');
        await advanceEdgeSlide(page, slides);

        // The reverse edge follows straight away.
        await expectEdgeSlide(page, 'Jo', 'Alex');
        await stage.form.fillText(STORY, 'Jo to Alex');
        await advanceEdgeSlide(page, slides);

        await expectEdgeSlide(page, 'Alex', 'Sam');
        await stage.form.fillText(STORY, 'Alex to Sam');
        await advanceEdgeSlide(page, slides);
        await expect(
          page.getByRole('heading', { name: 'Complete' }),
        ).toBeVisible();

        // Each answer was saved on its own edge.
        const network = await protocol.getNetworkState(interview.interviewId);
        const storyOf = (id: string) =>
          (network?.edges ?? []).find((e) => e[entityPrimaryKeyProperty] === id)
            ?.attributes[STORY];
        expect([storyOf('e0'), storyOf('e2'), storyOf('e1')]).toEqual([
          'Alex to Jo',
          'Jo to Alex',
          'Alex to Sam',
        ]);
      },
    },
  ],
};
