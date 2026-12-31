import { expect, type Locator, type Page } from '@playwright/test';

import { titledDialog } from '../helpers/dialogs.js';

/**
 * Read the current DnD accessibility announcement from the live region.
 * The DnD system appends a div[role="status"][aria-live="polite"] to document.body
 * with text like "Drop target 1 of 5: Container for the value 'Very close '"
 */
async function getDndAnnouncement(page: Page): Promise<string> {
  return page.evaluate(() => {
    const statusElements = document.querySelectorAll(
      'body > div[role="status"][aria-live="polite"]',
    );
    for (const el of statusElements) {
      const text = el.textContent?.trim() ?? '';
      if (text.includes('Drop target')) {
        return text;
      }
    }
    return '';
  });
}

async function getGrabAnnouncement(page: Page): Promise<string> {
  return page.evaluate(() => {
    const statusElements = document.querySelectorAll(
      'body > div[role="status"][aria-live="polite"]',
    );
    for (const el of Array.from(statusElements).toReversed()) {
      const text = el.textContent?.trim() ?? '';
      if (text.includes('grabbed')) {
        return text;
      }
    }
    return '';
  });
}

/**
 * Navigate keyboard DnD to a specific drop target by reading announcements.
 *
 * @param page - Playwright Page instance
 * @param sourceLocator - The draggable node to pick up
 * @param targetText - Text to match within the DnD announcement. Pass the
 *   bin/target label — it appears in all announcement formats:
 *   - OrdinalBin: "Drop target 1 of 5: Container for the value 'Very close'"
 *   - CategoricalBin: "Drop target 1 of 3: Category: Cisgender Male"
 *   - Delete bin: "Drop target X of Y: Delete bin"
 * @param maxSteps - Maximum arrow presses before giving up (default 20)
 */
async function navigateDndToTarget(
  page: Page,
  sourceLocator: Locator,
  targetText: string,
  maxSteps = 20,
): Promise<void> {
  // Must use evaluate for focus — nodes have tabIndex=-1 (roving tabindex)
  // and Playwright's .focus() fails silently in WebKit for unfocusable elements.
  await sourceLocator.evaluate((el) => {
    if (el instanceof HTMLElement) {
      el.focus();
    }
  });
  await sourceLocator.press('Control+d');

  // After Ctrl+D, the DnD system creates a visual clone of the dragged node,
  // so sourceLocator may resolve to 2 elements. Use page.keyboard for
  // subsequent presses since focus is already established.
  let found = false;
  for (let i = 0; i < maxSteps; i++) {
    await page.keyboard.press('ArrowRight');
    const announcement = await getDndAnnouncement(page);
    if (announcement.includes(targetText)) {
      found = true;
      break;
    }
  }

  if (!found) {
    throw new Error(
      `Could not find DnD target "${targetText}" after ${maxSteps} steps`,
    );
  }

  await page.keyboard.press('Enter');
}

/**
 * Form fixture for EgoForm/AlterForm/NameGenerator stages.
 *
 * Provides methods to interact with form fields using their data-field-name attribute.
 *
 * Exported so the per-interface fixtures that live in their own modules
 * (anonymisation-fixture.ts, network-composer-fixture.ts) can reach `field()`
 * instead of restating the selector — they are not hung off StageFixture, so
 * `stage.form` is not available to them.
 */
export class FormFixture {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * A field container by its field name — the fixture's one definition of the
   * `data-field-name` seam (stamped by `fresco-ui/src/form/hooks/useField.ts`).
   *
   * PUBLIC deliberately. While it was private, every scenario that needed a
   * field for something the fixture had no method for rebuilt the selector by
   * hand, so the markup contract lived in dozens of places and the fixture
   * that owns it went unused. Reach for this instead of writing
   * `[data-field-name="…"]` in a scenario.
   *
   * `scope` narrows the lookup to a sub-tree, for the forms that are not the
   * only form on screen — NetworkComposer renders its attribute form inside
   * the inspector panel, so it searches there. Defaults to the whole page.
   */
  field(fieldName: string, scope?: Locator): Locator {
    const root = scope ?? this.page;
    return root.locator(`[data-field-name="${fieldName}"]`);
  }

  /**
   * Every field container on the stage, in DOM (declaration) order. For
   * assertions about the form as a whole — field count, ordering — rather than
   * about one named field.
   */
  fields(): Locator {
    return this.page.locator('[data-field-name]');
  }

  /**
   * The field container whose rendered text includes `text`, for the fields a
   * scenario knows by their visible prompt rather than by variable id.
   */
  fieldByText(text: string): Locator {
    return this.page.locator('[data-field-name]', { hasText: text });
  }

  /**
   * Whether focus currently rests inside the named field. Scenarios asserting
   * that a validation failure kept focus in place reached for
   * `document.activeElement?.closest('[data-field-name="…"]')`; this owns the
   * selector so those reads cannot drift from `field()`.
   */
  async focusIsInside(fieldName: string): Promise<boolean> {
    return this.page.evaluate(
      (name) =>
        !!document.activeElement?.closest(`[data-field-name="${name}"]`),
      fieldName,
    );
  }

  /**
   * Fill a text input field.
   */
  async fillText(fieldName: string, value: string): Promise<void> {
    const field = this.field(fieldName);
    const input = field.locator('input, textarea').first();
    await input.click();
    await input.fill(value);
    await expect(input).toHaveValue(value);
  }

  /**
   * Select a radio option within a field.
   */
  async selectRadio(
    fieldName: string,
    optionLabel: string | RegExp,
    options?: { exact?: boolean },
  ): Promise<void> {
    const field = this.field(fieldName);
    const radio = field.getByRole('radio', {
      name: optionLabel,
      exact: options?.exact ?? true,
    });
    await radio.click();
    await expect(radio).toBeChecked();
  }

