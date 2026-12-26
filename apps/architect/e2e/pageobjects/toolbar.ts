import { expect, type Page } from '@playwright/test';

// Accessible names follow the composed toolbar controls: text buttons such as
// Close protocol, Export, Print, and Finished Editing derive their names from their
// visible content; icon-only Undo/Redo buttons provide explicit aria-labels.
// Download and Send to Interviewer are items of the Export menu, which only
// `/protocol` has.
// `print` only renders on `/protocol/summary` (ProjectLayout.tsx passes it as
// an additional action gated on that route); `finished-editing` only
// renders in the stage editor once there are unsaved changes.
export class Toolbar {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  button(id: string) {
    // Target either an icon button's aria-label or a text button's content.
    // The rich text editors of a stage have an Undo and a Redo in toolbars of
    // their own, so those two are looked for among the navigation.
    const history = id === 'undo' || id === 'redo';
    return this.page
      .getByRole('toolbar', history ? { name: 'Navigation', exact: true } : {})
      .getByRole('button', { name: this.labelFor(id) });
  }

  private labelFor(id: string): string {
    const map: Record<string, string> = {
      'export': 'Export',
      'undo': 'Undo',
      'redo': 'Redo',
      'close-protocol': 'Close protocol',
      'return-to-timeline': 'Return to Stages',
      'print': 'Print',
      'finished-editing': 'Finished Editing',
    };
    return map[id] ?? id;
  }

  async download() {
    await this.button('export').click();
    await this.page.getByRole('menuitem', { name: 'Download' }).click();
  }

  async undo() {
    await this.button('undo').click();
  }

  async redo() {
    await this.button('redo').click();
  }

  async closeProtocol() {
    await this.button('close-protocol').click();
  }

  async returnToTimeline() {
    await this.button('return-to-timeline').click();
  }

  async print() {
    await this.button('print').click();
  }

  // Asserts a toolbar button's current accessible name — for ids whose label
  // changes with async state (e.g. `export`, which reads Downloading... then
  // Downloaded during a download), where `button(id)`'s static `labelFor`
  // mapping only matches the at-rest label.
  async expectLabel(id: string, text: string) {
    await expect(
      this.page
        .getByRole('toolbar')
        .getByRole('button', { name: text, exact: true }),
      `expected toolbar item "${id}" to show label "${text}"`,
    ).toBeVisible();
  }
}
