import { expect, type Locator, type Page } from '@playwright/test';

import type { DyadCensusMetadataItem } from '@codaco/shared-consts';

import { parsePairLabel } from './pair-label.js';

// `window.__interviewStore` typing comes from Shell.tsx's global augmentation,
// which is in this program because the e2e tsconfig resolves @codaco/interview
// to the package source.

/**
 * Fixture for DyadCensus stages.
 *
 * DyadCensus iterates through all unordered pairs of nodes of each prompt's
 * node types with a binary Yes/No BooleanField, one pair per screen,
 * auto-advancing after each answer. Changed answers retain a 350ms selection
 * animation in normal sessions and advance immediately when motion is disabled.
 * Per-prompt answers are NOT reflected in the shared network graph alone —
 * read them from Redux via `getStageMetadata(step)`.
 *
 * Instantiate directly in a scenario: `new DyadCensusFixture(page)`.
 */
export class DyadCensusFixture {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * Wait for the first pair's Yes/No choice. DyadCensus opens directly on its
   * first pair and renders a BooleanField, so wait for the first radio.
   */
  async waitForFirstPair(): Promise<void> {
    await expect(this.page.getByRole('radio').first()).toBeVisible();
  }

  /** The current prompt's markdown-rendered text container. */
  get prompt(): Locator {
    return this.page.getByTestId('prompt');
  }

  get yesOption(): Locator {
    return this.page.getByRole('radio', { name: 'Yes' });
  }

  get noOption(): Locator {
    return this.page.getByRole('radio', { name: 'No' });
  }

  async selectYes(): Promise<void> {
    await this.yesOption.click();
  }

  async selectNo(): Promise<void> {
    await this.noOption.click();
  }

  /**
   * The two node buttons for the pair currently on screen, in DOM order: the
   * header joined to the card that contains the answers.
   */
  pairNodes(): Locator {
    return this.page.locator('[data-slide-header]').getByRole('button');
  }

  async getPairLabels(): Promise<[string, string]> {
    const texts = await this.pairNodes().allTextContents();
    return [texts[0] ?? '', texts[1] ?? ''];
  }

  /**
   * The step on screen as its screen-reader label names it, in the order it
   * asks: for a directed edge type each pair is asked once per direction, so
   * the two steps of a pair show the same nodes and differ only here.
   */
  async getStep(): Promise<[string, string]> {
    const text = await this.page
      .locator('span.sr-only')
      .filter({ hasText: / and |^From .+ to / })
      .first()
      .textContent();
    return parsePairLabel(text?.trim() ?? '');
  }

  /** Settle-wait for the step on screen to be `expected`, in order. */
  async waitForStep(expected: [string, string]): Promise<void> {
    await expect
      .poll(() => this.getStep(), { timeout: 2000 })
      .toEqual(expected);
  }

  /** The arrowhead of the connection drawn for a directed step on screen. */
  get arrowhead(): Locator {
    return this.page.locator('[data-pair-arrowhead]');
  }

  getNode(label: string): Locator {
    return this.pairNodes().filter({ hasText: label });
  }

  /**
   * Wait for the auto-advance to land on a different pair. Production sessions
   * retain the selection delay, while the E2E host disables motion and advances
   * immediately. Polling the observable pair change covers both modes.
   */
  async waitForPairChange(previousLabels: [string, string]): Promise<void> {
    await expect
      .poll(() => this.getPairLabels(), { timeout: 2000 })
      .not.toEqual(previousLabels);
  }

  /** Settle-wait for the pair on screen to match `expectedLabels` (order-agnostic). */
  async waitForPair(expectedLabels: [string, string]): Promise<void> {
    const expectedSorted = expectedLabels.toSorted();
    await expect
      .poll(async () => (await this.getPairLabels()).toSorted(), {
        timeout: 2000,
      })
      .toEqual(expectedSorted);
  }

  /** The animated edge connector between the two pair nodes. */
  get connector(): Locator {
    return this.page.locator('[data-pair-edge]').first();
  }

  /** Pip dots shown only when the stage has more than one prompt. */
  get pips(): Locator {
    return this.page.locator('[data-active]');
  }

  async activePipIndex(): Promise<number> {
    const count = await this.pips.count();
    for (let i = 0; i < count; i++) {
      if ((await this.pips.nth(i).getAttribute('data-active')) === 'true') {
        return i;
      }
    }
    return -1;
  }

  /**
   * Read this stage's per-prompt answer tuples directly from Redux. DyadCensus
   * answers are NOT part of window.__test.getNetworkState() (that returns only
   * session.network) — they live in session.stageMetadata[step] as
   * [promptIndex, nodeA, nodeB, boolean] tuples (DyadCensus.tsx:236-271). The
   * key is the stage's step index (updateStageMetadata uses currentStep).
   */
  async getStageMetadata(step: number): Promise<DyadCensusMetadataItem[]> {
    return this.page.evaluate((s) => {
      const metadata =
        window.__interviewStore?.getState().session.stageMetadata;
      const entry = metadata?.[s];
      // The metadata union's only array member is the DyadCensus tuple array,
      // so Array.isArray narrows without a cast.
      return Array.isArray(entry) ? entry : [];
    }, step);
  }
}