  /**
   * Select a value on a LikertScale field using keyboard navigation.
   *
   * LikertScale renders as a native range input (role="slider") with an
   * aria-valuetext value that reflects the current option. We press Home to
   * go to index 0, then ArrowRight until aria-valuetext matches the target.
   */
  async selectLikert(fieldName: string, optionLabel: string): Promise<void> {
    const field = this.field(fieldName);
    const slider = field.getByRole('slider');
    const max = Number(await slider.getAttribute('max'));

    await slider.focus();
    await slider.press('Home');
    // Home commits asynchronously through the controlled form; wait for it to
    // land on a real option before stepping, so we count from a known start.
    await expect(slider).not.toHaveAttribute('aria-valuetext', /No selection/);

    // Arrow right until we find the target label (max steps = option count).
    for (let i = 0; i <= max; i++) {
      const label = (await slider.getAttribute('aria-valuetext'))?.trim();
      if (label?.includes(optionLabel)) {
        return;
      }
      if (i < max) {
        await slider.press('ArrowRight');
        // Wait for the controlled value to commit before reading again. The
        // aria-valuetext reflects the *committed* form value, which re-renders
        // asynchronously — a slow commit (seen in Firefox) otherwise lets us
        // read the pre-press label and stop one step short of the target.
        await expect
          .poll(async () =>
            (await slider.getAttribute('aria-valuetext'))?.trim(),
          )
          .not.toBe(label);
      }
    }

    const finalLabel = await slider.getAttribute('aria-valuetext');
    throw new Error(
      `LikertScale option "${optionLabel}" not found in field ${fieldName}. ` +
        `Final aria-valuetext: "${finalLabel}"`,
    );
  }

  /**
   * Select a specific option within a ToggleButtonGroup.
   * ToggleButtonGroup renders options as checkboxes.
   */
  async selectToggleButton(
    fieldName: string,
    optionLabel: string,
  ): Promise<void> {
    const field = this.field(fieldName);
    const option = field.getByRole('checkbox', {
      name: optionLabel,
      exact: true,
    });
    await option.click();
    await expect(option).toBeChecked();
  }

  /**
   * Select a specific checkbox option within a checkbox group.
   */
  async selectCheckbox(fieldName: string, optionLabel: string): Promise<void> {
    const field = this.field(fieldName);
    const checkbox = field.getByRole('checkbox', {
      name: optionLabel,
      exact: true,
    });
    await checkbox.click();
    await expect(checkbox).toBeChecked();
  }

  /**
   * Fill a date input field.
   */
  async fillDate(fieldName: string, value: string): Promise<void> {
    const field = this.field(fieldName);
    const input = field.locator('input[type="date"]');
    await input.fill(value);
    await expect(input).toHaveValue(value);
  }

  /**
   * Fill a number input field.
   */
  async fillNumber(fieldName: string, value: string): Promise<void> {
    const field = this.field(fieldName);
    const input = field.getByRole('spinbutton');
    await input.click();
    await input.fill(value);
    await expect(input).toHaveValue(value);
  }

  /**
   * Get a field's error element locator.
   * Use with expect().toBeVisible() to verify validation errors are shown.
   */
  getFieldError(fieldName: string): Locator {
    return this.page.getByTestId(`${fieldName}-field-error`);
  }

  /**
   * Where a field's question is drawn: `'beside'` its answer, in a column of
   * its own (a field whose `inline` is set, with room for two columns), or
   * `'above'` it. Read from the boxes the browser lays out for the question
   * and for the field's text box, so it is the layout itself that is
   * checked, not the classes that ask for it. A text box beside its question
   * must also be usable: at least a third of the field's width, and inside
   * the field, not squeezed to the width of its padding or pushed past the
   * field's edge.
   */
  async questionPlacement(field: Locator): Promise<'beside' | 'above'> {
    const box = await field.boundingBox();
    const question = await field.locator('label').first().boundingBox();
    const answer = await field.locator('input, textarea').first().boundingBox();
    if (box === null || question === null || answer === null) {
      throw new Error('The field has no visible question or text box.');
    }
    if (answer.y >= question.y + question.height) return 'above';
    const apart =
      question.x + question.width <= answer.x ||
      answer.x + answer.width <= question.x;
    if (!apart) throw new Error('The question overlaps the text box.');
    if (answer.width < box.width / 3) {
      throw new Error(
        `The text box is ${Math.round(answer.width)}px wide, in a field ${Math.round(box.width)}px wide.`,
      );
    }
    if (
      answer.x < box.x - 1 ||
      answer.x + answer.width > box.x + box.width + 1
    ) {
      throw new Error('The text box extends past the edge of the field.');
    }
    return 'beside';
  }
}

/**
 * Quick Add fixture for NameGeneratorQuickAdd stages.
 */
class QuickAddFixture {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * Add a node using quick add.
   *
   * Opens the quick add form if not already open,
   * types the name, and presses Enter to submit.
   * Waits for the node to appear on the page.
   */
  async addNode(name: string): Promise<void> {
    const toggle = this.page.getByTestId('quick-add-toggle');
    const input = this.page.getByTestId('quick-add-input');

    // Check if toggle is pressed (form is open)
    const isPressed = await toggle.getAttribute('aria-pressed');

    if (isPressed !== 'true') {
      await toggle.click();
      await input.waitFor({ state: 'visible' });
    }

    await input.fill(name);
    await input.press('Enter');

    // Wait for the node to appear
    const node = this.page.getByRole('option', { name });
    await node.waitFor({ state: 'visible', timeout: 10000 });
  }

