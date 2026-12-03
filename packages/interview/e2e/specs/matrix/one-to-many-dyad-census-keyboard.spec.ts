import type { Page } from '@playwright/test';

import { SyntheticInterview } from '@codaco/protocol-utilities';

import { expect, matrixTest } from '../../fixtures/matrix-test.js';
import { OneToManyDyadCensusFixture } from '../../fixtures/one-to-many-dyad-census-fixture.js';
import type { ProtocolFixture } from '../../fixtures/protocol-fixture.js';
import { buildSyntheticPayload } from '../../helpers/synthetic-payload.js';

/** Too long for a node of the targets' size, so focus reveals it in full. */
const LONG_NAME = 'Maximiliana Montgomery-Fitzgerald von Habsburg-Lothringen';

/**
 * A census with Carol as the first focal person, and Alice, Bob and the
 * person with the long name listed to be connected to her.
 */
async function openCensus(page: Page, protocol: ProtocolFixture) {
  const synth = new SyntheticInterview();
  const person = synth.addNodeType({ name: 'Person' });
  const name = person.addVariable({ name: 'name', type: 'text' });
  const friendship = synth.addEdgeType({ name: 'Friendship' });
  const stage = synth.addStage('OneToManyDyadCensus', {
    subject: { entity: 'node', type: person.id },
    behaviours: { removeAfterConsideration: false },
  });
  for (const [id, label] of [
    ['p-carol', 'Carol'],
    ['p-alice', 'Alice'],
    ['p-bob', 'Bob'],
    ['p-long', LONG_NAME],
  ] as const) {
    synth.addManualNode(stage.id, person.id, id, { [name.id]: label });
  }
  stage.addPrompt({ createEdge: friendship.id });

  const built = buildSyntheticPayload(synth, {
    protocolName: 'one-to-many-dyad-census-keyboard',
    seedNetwork: true,
  });
  const { protocolId } = await protocol.installPayload(built);
  const interviewId = await protocol.createInterview(
    protocolId,
    'one-to-many-dyad-census-keyboard',
    { network: built.session.network },
  );
  await page.goto(`/?interviewId=${interviewId}&step=${built.currentStep}`);

  const census = new OneToManyDyadCensusFixture(page);
  await expect.poll(() => census.getSourceLabel()).toBe('Carol');
  await census.waitForTargetSettled(LONG_NAME);
  return census;
}

const connectionCount = async (protocol: ProtocolFixture) =>
  (await protocol.getNetworkState(''))?.edges.length;

// Tagged @smoke by hand, outside the scenario matrix, so that they run in
// Firefox and WebKit as well as Chromium: whether the browser also clicks a
// button whose keydown was handled differs between engines.
matrixTest.describe('OneToManyDyadCensus from the keyboard', () => {
  matrixTest(
    'each press of Enter or Space connects or disconnects a person once, however long the key is held @smoke',
    async ({ page, protocol }) => {
      const census = await openCensus(page, protocol);
      const alice = census.getTargetNode('Alice');
      await alice.focus();

      // A press returns once the key is released, so a click that the
      // browser makes for the key has already happened when each check runs.
      const press = (key: string) => page.keyboard.press(key);
      const holdAndRelease = async (key: string) => {
        await page.keyboard.down(key);
        // The second keydown, with the key still down, is a repeat.
        await page.keyboard.down(key);
        await page.keyboard.up(key);
      };

      await press('Enter');
      await expect(alice).toHaveAttribute('aria-selected', 'true');
      await press('Enter');
      await expect(alice).toHaveAttribute('aria-selected', 'false');
      await press('Space');
      await expect(alice).toHaveAttribute('aria-selected', 'true');
      await press('Space');
      await expect(alice).toHaveAttribute('aria-selected', 'false');
      await holdAndRelease('Enter');
      await expect(alice).toHaveAttribute('aria-selected', 'true');
      await holdAndRelease('Space');
      await expect(alice).toHaveAttribute('aria-selected', 'false');
      await press('Space');
      await expect(alice).toHaveAttribute('aria-selected', 'true');

      // The ring follows the connection, and the connection was made once.
      await expect(alice).toHaveAttribute('data-node-selected', 'true');
      expect(await connectionCount(protocol)).toBe(1);
    },
  );

  matrixTest(
    'selects a range, everyone, and no one, and Escape that closes a revealed name keeps every connection @smoke',
    async ({ page, protocol }) => {
      const census = await openCensus(page, protocol);
      const alice = census.getTargetNode('Alice');
      const bob = census.getTargetNode('Bob');
      const long = census.getTargetNode(LONG_NAME);
      const revealedName = page.locator('[data-node-label-reveal]');
      await alice.focus();

      // Shift with an arrow key extends the selection from the focused person,
      // and reversing it takes the far end out of the range again.
      await page.keyboard.press('Shift+ArrowRight');
      await expect(bob).toBeFocused();
      await page.keyboard.press('Shift+ArrowRight');
      await expect(long).toHaveAttribute('aria-selected', 'true');
      await page.keyboard.press('Shift+ArrowLeft');
      await expect(bob).toBeFocused();
      await expect(alice).toHaveAttribute('aria-selected', 'true');
      await expect(bob).toHaveAttribute('aria-selected', 'true');
      await expect(long).toHaveAttribute('aria-selected', 'false');
      expect(await connectionCount(protocol)).toBe(2);

      await page.keyboard.press('ControlOrMeta+a');
      await expect(long).toHaveAttribute('aria-selected', 'true');
      expect(await connectionCount(protocol)).toBe(3);

      // Reaching the long name from the keyboard reveals it in full.
      await page.keyboard.press('ArrowRight');
      await expect(long).toBeFocused();
      await expect(revealedName).toHaveText(LONG_NAME);

      // The first Escape only closes the name.
      await page.keyboard.press('Escape');
      await expect(revealedName).toBeHidden();
      await expect(long).toHaveAttribute('aria-selected', 'true');
      expect(await connectionCount(protocol)).toBe(3);

      // The next one disconnects everyone listed.
      await page.keyboard.press('Escape');
      await expect(alice).toHaveAttribute('aria-selected', 'false');
      await expect(bob).toHaveAttribute('aria-selected', 'false');
      await expect(long).toHaveAttribute('aria-selected', 'false');
      expect(await connectionCount(protocol)).toBe(0);
    },
  );
});