  /**
   * Check if quick add is disabled (e.g., max nodes reached).
   */
  async isDisabled(): Promise<boolean> {
    const toggle = this.page.getByTestId('quick-add-toggle');
    await toggle.waitFor({ state: 'visible' });
    return toggle.isDisabled();
  }
}

/**
 * NameGenerator fixture for form-based node creation stages.
 */
class NameGeneratorFixture {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * Open the add node form by clicking the add button.
   */
  async openAddForm(): Promise<void> {
    const addButton = this.page.getByRole('button', { name: 'Add a person' });
    await addButton.click();
    await titledDialog(this.page).waitFor({ state: 'visible' });
  }

  /**
   * Submit the node form by clicking the Done button.
   */
  async submitForm(): Promise<void> {
    const submitButton = this.page.getByRole('button', {
      name: 'Done',
      exact: true,
    });
    await submitButton.click();
    await titledDialog(this.page).waitFor({ state: 'hidden' });
  }
}

/**
 * Sociogram fixture for sociogram/canvas stages.
 *
 * Provides methods to interact with nodes on the canvas,
 * create/toggle edges, and toggle highlighting.
 */
class SociogramFixture {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * Wait for the force simulation to settle. In e2e mode the worker is
   * mocked with a deterministic grid layout that emits `end` on the
   * first tick, so this resolves almost instantly — call before taking
   * a visual snapshot of a sociogram stage.
   */
  async waitForSimulationSettled(): Promise<void> {
    const sociogram = this.page.getByTestId('sociogram');
    await expect(sociogram).toHaveAttribute(
      'data-simulation-running',
      'false',
      { timeout: 15000 },
    );
  }

  /**
   * Get a node on the canvas by its label.
   * Nodes are rendered as buttons with aria-label containing their name.
   */
  getNode(label: string): Locator {
    // Match nodes whose aria-label starts with the node name
    return this.page.getByRole('button', { name: new RegExp(`^${label}`) });
  }

  /**
   * Click a node on the canvas.
   * In edge creation mode, clicking two nodes toggles an edge between them.
   * In highlighting mode, clicking toggles the highlight attribute.
   */
  async clickNode(label: string): Promise<void> {
    const node = this.getNode(label);
    await node.click();
  }

  /**
   * Check if a node is highlighted (via highlight behavior).
   */
  async isNodeHighlighted(label: string): Promise<boolean> {
    const node = this.getNode(label);
    const highlightedAttr = await node.getAttribute('data-node-highlighted');
    return highlightedAttr === 'true';
  }

  /**
   * Connect two nodes by clicking them in sequence.
   * The first click selects the source node (linking mode),
   * the second click creates/toggles the edge.
   */
  async connectNodes(fromLabel: string, toLabel: string): Promise<void> {
    const edgesBefore = await this.getEdgeCount();

    await this.clickNode(fromLabel);
    // Wait for linking state
    await expect(this.getNode(fromLabel)).toHaveAttribute(
      'data-node-linking',
      'true',
    );
    await this.clickNode(toLabel);
    // Wait for linking to clear
    await expect(this.getNode(fromLabel)).not.toHaveAttribute(
      'data-node-linking',
    );
    // Wait for edge count to change (works for both connect and disconnect)
    await expect.poll(() => this.getEdgeCount()).not.toBe(edgesBefore);
  }

  /**
   * Disconnect two connected nodes by toggling the edge.
   * This is the same as connecting - clicking both nodes toggles the edge.
   */
  async disconnectNodes(fromLabel: string, toLabel: string): Promise<void> {
    await this.connectNodes(fromLabel, toLabel);
  }

  /**
   * Get the number of edges currently displayed on the canvas.
   * Edges are rendered as SVG line elements.
   */
  async getEdgeCount(): Promise<number> {
    const svg = this.page.locator('svg');
    const lines = svg.locator('line[visibility="visible"]');
    return lines.count();
  }

  /**
   * Toggle highlighting on a node by clicking it.
   * Use in a highlight task.
   */
  async toggleHighlight(label: string): Promise<void> {
    await this.clickNode(label);
  }
}

/**
 * OrdinalBin fixture for ordinal bin stages.
 *
 * Provides methods to interact with bins and drag nodes between them.
 */
/**
 * The drawer's count of people still to place ("3 unplaced"). It is a
 * screen-reader label that the drawer renders in every state: collapsed, open,
 * or with no one left to place.
 */
function unplacedLabel(page: Page): Locator {
  return page.getByText(/^\d+ unplaced$/);
}

async function readUnplacedCount(page: Page): Promise<number> {
  const text = (await unplacedLabel(page).textContent()) ?? '';
  const count = /^(\d+)/.exec(text)?.[1];
  if (count === undefined) {
    throw new Error(`The drawer has no count: ${text}`);
  }
  return Number.parseInt(count, 10);
}

class OrdinalBinFixture {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /** The drawer's "<count> unplaced" label. */
  get unplacedLabel(): Locator {
    return unplacedLabel(this.page);
  }

  /** The number of people still to place. */
  async getUnplacedCount(): Promise<number> {
    return readUnplacedCount(this.page);
  }

  /**
   * Get a bin by its label (e.g., "Very close", "Close", etc.).
   * Returns the bin container that includes both the heading and the node list.
   */
  getBin(label: string): Locator {
    return this.page.locator('[data-testid^="ordinal-bin-"]').filter({
      has: this.page.getByRole('heading', {
        name: label,
        level: 4,
        exact: true,
      }),
    });
  }

  /**
   * Get the node list within a bin.
   */
  getBinNodeList(label: string): Locator {
    return this.getBin(label).getByRole('listbox');
  }

  /**
   * Get a node in the drawer by its label.
   */
  getNodeInDrawer(label: string): Locator {
    // Exact, because the drawer's own buttons are named "<count> unplaced ...".
    return this.page.getByRole('button', { name: label, exact: true }).first();
  }

  /**
   * Get a node within a specific bin.
   */
  getNodeInBin(nodeLabel: string, binLabel: string): Locator {
    return this.getBin(binLabel).getByRole('option', { name: nodeLabel });
  }

  /**
   * Check if a node is in a specific bin.
   */
  async isNodeInBin(nodeLabel: string, binLabel: string): Promise<boolean> {
    return this.getNodeInBin(nodeLabel, binLabel).isVisible();
  }

  /**
   * Drag a node from the drawer to a bin using keyboard DnD.
   */
  async dragNodeToBin(nodeLabel: string, binLabel: string): Promise<void> {
    const node = this.getNodeInDrawer(nodeLabel);
    await expect(node).toBeVisible();

    await navigateDndToTarget(this.page, node, binLabel);

    await expect(this.getNodeInDrawer(nodeLabel)).not.toBeVisible();
    await expect(this.getNodeInBin(nodeLabel, binLabel)).toBeVisible();
  }

  /**
   * Move a node from one bin to another using keyboard DnD.
   */
  async moveNodeBetweenBins(
    nodeLabel: string,
    fromBinLabel: string,
    toBinLabel: string,
  ): Promise<void> {
    const node = this.getNodeInBin(nodeLabel, fromBinLabel);
    await expect(node).toBeVisible();

    await navigateDndToTarget(this.page, node, toBinLabel);

    await expect(this.getNodeInBin(nodeLabel, fromBinLabel)).not.toBeVisible();
    await expect(this.getNodeInBin(nodeLabel, toBinLabel)).toBeVisible();
  }
}

/**
 * CategoricalBin fixture for categorical bin stages.
 *
 * Provides methods to interact with circular category bins and drag nodes into them.
 */
class CategoricalBinFixture {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /** The drawer's "<count> unplaced" label. */
  get unplacedLabel(): Locator {
    return unplacedLabel(this.page);
  }

  /** The number of people still to place. */
  async getUnplacedCount(): Promise<number> {
    return readUnplacedCount(this.page);
  }

  /**
   * Get a category bin by its label.
   * Categories are rendered as circular buttons with aria-label containing the label.
   */
  getBin(label: string): Locator {
    return this.page.getByRole('button', {
      name: new RegExp(`Category ${label}`),
    });
  }

  /**
   * Get the count of nodes in a category from its aria-label.
   */
  async getNodeCountInBin(label: string): Promise<number> {
    const bin = this.getBin(label);
    const ariaLabel = await bin.getAttribute('aria-label');
    const match = /(\d+)\s*items?\b/.exec(ariaLabel ?? '');
    if (!match?.[1]) {
      throw new Error(
        `Category count is missing from its accessible name: ${ariaLabel}`,
      );
    }
    return Number.parseInt(match[1], 10);
  }

  /**
   * Check if a category bin is expanded.
   */
  async isBinExpanded(label: string): Promise<boolean> {
    const bin = this.getBin(label);
    const expanded = await bin.getAttribute('aria-expanded');
    return expanded === 'true';
  }

  /**
   * Expand a category bin by clicking it.
   */
  async expandBin(label: string): Promise<void> {
    if (!(await this.isBinExpanded(label))) {
      await this.page
        .getByRole('button', { name: new RegExp(`Category ${label}`) })
        .click();
      await expect(
        this.page.locator('[class*="catbin-expanded"]'),
      ).toBeVisible();
    }
  }

  /**
   * Collapse an expanded bin by pressing Escape.
   *
   * CategoricalBin attaches a document-level keydown listener that calls
   * setExpandedBinIndex(null) on Escape. Clicking the wrapper container
   * is unreliable: Playwright targets the wrapper's geometric centre,
   * which lands on a child bin whose onClick calls stopPropagation —
   * that both blocks the document click listener and switches the
   * expansion to the clicked bin, so the panel never disappears.
   */
  async collapseBin(label: string): Promise<void> {
    if (await this.isBinExpanded(label)) {
      await this.page.keyboard.press('Escape');
      await expect(
        this.page.locator('[class*="catbin-expanded"]'),
      ).not.toBeVisible();
    }
  }

  /**
   * Get a node in the drawer by its label.
   */
  getNodeInDrawer(label: string): Locator {
    // Exact, because the drawer's own buttons are named "<count> unplaced ...".
    return this.page.getByRole('button', { name: label, exact: true }).first();
  }

  /**
   * Get a node within an expanded bin's node list.
   * Note: binLabel is used by callers to ensure the correct bin is expanded first.
   */
  getNodeInBin(nodeLabel: string, binLabel: string): Locator {
    const expandedBin = this.page.locator('[class*="catbin-expanded"]').filter({
      has: this.page.getByRole('button', {
        name: new RegExp(`Category ${binLabel}`),
        expanded: true,
      }),
    });
    return expandedBin.getByRole('option', { name: nodeLabel });
  }

  /**
   * Drag a node from the drawer to a category bin using keyboard DnD.
   */
  async dragNodeToBin(nodeLabel: string, binLabel: string): Promise<void> {
    const node = this.getNodeInDrawer(nodeLabel);
    const countBefore = await this.getNodeCountInBin(binLabel);

    await expect(node).toBeVisible();

    await navigateDndToTarget(this.page, node, binLabel);

    await expect(this.getNodeInDrawer(nodeLabel)).not.toBeVisible();
    await expect
      .poll(() => this.getNodeCountInBin(binLabel))
      .toBeGreaterThan(countBefore);
  }

  /**
   * Move a node from one bin to another using keyboard DnD.
   * Requires expanding the source bin first to access the node.
   */
  async moveNodeBetweenBins(
    nodeLabel: string,
    fromBinLabel: string,
    toBinLabel: string,
  ): Promise<void> {
    // Expand the source bin to access the node
    await this.expandBin(fromBinLabel);

    const node = this.getNodeInBin(nodeLabel, fromBinLabel);
    const countBefore = await this.getNodeCountInBin(toBinLabel);
    await expect(node).toBeVisible();

    await navigateDndToTarget(this.page, node, toBinLabel);

    await expect(this.getNodeInBin(nodeLabel, fromBinLabel)).not.toBeVisible();
    await expect
      .poll(() => this.getNodeCountInBin(toBinLabel))
      .toBeGreaterThan(countBefore);

    // Collapse any expanded bin
    await this.collapseBin(fromBinLabel);
  }
}

/**
 * Geospatial fixture for geospatial/map stages.
 *
 * Provides methods to interact with the map, search, zoom controls,
 * and map selection features.
 */
class GeospatialFixture {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * Get the map container locator.
   */
  get mapContainer(): Locator {
    return this.page.getByTestId('map-container');
  }

  /**
   * Get the map toolbar locator.
   */
  get toolbar(): Locator {
    return this.page.getByTestId('map-toolbar');
  }

  /**
   * Get the zoom in button locator.
   */
  get zoomInButton(): Locator {
    return this.page.getByTestId('map-zoom-in');
  }

  /**
   * Get the zoom out button locator.
   */
  get zoomOutButton(): Locator {
    return this.page.getByTestId('map-zoom-out');
  }

  /**
   * Get the recenter button locator.
   */
  get recenterButton(): Locator {
    return this.page.getByTestId('map-recenter');
  }

  /**
   * Get the search toggle button locator.
   */
  get searchToggle(): Locator {
    return this.page.getByTestId('geospatial-search-toggle');
  }

  /**
   * Get the "Outside Selectable Areas" button locator.
   */
  get outsideSelectableAreasButton(): Locator {
    return this.page.getByTestId('outside-selectable-areas-button');
  }

  /**
   * Get the overlay shown when "outside selectable areas" is selected.
   */
  get outsideSelectableOverlay(): Locator {
    return this.page.getByTestId('outside-selectable-overlay');
  }

  /**
   * Get the deselect button within the overlay.
   */
  get deselectButton(): Locator {
    return this.page.getByTestId('deselect-outside-area-button');
  }

  /**
   * Wait for the map to reach idle state — all tiles rendered and all
   * animations/transitions completed. Use this before taking snapshots
   * or after any map interaction (zoom, fly-to, search selection).
   *
   * In E2E stub mode (webkit/firefox), the container exposes
   * `data-geospatial-stub="true"` and there is no Mapbox canvas. The
   * stub sets `data-map-idle="true"` once the GeoJSON is fetched, so
   * we just wait on that attribute.
   */
  async waitForMapIdle(): Promise<void> {
    const isStub =
      (await this.mapContainer.getAttribute('data-geospatial-stub')) === 'true';
    if (isStub) {
      await expect(this.mapContainer).toHaveAttribute('data-map-idle', 'true', {
        timeout: 30000,
      });
      return;
    }

    const canvas = this.mapContainer.locator('canvas.mapboxgl-canvas');
    await expect(canvas).toBeVisible({ timeout: 30000 });
    await expect(this.mapContainer).toHaveAttribute('data-map-idle', 'true', {
      timeout: 30000,
    });
  }

  /**
   * Stronger stabilisation than waitForMapIdle: additionally verify
   * that the configured GeoJSON layer has features in its source AND
   * has rendered features on the visible canvas, by querying the live
   * mapbox instance via window.__e2eMap (populated only when
   * NEXT_PUBLIC_E2E_TEST is set).
   *
   * On webkit, mapbox-gl 3.21 sometimes reports the layer as rendered
   * (queryRenderedFeatures > 0) while the layer's pixels are not
   * actually composited to the visible canvas. After the readiness
   * check passes we explicitly force a paint cycle (resize +
   * triggerRepaint) and wait for the next idle event, which on webkit
   * reliably flushes the stale frame.
   *
   * In E2E stub mode the stub component fetches the GeoJSON itself
   * before flipping data-map-idle, so waitForMapIdle is sufficient.
   */
  async waitForGeoJsonRendered(): Promise<void> {
    const isStub =
      (await this.mapContainer.getAttribute('data-geospatial-stub')) === 'true';
    if (isStub) {
      await this.waitForMapIdle();
      return;
    }

    await this.waitForMapIdle();
    await this.page.waitForFunction(
      () => {
        const map = window.__e2eMap;
        if (!map) return false;
        if (!map.getSource('geojson-data')) return true; // no source configured
        if (!map.isSourceLoaded('geojson-data')) return false;
        if (map.querySourceFeatures('geojson-data').length === 0) return false;
        return map.queryRenderedFeatures({ layers: ['outline'] }).length > 0;
      },
      null,
      { timeout: 30000 },
    );

    // Force a fresh paint cycle and wait for it to complete.
    await this.page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const map = window.__e2eMap;
          if (!map) {
            resolve();
            return;
          }
          map.once('idle', () => resolve());
          map.resize();
          map.triggerRepaint();
        }),
    );
  }

  /**
   * Get the current zoom level from the map container's data attribute.
   * Returns the zoom level or null if not available.
   */
  async getZoomLevel(): Promise<number | null> {
    const zoomAttr = await this.mapContainer.getAttribute('data-zoom-level');
    return zoomAttr ? Number.parseFloat(zoomAttr) : null;
  }

  /**
   * Click the zoom in button and verify zoom level increased.
   */
  async zoomIn(): Promise<void> {
    const zoomBefore = await this.getZoomLevel();
    await this.zoomInButton.click();

    // Verify zoom increased
    if (zoomBefore !== null) {
      await expect
        .poll(() => this.getZoomLevel(), { timeout: 3000 })
        .toBeGreaterThan(zoomBefore);
    }

    await this.waitForMapIdle();
  }

  /**
   * Click the zoom out button and verify zoom level decreased.
   */
  async zoomOut(): Promise<void> {
    const zoomBefore = await this.getZoomLevel();
    await this.zoomOutButton.click();

    // Verify zoom decreased
    if (zoomBefore !== null) {
      await expect
        .poll(() => this.getZoomLevel(), { timeout: 3000 })
        .toBeLessThan(zoomBefore);
    }

    await this.waitForMapIdle();
  }

  /**
   * Click the recenter button to reset map to initial position.
   */
  async recenter(): Promise<void> {
    await this.recenterButton.click();
    await this.waitForMapIdle();
  }

  /**
   * Open the search panel by clicking the search toggle.
   */
  async openSearch(): Promise<void> {
    const isOpen = await this.isSearchOpen();
    if (!isOpen) {
      await this.searchToggle.click();
      // Wait for search panel to appear
      await expect(
        this.page.getByRole('combobox', { name: /search/i }),
      ).toBeVisible();
    }
  }

  /**
   * Close the search panel.
   */
  async closeSearch(): Promise<void> {
    const isOpen = await this.isSearchOpen();
    if (isOpen) {
      await this.searchToggle.click();
      // Wait for search panel to disappear
      await expect(
        this.page.getByRole('combobox', { name: /search/i }),
      ).not.toBeVisible();
    }
  }

  /**
   * Check if the search panel is open.
   */
  async isSearchOpen(): Promise<boolean> {
    const expanded = await this.searchToggle.getAttribute('aria-expanded');
    return expanded === 'true';
  }

  /**
   * Get the search input locator.
   */
  get searchInput(): Locator {
    return this.page.getByTestId('geospatial-search-input');
  }

  /**
   * Get the search's polite status region, which reports the outcome of the
   * last search (the place the map moved to, a failure, or no matches).
   */
  get searchStatus(): Locator {
    return this.page.getByTestId('geospatial-search-status');
  }

  /**
   * Get the search clear button locator.
   */
  get searchClearButton(): Locator {
    return this.page.getByTestId('geospatial-search-clear');
  }

  /**
   * Wait for the fly-to triggered by selecting a search suggestion to
   * start and finish.
   *
   * The selection handler awaits a network retrieve() before calling
   * map.flyTo, so the camera move begins well after the click returns
   * and data-map-idle still reads "true" from before the click —
   * calling waitForMapIdle() alone races and returns early. Observe the
   * move actually starting (idle flips false) before waiting for idle.
   * No-op in stub mode, where suggestion clicks don't move a map.
   */
  async waitForSearchFlyTo(): Promise<void> {
    const isStub =
      (await this.mapContainer.getAttribute('data-geospatial-stub')) === 'true';
    if (isStub) return;
    await expect(this.mapContainer).toHaveAttribute('data-map-idle', 'false', {
      timeout: 10000,
    });
    await this.waitForMapIdle();
  }

  /**
   * Search for a location by typing in the search input.
   * Waits for suggestions to appear after typing.
   * @param query - The search query to type
   */
  async search(query: string): Promise<void> {
    await this.openSearch();
    await this.searchInput.fill(query);
    // Wait for suggestions to appear (handles debounced API call)
    await expect(this.getSuggestions().first()).toBeVisible({ timeout: 10000 });
  }

  /**
   * Get search suggestions list.
   */
  getSuggestions(): Locator {
    return this.page.getByRole('option');
  }

  /**
   * Select a search suggestion by its text.
   * @param text - The suggestion text to click
   */
  async selectSuggestion(text: string | RegExp): Promise<void> {
    const suggestion = this.page.getByRole('option', { name: text });
    await expect(suggestion).toBeVisible();
    await suggestion.click();
    await this.waitForSearchFlyTo();
  }

  /**
   * Clear the search input.
   */
  async clearSearch(): Promise<void> {
    if (await this.searchClearButton.isVisible()) {
      await this.searchClearButton.click();
      // Verify input is cleared
      await expect(this.searchInput).toHaveValue('');
    }
  }

  /**
   * Click the "Outside Selectable Areas" button.
   */
  async selectOutsideSelectableAreas(): Promise<void> {
    // noWaitAfter: chromium misclassifies the React state update that follows
    // this click as a scheduled navigation and the action's post-click auto-wait
    // times out even though the click landed. The overlay assertion below is
    // the real synchronization point.
    await this.outsideSelectableAreasButton.click({ noWaitAfter: true });
    await expect(this.outsideSelectableOverlay).toBeVisible();
  }

  /**
   * Deselect the "outside selectable areas" option.
   */
  async deselectOutsideArea(): Promise<void> {
    await this.deselectButton.click();
    // Wait for overlay to disappear
    await expect(this.outsideSelectableOverlay).not.toBeVisible();
  }

  /**
   * Check if "outside selectable areas" is currently selected.
   */
  async isOutsideSelectableAreasSelected(): Promise<boolean> {
    return this.outsideSelectableOverlay.isVisible();
  }

  /**
   * Click on the map at a specific position relative to the map container.
   * @param x - X coordinate (0-1 as percentage of width)
   * @param y - Y coordinate (0-1 as percentage of height)
   */
  async clickOnMap(x: number, y: number): Promise<void> {
    const box = await this.mapContainer.boundingBox();
    if (!box) {
      throw new Error('Map container not visible');
    }

    const clickX = box.x + box.width * x;
    const clickY = box.y + box.height * y;

    await this.page.mouse.click(clickX, clickY);
  }

  /**
   * Get the current node being displayed (from CollapsablePrompts).
   * @param label - The node label to find
   */
  getNode(label: string): Locator {
    return this.page.getByRole('button', { name: new RegExp(`^${label}`) });
  }
}

/**
 * Node Panel fixture for side panel interactions.
 *
 * Panels are disambiguated by their title (the accessible name of the
 * toggle-button heading each panel renders — Panel.tsx), since a
 * NameGenerator stage can configure 0-2 panels that all share
 * data-testid="node-panel" (NodePanel.tsx).
 */
class NodePanelFixture {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * Get a specific panel by its configured title.
   */
  getPanel(title: string): Locator {
    return this.page
      .getByTestId('node-panel')
      .filter({ has: this.page.getByRole('button', { name: title }) });
  }

  /**
   * Get a node within a specific panel by its label.
   */
  getNode(panelTitle: string, label: string): Locator {
    return this.getPanel(panelTitle).getByRole('option', { name: label });
  }

  /**
   * Count of nodes currently rendered in a panel.
   */
  async getNodeCount(panelTitle: string): Promise<number> {
    return this.getPanel(panelTitle).getByRole('option').count();
  }

  /**
   * External-data panels render "Something went wrong" / "External data
   * could not be loaded." instead of a node list when the asset fails to
   * load or the asset id is unknown (NodePanel.tsx).
   */
  getErrorState(panelTitle: string): Locator {
    return this.getPanel(panelTitle).getByText(
      'External data could not be loaded.',
    );
  }

  /**
   * Panels minimize (opacity-0, no pointer events) when empty and nothing
   * compatible is being dragged (Panel.tsx: minimize && 'border-b-0 opacity-0').
   */
  async isPanelMinimized(panelTitle: string): Promise<boolean> {
    const className = await this.getPanel(panelTitle).getAttribute('class');
    return (className ?? '').includes('opacity-0');
  }

  /**
   * Drag a node from a named panel to the main node list using keyboard DnD.
   * The main list's drop-target announcement name is "Added Nodes"
   * (NameGenerator.tsx announcedName="Added Nodes").
   *
   * Uses the app's keyboard-accessible drag path (Ctrl+D to start, arrow keys
   * to navigate, Enter to drop) instead of pointer simulation, which fails
   * in WebKit due to setPointerCapture issues with synthetic events.
   */
  async dragNodeToMainList(panelTitle: string, label: string): Promise<void> {
    const nodeInPanel = this.getNode(panelTitle, label);
    const dropTarget = this.page.getByTestId('node-list');

    await expect(nodeInPanel).toBeVisible();
    await expect(dropTarget).toBeVisible();

    await navigateDndToTarget(this.page, nodeInPanel, 'Added Nodes');

    await expect(
      this.page.getByTestId('node-list').getByRole('option', { name: label }),
    ).toBeVisible();
  }

  async expectDragNodeToMainListNoOp(
    panelTitle: string,
    label: string,
  ): Promise<void> {
    const nodeInPanel = this.getNode(panelTitle, label);
    await expect(nodeInPanel).toHaveAttribute('aria-disabled', 'true');

    await nodeInPanel.evaluate((el) => {
      if (el instanceof HTMLElement) {
        el.focus();
      }
    });
    const grabbedBefore = await getGrabAnnouncement(this.page);
    await nodeInPanel.press('Control+d');

    await this.page.waitForTimeout(200);
    expect(await getGrabAnnouncement(this.page)).toBe(grabbedBefore);
    await expect(
      this.page.getByTestId('node-list').getByRole('option', { name: label }),
    ).toHaveCount(0);
  }

  /**
   * Drag a node from the main list back into a named panel using keyboard
   * DnD. The panel's drop-target announcement name is its configured title
   * (NodePanel.tsx announcedName={panelConfig.title}).
   */
  async dragNodeFromMainListToPanel(
    label: string,
    panelTitle: string,
  ): Promise<void> {
    const nodeInMainList = this.page
      .getByTestId('node-list')
      .getByRole('option', { name: label });
    await expect(nodeInMainList).toBeVisible();

    await navigateDndToTarget(this.page, nodeInMainList, panelTitle);

    await expect(
      this.page.getByTestId('node-list').getByRole('option', { name: label }),
    ).not.toBeVisible();
  }
}

/**
 * Placeholder fixture for DyadCensus stages.
 *
 * DyadCensus iterates through all node pairs with a binary Yes/No choice
 * to create edges. Auto-advances (350ms) after each selection.
 *
 * TODO: Implement interaction methods:
 * - selectYes() / selectNo() — click boolean option
 * - getPairLabels() — get the two node labels currently displayed
 * - waitForAutoAdvance() — wait for 350ms auto-advance
 */
class DyadCensusFixture {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }
}

/**
 * Placeholder fixture for TieStrengthCensus stages.
 *
 * Similar to DyadCensus but with multiple ordinal options instead of
 * binary Yes/No. Creates/updates edges with an ordinal attribute value.
 * Auto-advances (350ms).
 *
 * TODO: Implement interaction methods:
 * - selectOption(label) — click an ordinal option button
 * - selectNegative() — click the negative/no option
 * - getPairLabels() — get the two node labels currently displayed
 * - waitForAutoAdvance() — wait for 350ms auto-advance
 */
class TieStrengthCensusFixture {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }
}

/**
 * Placeholder fixture for OneToManyDyadCensus stages.
 *
 * Shows one source node and a grid of target nodes. Users click targets
 * to toggle edges. No introduction panel, no auto-advance.
 *
 * TODO: Implement interaction methods:
 * - getSourceNode() — get the current source node label
 * - getTargetNodes() — get all target node locators
 * - toggleTarget(label) — click a target node to toggle edge
 * - isTargetSelected(label) — check if a target has an edge to source
 */
class OneToManyDyadCensusFixture {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }
}

/**
 * Placeholder fixture for NameGeneratorRoster stages.
 *
 * Presents a searchable/sortable roster of pre-defined nodes.
 * Users select nodes from the roster to add to the network.
 *
 * TODO: Implement interaction methods:
 * - search(query) — type in the roster filter input
 * - clearSearch() — clear the filter
 * - getRosterNode(label) — get a node from the roster panel
 * - selectRosterNode(label) — click to add node to network
 * - sort() — toggle sort order
 */
class NameGeneratorRosterFixture {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }
}

/**
 * Placeholder fixture for Narrative stages.
 *
 * Read-only visualization with optional drawing annotations,
 * preset switching, convex hulls, and edge display toggles.
 * Does not mutate the network.
 *
 * TODO: Implement interaction methods:
 * - selectPreset(index) — switch visualization preset
 * - toggleDrawing() — enable/disable free drawing mode
 * - toggleEdges() — show/hide edge display
 * - toggleFreeze() — freeze/unfreeze layout
 */
class NarrativeFixture {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }
}

/**
 * Placeholder fixture for Anonymisation stages.
 *
 * Collects a passphrase to encrypt participant names marked as
 * encrypted in the codebook.
 *
 * TODO: Implement interaction methods:
 * - fillPassphrase(value) — fill the passphrase input
 * - fillConfirmPassphrase(value) — fill the confirm input
 * - submit() — submit the passphrase form
 * - isEncrypted() — check if encryption has been applied
 */
class AnonymisationFixture {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }
}

/**
 * Placeholder fixture for SlidesForm stages (AlterForm, AlterEdgeForm).
 *
 * Manages slide-per-item navigation for form stages that iterate over nodes
 * (AlterForm) or edges (AlterEdgeForm). Field interactions are handled by
 * FormFixture.
 *
 * TODO: Implement interaction methods:
 * - getCurrentItemLabel() — get the label of the current node/edge
 * - getSlideIndex() — get current slide position
 */
class SlidesFormFixture {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }
}

/**
 * Stage fixture for e2e tests.
 *
 * Handles stage-specific elements and interactions.
 */
export class StageFixture {
  readonly page: Page;
  readonly quickAdd: QuickAddFixture;
  readonly form: FormFixture;
  readonly nameGenerator: NameGeneratorFixture;
  readonly nodePanel: NodePanelFixture;
  readonly sociogram: SociogramFixture;
  readonly ordinalBin: OrdinalBinFixture;
  readonly categoricalBin: CategoricalBinFixture;
  readonly geospatial: GeospatialFixture;
  readonly dyadCensus: DyadCensusFixture;
  readonly tieStrengthCensus: TieStrengthCensusFixture;
  readonly oneToManyDyadCensus: OneToManyDyadCensusFixture;
  readonly nameGeneratorRoster: NameGeneratorRosterFixture;
  readonly narrative: NarrativeFixture;
  readonly anonymisation: AnonymisationFixture;
  readonly slidesForm: SlidesFormFixture;

  constructor(page: Page) {
    this.page = page;
    this.quickAdd = new QuickAddFixture(page);
    this.form = new FormFixture(page);
    this.nameGenerator = new NameGeneratorFixture(page);
    this.nodePanel = new NodePanelFixture(page);
    this.sociogram = new SociogramFixture(page);
    this.ordinalBin = new OrdinalBinFixture(page);
    this.categoricalBin = new CategoricalBinFixture(page);
    this.geospatial = new GeospatialFixture(page);
    this.dyadCensus = new DyadCensusFixture(page);
    this.tieStrengthCensus = new TieStrengthCensusFixture(page);
    this.oneToManyDyadCensus = new OneToManyDyadCensusFixture(page);
    this.nameGeneratorRoster = new NameGeneratorRosterFixture(page);
    this.narrative = new NarrativeFixture(page);
    this.anonymisation = new AnonymisationFixture(page);
    this.slidesForm = new SlidesFormFixture(page);
  }

  /**
   * Get the prompt locator.
   * @param text - Optional text pattern to filter the prompt by content.
   */
  getPrompt(text?: string | RegExp): Locator {
    const prompt = this.page.getByTestId('prompt');
    return text ? prompt.filter({ hasText: text }) : prompt;
  }

  /**
   * Get a node by its label.
   * Nodes are rendered with role="option" in the node list.
   */
  getNode(label: string): Locator {
    return this.page.getByRole('option', { name: label });
  }

  /**
   * Delete a node using keyboard navigation.
   *
   * Uses Ctrl+D to initiate drag mode, arrow keys to navigate
   * to the delete bin, and Enter to drop.
   */
  async deleteNode(label: string): Promise<void> {
    const node = this.getNode(label);

    await navigateDndToTarget(this.page, node, 'Delete bin');

    await node.waitFor({ state: 'hidden', timeout: 5000 });
  }
}
